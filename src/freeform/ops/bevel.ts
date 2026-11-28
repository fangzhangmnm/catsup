// src/freeform/ops/bevel.ts —— 倒角：倒边（Ctrl+B）、倒点（Ctrl+Shift+B）。算法只对着接口（../kernel/edit-mesh.ts）写。
// created 2026-11-28 by Claude Opus 5.5（上岸表第 12 件，「选项一」）；同日重写（上岸表第 51 件，user 11-28「倒角我会交给下一个agent全量做blender的」「catsup 倒角全量做完」）：
//   照 Blender 4.5.0 source/blender/bmesh/tools/bmesh_bevel.cc 全量搬。函数名后面注着 Blender 的原名，逐个对得上；截面在 bevel-profile.ts、几何小函数在 bevel-math.ts。
//
// 搬了的：五种宽度量法（offset / width / depth / percent / absolute）、超椭圆截面（profile 0–1）和自定义截面、段数、夹住重叠（clamp_overlap = bevel_limit_offset）、
//   沿边滑（loop_slide）和宽度统一（adjust_offsets，最小二乘）、外侧 / 内侧斜接（sharp / patch / arc）和 spread、角上网格两种（adj = 细分的圆顶 / cutoff = 截断面）、
//   角上网格的全部特殊情况（三角角 tri_corner、方块角、管子 pipe、方截面 square_out / square_in、焊接 weld、一条倒边的末端 terminal、只有两条边的点）、
//   多边形和三角扇、线框边重新接上（reattach_wires）、标接缝 / 标硬边（mark_seam / mark_sharp）、边的值照 Blender 抄到新边上（BM_elem_attrs_copy 那几处）、材质槽。
// 没搬的（我们的网格没有对应的东西，命令那一层也不收这几个参数）：
//   · 倒角权重和顶点组（use_weights / vertex_group）——网格没有这两种列。
//   · 加硬法向、面强度（harden_normals / face_strength）——网格没有自定义法向。
//   · 贴图坐标的插值和合并（bev_create_ngon 的 do_interp、snap_edge、bevel_merge_uvs、math_layer_info）——网格的角上没有贴图坐标；接口也只能说「挨着哪张面」，
//     所以 Blender 用来挑代表面的第一个比较项（UV 连通块）没有，从第二项（选中的优先）比起。
//   · 自定义截面是折线、按长度均匀取样（Blender 是带手柄的曲线，取样也有几种开关）。
// 和 Blender 的小不同（都写在用到的地方）：adjust_miter_coords 里 co3 的退路照意思写成 co3（Blender 写成了 co1，是个笔误，co3 会没初始化）；
//   三角扇直接建三角形，不先建一张大面再一刀一刀切（结果一样）；建不成的面（一圈里点重复、不到三个点）跳过并说一句（Blender 在这里断言）。
// 算法里不写任何列名：边的值怎么抄（edgeCopies、edgeFlags）、哪些边写成平滑（smoothEdges）交回去，按名字写列是命令那一层（胶水）的事。
import type { EditMesh, FaceHow } from "../kernel/edit-mesh.ts";
import {
  type RV3, type V3, add, angle, angle3, angleNormalized, areaPoly2, axisDominantProject, bilinearQuad, closestToPlane, closestToPlaneNormalized, closestToSegment,
  cross, dist, distSq, distSqToPlane, distSqToSegment, dot, invertM4, isZero, isectLineLine, isectLinePlane, len, lenSq, lerp, madd, mid, mul, mulM4V3, nearF, nearV3, neg,
  normalized, planeFromPointNormal, pointInPoly2, saacos, safeDivide, sub, unit, v3, zero,
} from "./bevel-math.ts";
import {
  BEVEL_EPSILON_ANG, PRO_CIRCLE_R, PRO_LINE_R, PRO_SQUARE_IN_R, PRO_SQUARE_R, type Profile, type ProfileParams, type ProfileSpacing,
  calculateProfile, findProfileFullness, getProfilePoint, makeUnitCubeMap, makeUnitSquareMap, newProfile, setProfileSpacing, snapToSuperellipsoid,
} from "./bevel-profile.ts";

// ───────────────────────────── 常数（bmesh_bevel.cc 开头） ─────────────────────────────
const BEVEL_EPSILON_D = 1e-6;
const BEVEL_EPSILON = 1e-6;
const BEVEL_EPSILON_SQ = 1e-12;
const BEVEL_EPSILON_BIG = 1e-4;
const BEVEL_SMALL_ANG = (10 * Math.PI) / 180;
const BEVEL_SMALL_ANG_DOT = 1 - Math.cos(BEVEL_SMALL_ANG);
const BEVEL_EPSILON_ANG_DOT = 1 - Math.cos(BEVEL_EPSILON_ANG);
const BEVEL_MATCH_SPEC_WEIGHT = 0.2;
const BEVEL_GOOD_ANGLE = 0.1;
const FLT_EPSILON = 1.1920929e-7;
const FLT_MAX = 3.4028235e38;

// ───────────────────────────── 对外的参数和结果 ─────────────────────────────
/** 宽度怎么量（Blender offset_type）：offset = 新边到原来那条边的距离（量在面里）；width = 倒出来那张面的宽；depth = 从原来的棱垂直量下去多深；
 *  percent = 沿旁边的边走它长度的百分之几（amount 是 0–100）；absolute = 沿旁边的边走多远。 */
export type BevelOffsetType = "offset" | "width" | "depth" | "percent" | "absolute";
/** 外侧斜接（大于 180° 的角）：sharp = 尖的；patch = 补一块；arc = 圆弧。内侧斜接只有 sharp / arc。 */
export type BevelMiter = "sharp" | "patch" | "arc";
/** Blender 读到的、会改的边上的两个标记（BM_ELEM_SEAM、!BM_ELEM_SMOOTH）。 */
export interface BevelEdgeMarks { readonly seam: boolean; readonly sharp: boolean }

export interface BevelOptions {
  /** 宽度（米；percent 时是 0–100）。≤ 0 = 什么都不做。 */
  readonly amount: number;
  readonly offsetType?: BevelOffsetType;
  /** 段数（≥ 1）。 */
  readonly segments?: number;
  /** 截面形状 0–1（0.5 = 圆；1 = 方；0 = 往里凹的方；0.25 以下往里凹）。 */
  readonly profile?: number;
  /** 自定义截面：控制点（小图坐标，从 (1, 0) 走到 (0, 1)）；给了就用它代替超椭圆。 */
  readonly customProfile?: readonly (readonly [number, number])[];
  /** 夹住重叠（Blender clamp_overlap，菜单默认关）。 */
  readonly clampOverlap?: boolean;
  /** 沿边滑（Blender loop_slide，默认开）。 */
  readonly loopSlide?: boolean;
  readonly markSeam?: boolean;
  readonly markSharp?: boolean;
  readonly miterOuter?: BevelMiter;
  readonly miterInner?: "sharp" | "arc";
  /** 内侧圆弧斜接往外摊多远（米，Blender spread，默认 0.1）。 */
  readonly spread?: number;
  /** 角上网格：adj = 细分的圆顶（Blender Grid Fill，默认）；cutoff = 每条倒角带末端一张截断面。 */
  readonly vmeshMethod?: "adj" | "cutoff";
  /** 读原来的边上的接缝 / 硬边（胶水给；不给 = 都当没有）。只在原来的边还活着的时候问。 */
  readonly edgeMarks?: (e: number) => BevelEdgeMarks;
  /** 挑代表面时 UV 连通块之后的比较项（越小越优先；Blender 是 [选中的 0 / 没选中 1, 材质号]）。不给 = 全一样，接着比面的中心 z、x、y。 */
  readonly faceRank?: (f: number) => readonly number[];
}

export interface BevelResult {
  /** 新长出来的面（Blender faces.out：倒角带 + 角上的网格），照建的先后。 */
  readonly faces: readonly number[];
  /** 重建过的原来的面（F_RECON）。 */
  readonly rebuilt: readonly number[];
  /** 段数 > 1 时，两边都是新长出来的面的边（圆角里面的线；胶水写成平滑）。 */
  readonly smoothEdges: readonly number[];
  /** 边的值照抄（BM_elem_attrs_copy，不抄选中）：照先后，to ← from（from 都是原来的边）。 */
  readonly edgeCopies: readonly { readonly to: number; readonly from: number }[];
  /** 抄完之后再改的接缝 / 硬边标记，照先后。 */
  readonly edgeFlags: readonly { readonly edge: number; readonly seam?: boolean; readonly sharp?: boolean }[];
  /** 实际用的宽度；被夹过 = 比要的小。 */
  readonly width: number;
  readonly clamped: boolean;
  /** 没倒的：倒边 = 不是正好两张面的边；倒点 = 连着的边不到两条的点。 */
  readonly skipped: number;
  /** 建不成跳过的面（一圈里点重复、不到三个点）。 */
  readonly badFaces: number;
}

// ───────────────────────────── 网格的读法（BMesh 的那几个问法，对着接口） ─────────────────────────────
/** 一个角 = BMLoop：点 v、从它出发的边 e、下一个 / 上一个角、所在的面。 */
class Mesh {
  private readonly coCache = new Map<number, V3>();
  private readonly fnoCache = new Map<number, V3>();
  private readonly vnoCache = new Map<number, V3>();
  readonly A: EditMesh;
  constructor(A: EditMesh) { this.A = A; }
  co(v: number): V3 { let c = this.coCache.get(v); if (!c) { c = v3(this.A.pointAt(v)); this.coCache.set(v, c); } return c; }
  /** 面的法向（Newell；三角、四边形和 Blender 的算法结果一样）。 */
  fno(f: number): V3 {
    let n = this.fnoCache.get(f);
    if (!n) {
      const P = this.A.ringPoints(f).map((p) => this.co(p)), s: V3 = [0, 0, 0];
      for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s[0] += (a[1] - b[1]) * (a[2] + b[2]); s[1] += (a[2] - b[2]) * (a[0] + b[0]); s[2] += (a[0] - b[0]) * (a[1] + b[1]); }
      n = unit(s); this.fnoCache.set(f, n);
    }
    return n;
  }
  /** 点的法向（Blender：按角度加权的面法向；没有面 = 位置方向）。 */
  vno(v: number): V3 {
    let n = this.vnoCache.get(v);
    if (!n) {
      const s: V3 = [0, 0, 0];
      for (const c of this.A.cornersOfPoint(v)) {
        const p = this.co(this.A.cornerPoint(this.A.prevCorner(c))), q = this.co(this.A.cornerPoint(this.A.nextCorner(c))), o = this.co(v);
        const a = unit(sub(p, o)), b = unit(sub(q, o));
        const w = saacos(dot(a, b));
        const fn = this.fno(this.A.cornerFace(c));
        s[0] += fn[0] * w; s[1] += fn[1] * w; s[2] += fn[2] * w;
      }
      n = isZero(s) ? unit(this.co(v)) : unit(s);
      this.vnoCache.set(v, n);
    }
    return n;
  }
  ev(e: number): readonly [number, number] { return this.A.edgePoints(e); }
  other(e: number, v: number): number { const [a, b] = this.A.edgePoints(e); return a === v ? b : a; }
  facesOfEdge(e: number): number[] { const [a, b] = this.A.edgePoints(e); return this.A.facesOnPair(a, b); }
  faceCount(e: number): number { return this.facesOfEdge(e).length; }
  /** BM_LOOPS_OF_EDGE：走这条边的角。 */
  loopsOfEdge(e: number): number[] {
    const out: number[] = [];
    for (const f of this.facesOfEdge(e)) for (const c of this.A.ringCorners(f)) if (this.A.cornerEdge(c) === e) out.push(c);
    return out;
  }
  edgeLen(e: number): number { const [a, b] = this.ev(e); return dist(this.co(a), this.co(b)); }
  /** BM_face_vert_share_loop。 */
  faceVertLoop(f: number, v: number): number | null { for (const c of this.A.ringCorners(f)) if (this.A.cornerPoint(c) === v) return c; return null; }
  /** BM_face_edge_share_loop。 */
  faceEdgeLoop(f: number, e: number): number | null { for (const c of this.A.ringCorners(f)) if (this.A.cornerEdge(c) === e) return c; return null; }
  lv(c: number): number { return this.A.cornerPoint(c); }
  le(c: number): number { return this.A.cornerEdge(c); }
  ln(c: number): number { return this.A.nextCorner(c); }
  lp(c: number): number { return this.A.prevCorner(c); }
  lf(c: number): number { return this.A.cornerFace(c); }
  edgeExists(a: number, b: number): number | null { const r = this.A.edgeRowsOfPair(a, b); return r.length ? r[0] : null; }
  /** BM_edge_calc_face_angle_signed_ex。 */
  faceAngleSigned(e: number, fallback: number): number {
    const ls = this.loopsOfEdge(e);
    if (ls.length !== 2) return fallback;
    const f1 = this.fno(this.lf(ls[0])), f2 = this.fno(this.lf(ls[1]));
    const ang = angleNormalized(f1, f2);
    let convex = true;
    if (!(f1[0] === f2[0] && f1[1] === f2[1] && f1[2] === f2[2])) convex = dot(sub(this.co(this.lv(this.ln(ls[0]))), this.co(this.lv(ls[0]))), cross(f1, f2)) > 0;
    return convex ? ang : -ang;
  }
  /** BM_face_point_inside_test。 */
  facePointInside(f: number, co: RV3): boolean {
    const proj = axisDominantProject(this.fno(f));
    return pointInPoly2(proj(co), this.A.ringPoints(f).map((p) => proj(this.co(p))));
  }
  /** BM_face_calc_center_bounds。 */
  faceCenterBounds(f: number): V3 {
    const P = this.A.ringPoints(f).map((p) => this.co(p));
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const p of P) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); }
    return [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  }
}

// ───────────────────────────── 数据结构（照 Blender 的 struct） ─────────────────────────────
interface NewVert { v: number | null; co: V3 }
interface EdgeHalf {
  next: EdgeHalf; prev: EdgeHalf;
  e: number;
  fprev: number | null; fnext: number | null;
  leftv: BoundVert | null; rightv: BoundVert | null;
  profileIndex: number; seg: number;
  offsetL: number; offsetR: number; offsetLSpec: number; offsetRSpec: number;
  isBev: boolean; isRev: boolean; isSeam: boolean; visitedRpo: boolean;
}
interface BoundVert {
  next: BoundVert; prev: BoundVert;
  nv: NewVert;
  efirst: EdgeHalf | null; elast: EdgeHalf | null; eon: EdgeHalf | null; ebev: EdgeHalf | null;
  index: number; sinratio: number;
  adjchain: BoundVert | null;
  profile: Profile;
  anySeam: boolean; visited: boolean; isArcStart: boolean; isPatchStart: boolean; isProfileStart: boolean;
  seamLen: number; sharpLen: number;
}
const MeshKind = { NONE: 0, POLY: 1, ADJ: 2, TRI_FAN: 3, CUTOFF: 4 } as const;
type MeshKind = (typeof MeshKind)[keyof typeof MeshKind];
interface VMesh { mesh: NewVert[]; boundstart: BoundVert | null; count: number; seg: number; meshKind: MeshKind }
interface BevVert {
  v: number; edgecount: number; selcount: number; wirecount: number; offset: number;
  anySeam: boolean; visited: boolean;
  edges: EdgeHalf[]; wireEdges: number[]; vmesh: VMesh;
}
const FKind = { NONE: 0, ORIG: 1, VERT: 2, EDGE: 3, RECON: 4 } as const;
type FKind = (typeof FKind)[keyof typeof FKind];
const AngleKind = { SMALLER: -1, STRAIGHT: 0, LARGER: 1 } as const;
type AngleKind = (typeof AngleKind)[keyof typeof AngleKind];

interface BP {
  readonly M: Mesh;
  readonly A: EditMesh;
  offset: number;
  readonly offsetType: BevelOffsetType;
  readonly custom: boolean;
  readonly affectVerts: boolean;
  readonly seg: number;
  readonly profile: number;
  readonly proSuperR: number;
  readonly loopSlide: boolean;
  readonly limitOffset: boolean;
  readonly offsetAdjust: boolean;
  readonly markSeam: boolean;
  readonly markSharp: boolean;
  readonly miterOuter: BevelMiter;
  readonly miterInner: BevelMiter;
  readonly spread: number;
  readonly cutoff: boolean;
  readonly pp: ProfileParams;
  readonly spacing: ProfileSpacing;
  readonly spacingMiter: ProfileSpacing | null;
  readonly vertHash: Map<number, BevVert>;
  readonly faceKind: Map<number, FKind>;
  readonly marks: (e: number) => BevelEdgeMarks;
  readonly faceRank: (f: number) => readonly number[];
  readonly edgeCopies: { to: number; from: number }[];
  readonly edgeFlags: { edge: number; seam?: boolean; sharp?: boolean }[];
  badFaces: number;
}

// ───────────────────────────── 小工具 ─────────────────────────────
/** nearly_parallel。 */
function nearlyParallel(d1: RV3, d2: RV3): boolean {
  const ang = angle(d1, d2);
  return Math.abs(ang) < BEVEL_EPSILON_ANG || Math.abs(ang - Math.PI) < BEVEL_EPSILON_ANG;
}
/** nearly_parallel_normalized。 */
const nearlyParallelNormalized = (d1: RV3, d2: RV3): boolean => nearF(Math.abs(dot(d1, d2)), 1.0, BEVEL_EPSILON_ANG_DOT);

/** add_new_bound_vert。 */
function addNewBoundVert(vm: VMesh, co: RV3): BoundVert {
  const ans = {
    nv: { v: null, co: v3(co) }, efirst: null, elast: null, eon: null, ebev: null, index: 0, sinratio: 1.0, adjchain: null,
    profile: newProfile(), anySeam: false, visited: false, isArcStart: false, isPatchStart: false, isProfileStart: false, seamLen: 0, sharpLen: 0,
  } as unknown as BoundVert;
  if (!vm.boundstart) { ans.index = 0; vm.boundstart = ans; ans.next = ans.prev = ans; }
  else {
    const tail = vm.boundstart.prev;
    ans.index = tail.index + 1; ans.prev = tail; ans.next = vm.boundstart; tail.next = ans; vm.boundstart.prev = ans;
  }
  vm.count++;
  return ans;
}
const adjustBoundVert = (bv: BoundVert, co: RV3): void => { bv.nv.co = v3(co); };
/** mesh_vert：(i 第几个边界点, j 第几圈, k 第几段)。 */
function meshVert(vm: VMesh, i: number, j: number, k: number): NewVert {
  const nj = Math.floor(vm.seg / 2) + 1, nk = vm.seg + 1;
  return vm.mesh[i * nk * nj + j * nk + k];
}
const allocMesh = (n: number, seg: number): NewVert[] => Array.from({ length: n * (Math.floor(seg / 2) + 1) * (seg + 1) }, () => ({ v: null, co: zero() }));
/** create_mesh_bmvert。 */
function createMeshBmvert(bp: BP, vm: VMesh, i: number, j: number, k: number): void {
  const nv = meshVert(vm, i, j, k);
  nv.v = bp.A.addPoints(nv.co)[0];
}
/** copy_mesh_vert。 */
function copyMeshVert(vm: VMesh, ito: number, jto: number, kto: number, ifrom: number, jfrom: number, kfrom: number): void {
  const to = meshVert(vm, ito, jto, kto), from = meshVert(vm, ifrom, jfrom, kfrom);
  to.v = from.v; to.co = v3(from.co);
}
/** find_edge_half。 */
const findEdgeHalf = (bv: BevVert, e: number): EdgeHalf | null => bv.edges.find((x) => x.e === e) ?? null;
/** find_bevvert。 */
const findBevVert = (bp: BP, v: number): BevVert | null => bp.vertHash.get(v) ?? null;
/** find_other_end_edge_half。 */
function findOtherEndEdgeHalf(bp: BP, e: EdgeHalf): { eh: EdgeHalf | null; bv: BevVert | null } {
  const [v1, v2] = bp.M.ev(e.e);
  const bvo = findBevVert(bp, e.isRev ? v1 : v2);
  if (bvo) return { eh: findEdgeHalf(bvo, e.e), bv: bvo };
  return { eh: null, bv: null };
}
/** next_bev。 */
function nextBev(bv: BevVert, from: EdgeHalf | null): EdgeHalf | null {
  const start = from ?? bv.edges[bv.edgecount - 1];
  let e = start;
  do { if (e.isBev) return e; } while ((e = e.next) !== start);
  return null;
}
/** count_ccw_edges_between。 */
function countCcwEdgesBetween(e1: EdgeHalf, e2: EdgeHalf): number {
  let count = 0, e = e1;
  do { if (e === e2) break; e = e.next; count++; } while (e !== e1);
  return count;
}
/** edges_face_connected_at_vert。 */
function edgesFaceConnectedAtVert(M: Mesh, e1: number, e2: number): boolean {
  for (const l of M.loopsOfEdge(e1)) if (M.le(M.lp(l)) === e2 || M.le(M.ln(l)) === e2) return true;
  return false;
}
const recordFaceKind = (bp: BP, f: number | null, k: FKind): void => { if (f !== null) bp.faceKind.set(f, k); };
const getFaceKind = (bp: BP, f: number): FKind => bp.faceKind.get(f) ?? FKind.ORIG;

/** boundvert_rep_face：挨着这个边界点的代表面（和第二候选）。 */
function boundvertRepFace(v: BoundVert): { frep: number | null; fother: number | null } {
  let frep: number | null, frep2: number | null = null;
  if (v.ebev) {
    frep = v.ebev.fprev;
    if (v.efirst!.fprev !== frep) frep2 = v.efirst!.fprev;
  } else if (v.efirst) {
    frep = v.efirst.fprev;
    if (frep !== null) {
      if (v.elast!.fnext !== frep) frep2 = v.elast!.fnext;
      else if (v.efirst.fnext !== frep) frep2 = v.efirst.fnext;
      else if (v.elast!.fprev !== frep) frep2 = v.efirst.fprev;
    } else if (v.efirst.fnext !== null) {
      frep = v.efirst.fnext;
      if (v.elast!.fnext !== frep) frep2 = v.elast!.fnext;
    } else if (v.elast!.fprev !== null) frep = v.elast!.fprev;
  } else if (v.prev.elast) {
    frep = v.prev.elast.fnext;
    if (v.next.efirst) {
      if (frep !== null) frep2 = v.next.efirst.fprev;
      else frep = v.next.efirst.fprev;
    }
  } else frep = null;
  return { frep, fother: frep2 };
}

/** bev_create_ngon（不插值）：建一张面；rep = 面上的值照着谁（Blender facerep ?? face_arr[0]）。recon = 重建原来的面（照着它），否则挨着它。
 *  一圈里连着的重复点去掉；还有重复 / 不到三个点 = 建不成，跳过并记一笔。 */
function bevCreateNgon(bp: BP, verts: readonly (number | null)[], rep: number | null, recon = false): number | null {
  const ring: number[] = [];
  for (const v of verts) if (v !== null && ring[ring.length - 1] !== v) ring.push(v);
  while (ring.length > 1 && ring[0] === ring[ring.length - 1]) ring.pop();
  if (ring.length < 3 || new Set(ring).size !== ring.length) { bp.badFaces++; return null; }
  const how: FaceHow | undefined = rep === null ? undefined : recon ? { from: rep } : { near: rep };
  return bp.A.buildFaces([ring], [how]).faces[0];
}

/** choose_rep_face：几张候选面里挑一张当代表（UV 连通块没有；接着比 faceRank、面的中心 z、x、y）。 */
function chooseRepFace(bp: BP, faces: readonly (number | null)[]): number | null {
  const n = faces.length, still: boolean[] = [], vals: number[][] = [];
  let numViable = 0;
  for (let f = 0; f < n; f++) {
    const bmf = faces[f];
    if (bmf === null) { still.push(false); vals.push([]); continue; }
    still.push(true); numViable++;
    const c = bp.M.faceCenterBounds(bmf);
    vals.push([0, ...bp.faceRank(bmf), c[2], c[0], c[1]]);
  }
  const width = Math.max(0, ...vals.map((v) => v.length));
  let best = -1;
  for (let vi = 0; numViable > 1 && vi < width; vi++) {
    for (let f = 0; f < n; f++) {
      if (!still[f] || f === best) continue;
      if (best === -1) { best = f; continue; }
      const a = vals[f][vi] ?? 0, b = vals[best][vi] ?? 0;
      if (a < b) {
        best = f;
        for (let i = f - 1; i >= 0; i--) if (still[i]) { still[i] = false; numViable--; }
      } else if (a > b) { still[f] = false; numViable--; }
    }
  }
  if (best === -1) best = 0;
  return faces[best];
}

// ───────────────────────────── 宽度、交点（build_boundary 用的那一批） ─────────────────────────────
/** slide_dist：沿 e 从 v 走 d。 */
function slideDist(bp: BP, e: EdgeHalf, v: number, d: number): V3 {
  const [dir, l] = normalized(sub(bp.M.co(v), bp.M.co(bp.M.other(e.e, v))));
  if (d > l) d = l - 50.0 * BEVEL_EPSILON_D;
  return madd(bp.M.co(v), dir, -d);
}
/** is_outside_edge。 */
function isOutsideEdge(bp: BP, e: EdgeHalf, co: RV3): number | null {
  const [a, b] = bp.M.ev(e.e), l1 = bp.M.co(a);
  const [u, lenu] = normalized(sub(bp.M.co(b), l1));
  const lambda = dot(u, sub(co, l1));
  if (lambda <= -BEVEL_EPSILON_BIG * lenu) return a;
  if (lambda >= (1.0 + BEVEL_EPSILON_BIG) * lenu) return b;
  return null;
}
/** edges_angle_kind。 */
function edgesAngleKind(bp: BP, e1: EdgeHalf, e2: EdgeHalf, v: number): AngleKind {
  const M = bp.M, dir1 = unit(sub(M.co(v), M.co(M.other(e1.e, v)))), dir2 = unit(sub(M.co(v), M.co(M.other(e2.e, v))));
  if (nearlyParallelNormalized(dir1, dir2)) return AngleKind.STRAIGHT;
  const c = unit(cross(dir1, dir2));
  const no = e1.fnext !== null ? M.fno(e1.fnext) : e2.fprev !== null ? M.fno(e2.fprev) : M.vno(v);
  return dot(c, no) < 0 ? AngleKind.LARGER : AngleKind.SMALLER;
}
/** point_between_edges。 */
function pointBetweenEdges(bp: BP, co: RV3, v: number, f: number, e1: EdgeHalf, e2: EdgeHalf): boolean {
  const M = bp.M, fno = M.fno(f);
  const dir1 = unit(sub(M.co(v), M.co(M.other(e1.e, v)))), dir2 = unit(sub(M.co(v), M.co(M.other(e2.e, v)))), dirco = unit(sub(M.co(v), co));
  let ang11 = angleNormalized(dir1, dir2), ang1co = angleNormalized(dir1, dirco);
  if (dot(cross(dir1, dir2), fno) < 0) ang11 = Math.PI * 2 - ang11;
  if (dot(cross(dir1, dirco), fno) < 0) ang1co = Math.PI * 2 - ang1co;
  return ang11 - ang1co > -BEVEL_EPSILON_ANG;
}
/** edge_edge_angle_less_than_180。 */
function edgeEdgeAngleLessThan180(bp: BP, e1: number, e2: number, f: number): boolean {
  const M = bp.M, [a1, b1] = M.ev(e1), [a2, b2] = M.ev(e2);
  let v: number, v1: number, v2: number;
  if (a1 === a2) { v = a1; v1 = b1; v2 = b2; }
  else if (a1 === b2) { v = a1; v1 = b1; v2 = a2; }
  else if (b1 === a2) { v = b1; v1 = a1; v2 = b2; }
  else if (b1 === b2) { v = b1; v1 = a1; v2 = a2; }
  else return false;
  return dot(cross(sub(M.co(v1), M.co(v)), sub(M.co(v2), M.co(v))), M.fno(f)) > 0;
}
/** offset_meet_lines_percent_or_absolute。 */
function offsetMeetLinesPercentOrAbsolute(bp: BP, e1: EdgeHalf, e2: EdgeHalf, v: number): [V3, V3, V3, V3] {
  const M = bp.M, v1 = M.other(e1.e, v), v2 = M.other(e2.e, v), f1 = e1.fnext, f2 = e2.fprev;
  let noOffsets = f1 === null || f2 === null;
  if (!noOffsets) {
    const l0 = M.faceVertLoop(f1!, v1), l3 = M.faceVertLoop(f2!, v2), l4 = M.faceVertLoop(f1!, v), l5 = M.faceVertLoop(f2!, v);
    if (l0 === null || l3 === null || l4 === null || l5 === null) noOffsets = true;
    else {
      const e0 = M.le(l0), e3 = M.le(M.lp(l3)), e4 = M.le(M.lp(l4)), e5 = M.le(l5);
      noOffsets = !edgeEdgeAngleLessThan180(bp, e0, e1.e, f1!) || !edgeEdgeAngleLessThan180(bp, e1.e, e4, f1!) ||
        !edgeEdgeAngleLessThan180(bp, e2.e, e3, f2!) || !edgeEdgeAngleLessThan180(bp, e5, e2.e, f1!);
      if (!noOffsets) {
        let d0: number, d3: number, d4: number, d5: number;
        if (bp.offsetType === "absolute") d0 = d3 = d4 = d5 = bp.offset;
        else { d0 = (bp.offset * M.edgeLen(e0)) / 100; d3 = (bp.offset * M.edgeLen(e3)) / 100; d4 = (bp.offset * M.edgeLen(e4)) / 100; d5 = (bp.offset * M.edgeLen(e5)) / 100; }
        const fake = (e: number) => ({ e }) as EdgeHalf;
        return [slideDist(bp, fake(e4), v, d4), slideDist(bp, fake(e0), v1, d0), slideDist(bp, fake(e5), v, d5), slideDist(bp, fake(e3), v2, d3)];
      }
    }
  }
  return [v3(M.co(v)), v3(M.co(v1)), v3(M.co(v)), v3(M.co(v2))];
}

/** offset_meet：e1、e2 的偏移线交点（e1 在 e2 前面，绕 v 逆时针）。 */
function offsetMeet(bp: BP, e1: EdgeHalf, e2: EdgeHalf, v: number, f: number | null, edgesBetween: boolean, eInPlane: EdgeHalf | null): V3 {
  const M = bp.M, vco = M.co(v);
  let dir1 = sub(vco, M.co(M.other(e1.e, v)));
  const dir2 = sub(M.co(M.other(e2.e, v)), vco);
  let dir1n: V3 = zero(), dir2p: V3 = zero();
  if (edgesBetween) {
    dir1n = sub(M.co(M.other(e1.next.e, v)), vco);
    dir2p = sub(vco, M.co(M.other(e2.prev.e, v)));
  }
  let ang = angle(dir1, dir2);
  let meetco: V3;
  if (ang < BEVEL_EPSILON_ANG) {
    let normV: V3;
    if (f !== null) normV = M.fno(f);
    else {
      let fcount = 0; normV = zero();
      for (let el = e1; el !== e2; el = el.next) if (el.fnext !== null) { normV = add(normV, M.fno(el.fnext)); fcount++; }
      normV = fcount === 0 ? M.vno(v) : mul(normV, 1 / fcount);
    }
    dir1 = add(dir1, dir2);
    const normPerp1 = unit(cross(dir1, normV));
    let d = Math.max(e1.offsetR, e2.offsetL);
    d = d / Math.cos(ang / 2);
    meetco = madd(vco, normPerp1, d);
  } else if (Math.abs(ang - Math.PI) < BEVEL_EPSILON_ANG) {
    meetco = slideDist(bp, e2, v, Math.max(e1.offsetR, e2.offsetL));
  } else {
    let normV1: V3, normV2: V3;
    if (f !== null && ang < BEVEL_SMALL_ANG) { normV1 = M.fno(f); normV2 = M.fno(f); }
    else if (!edgesBetween) {
      normV1 = unit(cross(dir2, dir1));
      if (dot(normV1, f !== null ? M.fno(f) : M.vno(v)) < 0) normV1 = neg(normV1);
      normV2 = normV1;
    } else {
      normV1 = unit(cross(dir1n, dir1));
      let ff = e1.fnext;
      if (dot(normV1, ff !== null ? M.fno(ff) : M.vno(v)) < 0) normV1 = neg(normV1);
      normV2 = unit(cross(dir2, dir2p));
      ff = e2.fprev;
      if (dot(normV2, ff !== null ? M.fno(ff) : M.vno(v)) < 0) normV2 = neg(normV2);
    }
    const normPerp1 = unit(cross(dir1, normV1)), normPerp2 = unit(cross(dir2, normV2));
    let off1a: V3, off1b: V3, off2a: V3, off2b: V3;
    if (bp.offsetType === "percent" || bp.offsetType === "absolute") [off1a, off1b, off2a, off2b] = offsetMeetLinesPercentOrAbsolute(bp, e1, e2, v);
    else {
      off1a = madd(vco, normPerp1, e1.offsetR); off1b = add(off1a, dir1);
      off2a = madd(vco, normPerp2, e2.offsetL); off2b = add(off2a, dir2);
    }
    const is = isectLineLine(off1a, off1b, off2a, off2b);
    if (is.kind === 0) meetco = v3(off1a);
    else {
      meetco = is.i1;
      let closer: number | null;
      if (e1.offsetR === 0 && (closer = isOutsideEdge(bp, e1, meetco)) !== null) meetco = v3(M.co(closer));
      if (e2.offsetL === 0 && (closer = isOutsideEdge(bp, e2, meetco)) !== null) meetco = v3(M.co(closer));
      if (edgesBetween && e1.offsetR > 0 && e2.offsetL > 0) {
        if (is.kind === 2) meetco = mid(meetco, is.i2);
        for (let e = e1; e !== e2; e = e.next) {
          const fnext = e.fnext;
          if (fnext === null) continue;
          const plane = planeFromPointNormal(vco, M.fno(fnext));
          const dropco = closestToPlaneNormalized(plane, meetco);
          if (eInPlane) {
            ang = angle(M.fno(fnext), M.fno(eInPlane.fnext!));
            if (Math.abs(ang) < BEVEL_SMALL_ANG || Math.abs(ang - Math.PI) < BEVEL_SMALL_ANG) continue;
          }
          if (pointBetweenEdges(bp, dropco, v, fnext, e, e.next)) { meetco = dropco; break; }
        }
      }
    }
  }
  return meetco;
}

/** offset_meet_edge：e1、e2 里有一条偏移是 0；交回交点和角（没有交点 = co 为 null）。 */
function offsetMeetEdge(bp: BP, e1: EdgeHalf, e2: EdgeHalf, v: number): { co: V3 | null; ang: number } {
  const M = bp.M, vco = M.co(v);
  const dir1 = unit(sub(M.co(M.other(e1.e, v)), vco)), dir2 = unit(sub(M.co(M.other(e2.e, v)), vco));
  let ang = angleNormalized(dir1, dir2);
  if (Math.abs(ang) < BEVEL_GOOD_ANGLE) return { co: null, ang: 0 };
  if (dot(cross(dir1, dir2), M.vno(v)) < 0) return { co: null, ang: 2 * Math.PI - ang };
  if (Math.abs(ang - Math.PI) < BEVEL_GOOD_ANGLE) return { co: null, ang };
  const sinang = Math.sin(ang);
  const co = e1.offsetR === 0 ? madd(vco, dir1, e2.offsetL / sinang) : madd(vco, dir2, e1.offsetR / sinang);
  void ang;
  return { co, ang };
}
/** good_offset_on_edge_between。 */
const goodOffsetOnEdgeBetween = (bp: BP, e1: EdgeHalf, e2: EdgeHalf, emid: EdgeHalf, v: number): boolean =>
  offsetMeetEdge(bp, e1, emid, v).co !== null && offsetMeetEdge(bp, emid, e2, v).co !== null;
/** offset_on_edge_between：交回点、是否是两个交点的折中、sinratio。 */
function offsetOnEdgeBetween(bp: BP, e1: EdgeHalf, e2: EdgeHalf, emid: EdgeHalf, v: number): { co: V3; ok: boolean; sinratio: number } {
  const M = bp.M;
  const m1 = offsetMeetEdge(bp, e1, emid, v), m2 = offsetMeetEdge(bp, emid, e2, v);
  const sinratio = m1.ang === 0 ? 1 : Math.sin(m2.ang) / Math.sin(m1.ang);
  if (bp.offsetType === "percent" || bp.offsetType === "absolute") {
    const v2 = M.other(emid.e, v);
    const co = bp.offsetType === "percent" ? lerp(M.co(v), M.co(v2), bp.offset / 100) : madd(M.co(v), unit(sub(M.co(v2), M.co(v))), bp.offset);
    return { co, ok: true, sinratio };
  }
  if (m1.co && m2.co) return { co: mid(m1.co, m2.co), ok: true, sinratio };
  if (m1.co) return { co: m1.co, ok: false, sinratio: 1 };
  if (m2.co) return { co: m2.co, ok: false, sinratio: 1 };
  return { co: slideDist(bp, emid, v, e1.offsetR), ok: false, sinratio: 1 };
}
/** offset_in_plane。 */
function offsetInPlane(bp: BP, e: EdgeHalf, planeNo: RV3 | null, left: boolean): V3 {
  const M = bp.M, [a, b] = M.ev(e.e), v = e.isRev ? b : a;
  const dir = unit(sub(M.co(M.other(e.e, v)), M.co(v)));
  let no: V3;
  if (planeNo) no = v3(planeNo);
  else { no = zero(); if (Math.abs(dir[0]) < Math.abs(dir[1])) no[0] = 1; else no[1] = 1; }
  const fdir = unit(left ? cross(dir, no) : cross(no, dir));
  return madd(M.co(v), fdir, left ? e.offsetL : e.offsetR);
}
/** project_to_edge。 */
function projectToEdge(bp: BP, e: number, coA: RV3, coB: RV3): V3 {
  const [a, b] = bp.M.ev(e);
  const is = isectLineLine(bp.M.co(a), bp.M.co(b), coA, coB);
  return is.kind === 0 ? v3(bp.M.co(a)) : is.i1;
}

// ───────────────────────────── 截面参数 ─────────────────────────────
/** set_profile_params。 */
function setProfileParams(bp: BP, bv: BevVert, bndv: BoundVert): void {
  const M = bp.M;
  let doLinearInterp = true;
  const e = bndv.ebev, pro = bndv.profile;
  const start = v3(bndv.nv.co), end = v3(bndv.next.nv.co);
  if (e) {
    doLinearInterp = false;
    pro.superR = bp.proSuperR;
    const [a, b] = M.ev(e.e);
    pro.projDir = unit(e.isRev ? sub(M.co(b), M.co(a)) : sub(M.co(a), M.co(b)));
    pro.middle = projectToEdge(bp, e.e, start, end);
    pro.start = start; pro.end = end;
    let d1 = unit(sub(pro.middle, start)), d2 = unit(sub(pro.middle, end));
    pro.planeNo = unit(cross(d1, d2));
    if (nearlyParallel(d1, d2)) {
      pro.middle = v3(M.co(bv.v));
      if (e.prev.isBev && e.next.isBev && bv.selcount >= 3) {
        const [pa, pb] = M.ev(e.prev.e), [na, nb] = M.ev(e.next.e);
        const d3 = unit(sub(M.co(pa), M.co(pb))), d4 = unit(sub(M.co(na), M.co(nb)));
        if (nearlyParallel(d3, d4)) { pro.middle = mid(start, end); doLinearInterp = true; }
        else {
          const is = isectLineLine(start, add(start, d3), end, add(end, d4));
          if (is.kind !== 0) pro.middle = is.i1;
          else { pro.middle = mid(start, end); doLinearInterp = true; }
        }
      }
      pro.end = end;
      d1 = unit(sub(pro.middle, start)); d2 = unit(sub(pro.middle, end));
      pro.planeNo = unit(cross(d1, d2));
      if (nearlyParallel(d1, d2)) doLinearInterp = true;
      else { pro.planeCo = v3(M.co(bv.v)); pro.projDir = v3(pro.planeNo); }
    }
    pro.planeCo = v3(start);
  } else if (bndv.isArcStart) {
    pro.start = start; pro.end = end; pro.superR = PRO_CIRCLE_R;
    pro.planeCo = zero(); pro.planeNo = zero(); pro.projDir = zero();
    doLinearInterp = false;
  } else if (bp.affectVerts) {
    pro.start = start; pro.middle = v3(M.co(bv.v)); pro.end = end; pro.superR = bp.proSuperR;
    pro.planeCo = zero(); pro.planeNo = zero(); pro.projDir = zero();
    doLinearInterp = false;
  }
  if (doLinearInterp) {
    pro.superR = PRO_LINE_R; pro.start = start; pro.end = end; pro.middle = mid(start, end);
    pro.planeCo = zero(); pro.planeNo = zero(); pro.projDir = zero();
  }
}
/** move_profile_plane。 */
function moveProfilePlane(bp: BP, bndv: BoundVert, bmv: number): void {
  const pro = bndv.profile;
  if (isZero(pro.projDir)) return;
  const d1 = unit(sub(bp.M.co(bmv), pro.start)), d2 = unit(sub(bp.M.co(bmv), pro.end));
  const [no, l1] = normalized(cross(d1, d2)), [no2, l2] = normalized(cross(d1, pro.projDir)), [no3, l3] = normalized(cross(d2, pro.projDir));
  if (l1 > BEVEL_EPSILON_BIG && l2 > BEVEL_EPSILON_BIG && l3 > BEVEL_EPSILON_BIG) {
    const dot2 = dot(no, no2), dot3 = dot(no, no3);
    if (Math.abs(dot2) < 1 - BEVEL_EPSILON_BIG && Math.abs(dot3) < 1 - BEVEL_EPSILON_BIG) bndv.profile.planeNo = no;
  }
  pro.specialParams = true;
}
/** move_weld_profile_planes。 */
function moveWeldProfilePlanes(bp: BP, bv: BevVert, b1: BoundVert, b2: BoundVert): void {
  if (isZero(b1.profile.projDir) || isZero(b2.profile.projDir)) return;
  const vco = bp.M.co(bv.v), d1 = sub(vco, b1.nv.co), d2 = sub(vco, b2.nv.co);
  const [no, l1] = normalized(cross(d1, d2)), [no2, l2] = normalized(cross(d1, b1.profile.projDir)), [no3, l3] = normalized(cross(d2, b2.profile.projDir));
  if (l1 > BEVEL_EPSILON && (l2 > BEVEL_EPSILON || l3 > BEVEL_EPSILON)) {
    const dot1 = Math.abs(dot(no, no2)), dot2 = Math.abs(dot(no, no3));
    if (Math.abs(dot1 - 1) > BEVEL_EPSILON) b1.profile.planeNo = v3(no);
    if (Math.abs(dot2 - 1) > BEVEL_EPSILON) b2.profile.planeNo = v3(no);
  }
  b1.profile.specialParams = true; b2.profile.specialParams = true;
}
/** bev_ccw_test。 */
function bevCcwTest(bp: BP, a: number, b: number, f: number | null): number {
  if (f === null) return 0;
  const la = bp.M.faceEdgeLoop(f, a), lb = bp.M.faceEdgeLoop(f, b);
  if (la === null || lb === null) return 0;
  return bp.M.ln(lb) === la ? 1 : -1;
}
const calcProfile = (bp: BP, bndv: BoundVert, reversed: boolean, miter: boolean): void =>
  calculateProfile(bp.pp, bp.spacing, bp.spacingMiter, bndv.profile, reversed, miter);
const profilePoint = (bp: BP, pro: Profile, i: number, nseg: number): V3 => getProfilePoint(bp.pp, bp.spacing, pro, i, nseg);

// ───────────────────────────── 接缝 / 硬边延伸 ─────────────────────────────
/** HASNOT_SEAMSHARP：seam = 这条边不是接缝；sharp = 这条边不是硬边。 */
const hasNot = (bp: BP, eh: EdgeHalf, seam: boolean): boolean => (seam ? !bp.marks(eh.e).seam : !bp.marks(eh.e).sharp);
/** check_edge_data_seam_sharp_edges。 */
function checkEdgeDataSeamSharpEdges(bp: BP, bv: BevVert, seam: boolean): void {
  let e = bv.edges[0], efirst = bv.edges[0];
  while (hasNot(bp, e, seam)) { e = e.next; if (e === efirst) break; }
  if (hasNot(bp, e, seam)) return;
  efirst = e;
  do {
    let flagCount = 0, ne = e.next;
    while (hasNot(bp, ne, seam) && ne !== efirst) { if (ne.isBev) flagCount++; ne = ne.next; }
    if (ne === e || (ne === efirst && hasNot(bp, efirst, seam))) break;
    if (seam) e.rightv!.seamLen = flagCount; else e.rightv!.sharpLen = flagCount;
    e = ne;
  } while (e !== efirst);
}
/** bevel_extend_edge_data_ex。 */
function bevelExtendEdgeDataEx(bp: BP, bv: BevVert, seam: boolean): void {
  const vm = bv.vmesh;
  let bcur = vm.boundstart!, start = bcur;
  const mark = (e: number | null): void => { if (e !== null) bp.edgeFlags.push(seam ? { edge: e, seam: true } : { edge: e, sharp: true }); };
  do {
    const extendLen = seam ? bcur.seamLen : bcur.sharpLen;
    if (extendLen) {
      if (!vm.boundstart!.seamLen && start === vm.boundstart) start = bcur;
      const idxEnd = bcur.index + extendLen;
      for (let i = bcur.index; i < idxEnd; i++) {
        let v1 = meshVert(vm, i % vm.count, 0, 0).v!;
        for (let k = 1; k < vm.seg; k++) {
          const v2 = meshVert(vm, i % vm.count, 0, k).v!;
          mark(bp.M.edgeExists(v1, v2));
          v1 = v2;
        }
        const v3_ = meshVert(vm, (i + 1) % vm.count, 0, 0).v!;
        mark(bp.M.edgeExists(v1, v3_));
        bcur = bcur.next;
      }
    } else bcur = bcur.next;
  } while (bcur !== start);
}
/** bevel_extend_edge_data。 */
function bevelExtendEdgeData(bp: BP, bv: BevVert): void {
  if (bv.vmesh.meshKind === MeshKind.TRI_FAN || bv.selcount < 2) return;
  bevelExtendEdgeDataEx(bp, bv, true);
  bevelExtendEdgeDataEx(bp, bv, false);
}
/** set_bound_vert_seams。 */
function setBoundVertSeams(bp: BP, bv: BevVert): void {
  bv.anySeam = false;
  let v = bv.vmesh.boundstart!;
  do {
    v.anySeam = false;
    for (let e = v.efirst; e; e = e.next) { v.anySeam ||= e.isSeam; if (e === v.elast) break; }
    bv.anySeam ||= v.anySeam;
  } while ((v = v.next) !== bv.vmesh.boundstart);
  if (bp.markSeam) checkEdgeDataSeamSharpEdges(bp, bv, true);
  if (bp.markSharp) checkEdgeDataSeamSharpEdges(bp, bv, false);
}
/** eh_on_plane。 */
function ehOnPlane(bp: BP, e: EdgeHalf): boolean {
  if (e.fprev !== null && e.fnext !== null) {
    const d = dot(bp.M.fno(e.fprev), bp.M.fno(e.fnext));
    if (Math.abs(d + 1) <= BEVEL_EPSILON_BIG || Math.abs(d - 1) <= BEVEL_EPSILON_BIG) return true;
  }
  return false;
}
/** calculate_vm_profiles。 */
function calculateVmProfiles(bp: BP, bv: BevVert, vm: VMesh): void {
  let bndv = vm.boundstart!;
  do {
    if (!bndv.profile.specialParams) setProfileParams(bp, bv, bndv);
    let miterProfile = false, reverseProfile = false;
    if (bp.custom) {
      miterProfile = bndv.isArcStart || bndv.isPatchStart;
      reverseProfile = !bndv.isProfileStart && !miterProfile;
    }
    calcProfile(bp, bndv, reverseProfile, miterProfile);
  } while ((bndv = bndv.next) !== vm.boundstart);
}

// ───────────────────────────── 每个点上的新点（build_boundary） ─────────────────────────────
/** build_boundary_vertex_only。 */
function buildBoundaryVertexOnly(bp: BP, bv: BevVert, construct: boolean): void {
  const vm = bv.vmesh, efirst = bv.edges[0];
  let e = efirst;
  do {
    const co = slideDist(bp, e, bv.v, e.offsetL);
    if (construct) { const v = addNewBoundVert(vm, co); v.efirst = v.elast = e; e.leftv = e.rightv = v; }
    else adjustBoundVert(e.leftv!, co);
  } while ((e = e.next) !== efirst);
  if (construct) {
    setBoundVertSeams(bp, bv);
    vm.meshKind = vm.count === 2 ? MeshKind.NONE : bp.seg === 1 ? MeshKind.POLY : MeshKind.ADJ;
  }
}
/** build_boundary_terminal_edge。 */
function buildBoundaryTerminalEdge(bp: BP, bv: BevVert, efirst: EdgeHalf, construct: boolean): void {
  const vm = bv.vmesh, M = bp.M;
  let e = efirst, co: V3;
  if (bv.edgecount === 2) {
    let no = e.fprev !== null ? M.fno(e.fprev) : e.fnext !== null ? M.fno(e.fnext) : null;
    co = offsetInPlane(bp, e, no, true);
    if (construct) { const b = addNewBoundVert(vm, co); b.efirst = b.elast = b.ebev = e; e.leftv = b; } else adjustBoundVert(e.leftv!, co);
    no = e.fnext !== null ? M.fno(e.fnext) : e.fprev !== null ? M.fno(e.fprev) : null;
    co = offsetInPlane(bp, e, no, false);
    if (construct) { const b = addNewBoundVert(vm, co); b.efirst = b.elast = e; e.rightv = b; } else adjustBoundVert(e.rightv!, co);
    co = slideDist(bp, e.next, bv.v, e.offsetL);
    if (construct) { const b = addNewBoundVert(vm, co); b.efirst = b.elast = e.next; e.next.leftv = e.next.rightv = b; setBoundVertSeams(bp, bv); }
    else adjustBoundVert(e.next.leftv!, co);
  } else {
    const legSlide = bp.offsetType === "percent" || bp.offsetType === "absolute";
    co = legSlide ? slideDist(bp, e.prev, bv.v, e.offsetL) : offsetMeet(bp, e.prev, e, bv.v, e.fprev, false, null);
    if (construct) { const b = addNewBoundVert(vm, co); b.efirst = e.prev; b.elast = b.ebev = e; e.leftv = b; e.prev.leftv = e.prev.rightv = b; }
    else adjustBoundVert(e.leftv!, co);
    e = e.next;
    co = legSlide ? slideDist(bp, e, bv.v, e.prev.offsetR) : offsetMeet(bp, e.prev, e, bv.v, e.fprev, false, null);
    if (construct) { const b = addNewBoundVert(vm, co); b.efirst = e.prev; b.elast = e; e.leftv = e.rightv = b; e.prev.rightv = b; }
    else adjustBoundVert(e.leftv!, co);
    let d = efirst.offsetLSpec;
    if (bp.custom || bp.profile < 0.25) d *= Math.sqrt(2);
    for (e = e.next; e.next !== efirst; e = e.next) {
      co = slideDist(bp, e, bv.v, d);
      if (construct) { const b = addNewBoundVert(vm, co); b.efirst = b.elast = e; e.leftv = e.rightv = b; } else adjustBoundVert(e.leftv!, co);
    }
  }
  if (bv.edgecount >= 3) {
    const bndv = vm.boundstart!;
    setProfileParams(bp, bv, bndv);
    moveProfilePlane(bp, bndv, bv.v);
  }
  if (construct) {
    setBoundVertSeams(bp, bv);
    if (vm.count === 2 && bv.edgecount === 3) vm.meshKind = MeshKind.NONE;
    else if (vm.count === 3) {
      let useTriFan = true;
      if (bp.custom) {
        let bndv = efirst.leftv!;
        const plane = planeFromPointNormal(bndv.profile.planeCo, bndv.profile.planeNo);
        bndv = efirst.rightv!.next;
        if (distSqToPlane(bndv.nv.co, plane) < BEVEL_EPSILON_BIG) useTriFan = false;
      }
      vm.meshKind = useTriFan ? MeshKind.TRI_FAN : MeshKind.POLY;
    } else vm.meshKind = MeshKind.POLY;
  }
}
/** adjust_miter_coords。 */
function adjustMiterCoords(bp: BP, bv: BevVert, emiter: EdgeHalf): void {
  const M = bp.M, v1 = emiter.rightv!;
  let v3_: BoundVert;
  if (bp.miterOuter === "patch") v3_ = v1.next.next; else v3_ = v1.next;
  const v1prev = v1.prev, v3next = v3_.next;
  const co2 = v3(v1.nv.co);
  if (v1.isArcStart) v1.profile.middle = v3(co2);
  let edgeDir = unit(sub(M.co(bv.v), M.co(M.other(emiter.e, bv.v))));
  const d = bp.offset / (bp.seg / 2);
  let lineP = madd(co2, edgeDir, d);
  const co1 = isectLinePlane(co2, lineP, v1prev.nv.co, edgeDir) ?? lineP;
  adjustBoundVert(v1, co1);
  const emiterOther = v3_.elast!;
  edgeDir = unit(sub(M.co(bv.v), M.co(M.other(emiterOther.e, bv.v))));
  lineP = madd(co2, edgeDir, d);
  const co3 = isectLinePlane(co2, lineP, v3next.nv.co, edgeDir) ?? lineP;   // Blender 这里退路写成了 co1（笔误），照意思写成 co3
  adjustBoundVert(v3_, co3);
}
/** adjust_miter_inner_coords。 */
function adjustMiterInnerCoords(bp: BP, bv: BevVert, emiter: EdgeHalf | null): void {
  const M = bp.M, vstart = bv.vmesh.boundstart!;
  let v = vstart;
  do {
    if (v.isArcStart) {
      const v3_ = v.next;
      let e = v.efirst!;
      if (e !== emiter) {
        const co = v3(v.nv.co);
        let edgeDir = unit(sub(M.co(M.other(e.e, bv.v)), M.co(bv.v)));
        v.nv.co = madd(co, edgeDir, bp.spread);
        e = v3_.elast!;
        edgeDir = unit(sub(M.co(M.other(e.e, bv.v)), M.co(bv.v)));
        v3_.nv.co = madd(co, edgeDir, bp.spread);
      }
      v = v3_.next;
    } else v = v.next;
  } while (v !== vstart);
}
/** build_boundary。 */
function buildBoundary(bp: BP, bv: BevVert, construct: boolean): void {
  if (bv.edgecount <= 1) return;
  if (bp.affectVerts) { buildBoundaryVertexOnly(bp, bv, construct); return; }
  const vm = bv.vmesh;
  const efirst = nextBev(bv, null)!;
  if (bv.selcount === 1) { buildBoundaryTerminalEdge(bp, bv, efirst, construct); return; }
  const miterOuter: BevelMiter = bv.selcount >= 3 ? bp.miterOuter : "sharp";
  const miterInner = bp.miterInner;
  let emiter: EdgeHalf | null = null;
  let e = efirst;
  do {
    let eon: EdgeHalf | null = null;
    let inPlane = 0, notInPlane = 0, enip: EdgeHalf | null = null, eip: EdgeHalf | null = null;
    let e2: EdgeHalf;
    for (e2 = e.next; !e2.isBev; e2 = e2.next) { if (ehOnPlane(bp, e2)) { inPlane++; eip = e2; } else { notInPlane++; enip = e2; } }
    let r = 1, co: V3;
    if (inPlane === 0 && notInPlane === 0) co = offsetMeet(bp, e, e2, bv.v, e.fnext, false, null);
    else if (notInPlane > 0) {
      if (bp.loopSlide && notInPlane === 1 && goodOffsetOnEdgeBetween(bp, e, e2, enip!, bv.v)) {
        const o = offsetOnEdgeBetween(bp, e, e2, enip!, bv.v);
        co = o.co; if (o.ok) { eon = enip; r = o.sinratio; }
      } else co = offsetMeet(bp, e, e2, bv.v, null, true, eip);
    } else if (bp.loopSlide && inPlane === 1 && goodOffsetOnEdgeBetween(bp, e, e2, eip!, bv.v)) {
      const o = offsetOnEdgeBetween(bp, e, e2, eip!, bv.v);
      co = o.co; if (o.ok) { eon = eip; r = o.sinratio; }
    } else co = offsetMeet(bp, e, e2, bv.v, e.fnext, false, null);

    const angKind = edgesAngleKind(bp, e, e2, bv.v);
    const special = (miterOuter !== "sharp" && !emiter && angKind === AngleKind.LARGER) || (miterInner !== "sharp" && angKind === AngleKind.SMALLER);
    if (construct) {
      const v = addNewBoundVert(vm, co);
      v.efirst = e; v.elast = e2; v.ebev = e2; v.eon = eon;
      if (eon) v.sinratio = r;
      e.rightv = v; e2.leftv = v;
      for (let e3 = e.next; e3 !== e2; e3 = e3.next) e3.leftv = e3.rightv = v;
      if (special) {
        if (angKind === AngleKind.LARGER) emiter = e;
        const v1 = v;
        v1.ebev = null;
        const patch = angKind === AngleKind.LARGER && miterOuter === "patch";
        const v2 = patch ? addNewBoundVert(vm, co) : null;
        const v3_ = addNewBoundVert(vm, co);
        v3_.ebev = e2; v3_.efirst = e2; v3_.elast = e2; v3_.eon = null;
        e2.leftv = v3_;
        if (patch) {
          v1.isPatchStart = true;
          v2!.eon = v1.eon; v2!.sinratio = v1.sinratio; v2!.ebev = null;
          v1.eon = null; v1.sinratio = 1; v1.elast = e;
          if (e.next === e2) { v2!.efirst = null; v2!.elast = null; }
          else {
            v2!.efirst = e.next;
            for (let e3 = e.next; e3 !== e2; e3 = e3.next) { e3.leftv = e3.rightv = v2; v2!.elast = e3; }
          }
        } else {
          v1.isArcStart = true;
          v1.profile.middle = v3(co);
          if (e.next === e2) v1.elast = v1.efirst;
          else {
            const between = inPlane + notInPlane, bet2 = Math.floor(between / 2), betodd = between % 2 === 1;
            let i = 0;
            for (let e3 = e.next; e3 !== e2; e3 = e3.next) {
              v1.elast = e3;
              e3.profileIndex = i < bet2 ? 0 : betodd && i === bet2 ? Math.floor(bp.seg / 2) : bp.seg;
              i++;
            }
          }
        }
      }
    } else if (special) {
      if (angKind === AngleKind.LARGER) emiter = e;
      const v1 = e.rightv!;
      const patch = angKind === AngleKind.LARGER && miterOuter === "patch";
      const v2 = patch ? v1.next : null, v3_ = patch ? v2!.next : v1.next;
      adjustBoundVert(v1, co); if (v2) adjustBoundVert(v2, co); adjustBoundVert(v3_, co);
    } else adjustBoundVert(e.rightv!, co);
    e = e2;
  } while (e !== efirst);
  if (miterInner !== "sharp") adjustMiterInnerCoords(bp, bv, emiter);
  if (emiter) adjustMiterCoords(bp, bv, emiter);
  if (construct) {
    setBoundVertSeams(bp, bv);
    if (vm.count === 2) vm.meshKind = MeshKind.NONE;
    else if (efirst.seg === 1) vm.meshKind = MeshKind.POLY;
    else vm.meshKind = bp.cutoff ? MeshKind.CUTOFF : MeshKind.ADJ;
  }
}

// ───────────────────────────── 宽度统一（adjust_offsets）、自定义截面朝向 ─────────────────────────────
/** next_edgehalf_bev。 */
function nextEdgehalfBev(bp: BP, start: EdgeHalf, towardBv: boolean, bvRef: { bv: BevVert }): EdgeHalf | null {
  const M = bp.M;
  if (!towardBv) { const o = findOtherEndEdgeHalf(bp, start); if (o.bv) bvRef.bv = o.bv; return o.eh; }
  if (bvRef.bv.selcount === 1) return null;
  if (bvRef.bv.selcount === 2) { let ne = start; do { ne = ne.next; } while (!ne.isBev); return ne; }
  const [a, b] = M.ev(start.e);
  const dirStart = unit(a === bvRef.bv.v ? sub(M.co(a), M.co(b)) : sub(M.co(b), M.co(a)));
  let ne = start.next, second = 0, best = 0, nextEdge: EdgeHalf | null = null;
  while (ne !== start) {
    if (!ne.isBev) { ne = ne.next; continue; }
    const [na, nb] = M.ev(ne.e);
    const dirNew = unit(nb === bvRef.bv.v ? sub(M.co(na), M.co(nb)) : sub(M.co(nb), M.co(na)));
    const d = dot(dirNew, dirStart);
    if (d > best) { second = best; best = d; nextEdge = ne; } else if (d > second) second = d;
    ne = ne.next;
  }
  if (nextEdge !== null && nearF(best, second, BEVEL_SMALL_ANG_DOT)) return null;
  return nextEdge;
}
/** regularize_profile_orientation。 */
function regularizeProfileOrientation(bp: BP, e: number): void {
  const startBv = findBevVert(bp, bp.M.ev(e)[0]);
  if (!startBv) return;
  const startEh = findEdgeHalf(startBv, e);
  if (!startEh || !startEh.isBev || startEh.visitedRpo) return;
  const rightHighest = startEh.leftv!.nv.co[2] < startEh.rightv!.nv.co[2];
  startEh.leftv!.isProfileStart = rightHighest;
  startEh.visitedRpo = true;
  for (let i = 0; i < 2; i++) {
    const ref = { bv: startBv };
    let toward = i === 0;
    let eh = nextEdgehalfBev(bp, startEh, toward, ref);
    while (eh && !eh.visitedRpo) {
      eh.leftv!.isProfileStart = i === 0 ? toward !== rightHighest : !toward !== rightHighest;
      toward = !toward;
      eh.visitedRpo = true;
      eh = nextEdgehalfBev(bp, eh, toward, ref);
    }
  }
}
/** 最小二乘（代替 EIG_linear_least_squares_solver）：‖A x − b‖² 最小；正规方程 + 选主元消元。 */
function leastSquares(nrows: number, ncols: number, entries: readonly [number, number, number][], rhs: readonly number[]): number[] {
  const A = Array.from({ length: nrows }, () => new Array<number>(ncols).fill(0));
  for (const [r, c, v] of entries) A[r][c] += v;
  const N = Array.from({ length: ncols }, () => new Array<number>(ncols + 1).fill(0));
  for (let i = 0; i < ncols; i++) {
    for (let j = 0; j < ncols; j++) { let s = 0; for (let r = 0; r < nrows; r++) s += A[r][i] * A[r][j]; N[i][j] = s; }
    let s = 0; for (let r = 0; r < nrows; r++) s += A[r][i] * rhs[r]; N[i][ncols] = s;
  }
  for (let col = 0; col < ncols; col++) {
    let piv = col;
    for (let r = col + 1; r < ncols; r++) if (Math.abs(N[r][col]) > Math.abs(N[piv][col])) piv = r;
    [N[col], N[piv]] = [N[piv], N[col]];
    const p = N[col][col];
    if (Math.abs(p) < 1e-300) continue;
    for (let r = 0; r < ncols; r++) {
      if (r === col) continue;
      const f = N[r][col] / p;
      if (f === 0) continue;
      for (let c = col; c <= ncols; c++) N[r][c] -= f * N[col][c];
    }
  }
  return N.map((row, i) => (Math.abs(row[i]) < 1e-300 ? 0 : row[ncols] / row[i]));
}
/** adjust_the_cycle_or_chain。 */
function adjustTheCycleOrChain(vstart: BoundVert, iscycle: boolean): void {
  let np = 0, v: BoundVert | null = vstart;
  do { np++; v = v!.adjchain; } while (v && v !== vstart);
  const nrows = iscycle ? 3 * np : 3 * np - 3;
  const ent: [number, number, number][] = [], rhs = new Array<number>(nrows).fill(0);
  const weight = BEVEL_MATCH_SPEC_WEIGHT;
  v = vstart;
  let i = 0;
  do {
    if (iscycle || i < np - 1) {
      const eright = v!.efirst!, enextleft = v!.adjchain!.elast!;
      ent.push([i, i, 1.0]);
      if (iscycle) ent.push([i > 0 ? i - 1 : np - 1, i, -v!.sinratio]);
      else if (i > 0) ent.push([i - 1, i, -v!.sinratio]);
      let row = iscycle ? np + 2 * i : np - 1 + 2 * i;
      ent.push([row, i, weight]); rhs[row] += weight * eright.offsetR;
      row = row + 1;
      ent.push([row, i === np - 1 ? 0 : i + 1, weight * v!.adjchain!.sinratio]); rhs[row] += weight * enextleft.offsetL;
    } else ent.push([i - 1, i, -1.0]);
    i++;
    v = v!.adjchain;
  } while (v && v !== vstart);
  const x = leastSquares(nrows, np, ent, rhs);
  v = vstart; i = 0;
  do {
    const val = x[i];
    if (iscycle || i < np - 1) {
      v!.efirst!.offsetR = val;
      if (iscycle || v !== vstart) v!.elast!.offsetL = v!.sinratio * val;
    } else v!.elast!.offsetL = val;
    i++;
    v = v!.adjchain;
  } while (v && v !== vstart);
}
/** adjust_offsets。 */
function adjustOffsets(bp: BP, tagged: readonly number[]): void {
  for (const bmv of tagged) {
    const bv = findBevVert(bp, bmv);
    if (!bv) continue;
    let vanchor = bv.vmesh.boundstart!;
    do {
      if (vanchor.visited || !vanchor.eon) continue;
      let v = vanchor, vchainstart = vanchor, vchainend = vanchor;
      let iscycle = false, chainlen = 1;
      while (v.eon && !v.visited && !iscycle) {
        v.visited = true;
        if (!v.efirst) break;
        const o = findOtherEndEdgeHalf(bp, v.efirst);
        if (!o.eh) break;
        const vnext = o.eh.leftv!;
        v.adjchain = vnext; vchainend = vnext; chainlen++;
        if (vnext.visited) {
          if (vnext !== vchainstart) break;
          adjustTheCycleOrChain(vchainstart, true);
          iscycle = true;
        }
        v = vnext;
      }
      if (!iscycle) {
        v.adjchain = null;
        v = vchainstart;
        do {
          v.visited = true;
          if (!v.elast) break;
          const o = findOtherEndEdgeHalf(bp, v.elast);
          if (!o.eh) break;
          const vnext = o.eh.rightv!;
          vnext.adjchain = v; chainlen++; vchainstart = vnext; v = vnext;
        } while (!v.visited && v.eon);
        if (chainlen >= 3 && !vchainstart.eon && !vchainend.eon) adjustTheCycleOrChain(vchainstart, false);
      }
    } while ((vanchor = vanchor.next) !== bv.vmesh.boundstart);
  }
  for (const bmv of tagged) { const bv = findBevVert(bp, bmv); if (bv) buildBoundary(bp, bv, false); }
}

// ───────────────────────────── 角上的网格：位置（VMesh） ─────────────────────────────
/** pipe_test。 */
function pipeTest(bp: BP, bv: BevVert): BoundVert | null {
  const M = bp.M, vm = bv.vmesh;
  if (vm.count < 3 || vm.count > 4 || bv.selcount < 3 || bv.selcount > 4) return null;
  let epipe: EdgeHalf | null = null, v1 = vm.boundstart!, dir1: V3 = zero();
  do {
    const v2 = v1.next, v3_ = v2.next;
    if (v1.ebev && v2.ebev && v3_.ebev) {
      dir1 = unit(sub(M.co(bv.v), M.co(M.other(v1.ebev.e, bv.v))));
      const dir3 = unit(sub(M.co(M.other(v3_.ebev.e, bv.v)), M.co(bv.v)));
      if (angleNormalized(dir1, dir3) < BEVEL_EPSILON_ANG) { epipe = v1.ebev; break; }
    }
  } while ((v1 = v1.next) !== vm.boundstart);
  if (!epipe) return null;
  for (const e of bv.edges) if (e.fnext !== null && Math.abs(dot(dir1, M.fno(e.fnext))) > BEVEL_EPSILON_BIG) return null;
  return v1;
}
/** new_adj_vmesh。 */
const newAdjVmesh = (count: number, seg: number, bounds: BoundVert | null): VMesh => ({ mesh: allocMesh(count, seg), boundstart: bounds, count, seg, meshKind: MeshKind.ADJ });
/** mesh_vert_canon。 */
function meshVertCanon(vm: VMesh, i: number, j: number, k: number): NewVert {
  const n = vm.count, ns = vm.seg, ns2 = Math.floor(ns / 2), odd = ns % 2;
  if (!odd && j === ns2 && k === ns2) return meshVert(vm, 0, j, k);
  if (j <= ns2 - 1 + odd && k <= ns2) return meshVert(vm, i, j, k);
  if (k <= ns2) return meshVert(vm, (i + n - 1) % n, k, ns - j);
  return meshVert(vm, (i + 1) % n, ns - k, j);
}
/** is_canon。 */
function isCanon(vm: VMesh, i: number, j: number, k: number): boolean {
  const ns2 = Math.floor(vm.seg / 2);
  if (vm.seg % 2 === 1) return j <= ns2 && k <= ns2;
  return (j < ns2 && k <= ns2) || (j === ns2 && k === ns2 && i === 0);
}
/** vmesh_copy_equiv_verts。 */
function vmeshCopyEquivVerts(vm: VMesh): void {
  const n = vm.count, ns = vm.seg, ns2 = Math.floor(ns / 2);
  for (let i = 0; i < n; i++) for (let j = 0; j <= ns2; j++) for (let k = 0; k <= ns; k++) {
    if (isCanon(vm, i, j, k)) continue;
    const v1 = meshVert(vm, i, j, k), v0 = meshVertCanon(vm, i, j, k);
    v1.co = v3(v0.co); v1.v = v0.v;
  }
}
/** vmesh_center。 */
function vmeshCenter(vm: VMesh): V3 {
  const n = vm.count, ns2 = Math.floor(vm.seg / 2);
  if (vm.seg % 2) { let c = zero(); for (let i = 0; i < n; i++) c = add(c, meshVert(vm, i, ns2, ns2).co); return mul(c, 1 / n); }
  return v3(meshVert(vm, 0, ns2, ns2).co);
}
const avg4 = (a: NewVert, b: NewVert, c: NewVert, d: NewVert): V3 => mul(add(add(a.co, b.co), add(c.co, d.co)), 0.25);
/** sabin_gamma。 */
function sabinGamma(n: number): number {
  if (n < 3) return 0;
  if (n === 3) return 0.065247584;
  if (n === 4) return 0.25;
  if (n === 5) return 0.401983447;
  if (n === 6) return 0.523423277;
  const k = Math.cos(Math.PI / n), k2 = k * k, k4 = k2 * k2, k6 = k4 * k2;
  const y = Math.pow(Math.sqrt(3) * Math.sqrt(64 * k6 - 144 * k4 + 135 * k2 - 27) + 9 * k, 1 / 3);
  const x = 0.480749856769136 * y - (0.231120424783545 * (12 * k2 - 9)) / y;
  return (k * x + 2 * k2 - 1) / (x * x * (k * x + 1));
}
/** fill_vmesh_fracs。 */
function fillVmeshFracs(vm: VMesh, i: number): number[] {
  const ns = vm.seg, frac = new Array<number>(ns + 1).fill(0);
  let total = 0;
  for (let k = 0; k < ns; k++) { total += dist(meshVert(vm, i, 0, k).co, meshVert(vm, i, 0, k + 1).co); frac[k + 1] = total; }
  if (total > 0) for (let k = 1; k <= ns; k++) frac[k] /= total; else frac[ns] = 1;
  return frac;
}
/** fill_profile_fracs。 */
function fillProfileFracs(bp: BP, bndv: BoundVert, ns: number): number[] {
  const frac = new Array<number>(ns + 1).fill(0);
  let total = 0, co = v3(bndv.nv.co);
  for (let k = 0; k < ns; k++) { const nx = profilePoint(bp, bndv.profile, k + 1, ns); total += dist(co, nx); frac[k + 1] = total; co = nx; }
  if (total > 0) for (let k = 1; k <= ns; k++) frac[k] /= total; else frac[ns] = 1;
  return frac;
}
/** interp_range。 */
function interpRange(frac: readonly number[], n: number, f: number): { i: number; rest: number } {
  for (let i = 0; i < n; i++) {
    if (f <= frac[i + 1]) {
      const rest = f - frac[i];
      let r = rest === 0 ? 0 : rest / (frac[i + 1] - frac[i]);
      let ii = i;
      if (ii === n - 1 && r === 1) { ii = n; r = 0; }
      return { i: ii, rest: r };
    }
  }
  return { i: n, rest: 0 };
}
/** interp_vmesh。 */
function interpVmesh(bp: BP, vmIn: VMesh, nseg: number): VMesh {
  const nBndv = vmIn.count, nsIn = vmIn.seg, nseg2 = Math.floor(nseg / 2), odd = nseg % 2;
  const vmOut = newAdjVmesh(nBndv, nseg, vmIn.boundstart);
  let prevFrac = fillVmeshFracs(vmIn, nBndv - 1);
  let bndv = vmIn.boundstart!;
  let prevNewFrac = fillProfileFracs(bp, bndv.prev, nseg);
  for (let i = 0; i < nBndv; i++) {
    const frac = fillVmeshFracs(vmIn, i), newFrac = fillProfileFracs(bp, bndv, nseg);
    for (let j = 0; j <= nseg2 - 1 + odd; j++) for (let k = 0; k <= nseg2; k++) {
      const a = interpRange(frac, nsIn, newFrac[k]), kIn = a.i, restk = a.rest;
      const b = interpRange(prevFrac, nsIn, prevNewFrac[nseg - j]);
      let jIn = nsIn - b.i, restj = -b.rest;
      if (restj > -BEVEL_EPSILON) restj = 0; else { jIn = jIn - 1; restj = 1 + restj; }
      let co: V3;
      if (restj < BEVEL_EPSILON && restk < BEVEL_EPSILON) co = v3(meshVertCanon(vmIn, i, jIn, kIn).co);
      else {
        const j0inc = restj < BEVEL_EPSILON || jIn === nsIn ? 0 : 1, k0inc = restk < BEVEL_EPSILON || kIn === nsIn ? 0 : 1;
        co = bilinearQuad([
          meshVertCanon(vmIn, i, jIn, kIn).co, meshVertCanon(vmIn, i, jIn, kIn + k0inc).co,
          meshVertCanon(vmIn, i, jIn + j0inc, kIn + k0inc).co, meshVertCanon(vmIn, i, jIn + j0inc, kIn).co,
        ], restk, restj);
      }
      meshVert(vmOut, i, j, k).co = co;
    }
    bndv = bndv.next;
    prevFrac = frac; prevNewFrac = newFrac;
  }
  if (!odd) meshVert(vmOut, 0, nseg2, nseg2).co = vmeshCenter(vmIn);
  vmeshCopyEquivVerts(vmOut);
  return vmOut;
}
/** cubic_subdiv（一步 Catmull-Clark，边界照 Levin 1999）。 */
function cubicSubdiv(bp: BP, vmIn: VMesh): VMesh {
  const nB = vmIn.count, nsIn = vmIn.seg, nsIn2 = Math.floor(nsIn / 2), nsOut = 2 * nsIn;
  const vmOut = newAdjVmesh(nB, nsOut, vmIn.boundstart);
  const smooth = (co: V3, c1: RV3, c2: RV3): V3 => { if (bp.custom) return co; const acc = madd(add(c1, c2), co, -2); return madd(co, acc, -1 / 6); };
  for (let i = 0; i < nB; i++) {
    meshVert(vmOut, i, 0, 0).co = v3(meshVert(vmIn, i, 0, 0).co);
    for (let k = 1; k < nsIn; k++) {
      const co = smooth(v3(meshVert(vmIn, i, 0, k).co), meshVert(vmIn, i, 0, k - 1).co, meshVert(vmIn, i, 0, k + 1).co);
      meshVertCanon(vmOut, i, 0, 2 * k).co = co;
    }
  }
  let bndv = vmOut.boundstart!;
  for (let i = 0; i < nB; i++) {
    for (let k = 1; k < nsOut; k += 2) {
      const co = smooth(profilePoint(bp, bndv.profile, k, nsOut), meshVertCanon(vmOut, i, 0, k - 1).co, meshVertCanon(vmOut, i, 0, k + 1).co);
      meshVertCanon(vmOut, i, 0, k).co = co;
    }
    bndv = bndv.next;
  }
  vmeshCopyEquivVerts(vmOut);
  for (let i = 0; i < nB; i++) for (let k = 0; k < nsIn; k++) meshVert(vmIn, i, 0, k).co = v3(meshVert(vmOut, i, 0, 2 * k).co);
  vmeshCopyEquivVerts(vmIn);
  for (let i = 0; i < nB; i++) for (let j = 0; j < nsIn2; j++) for (let k = 0; k < nsIn2; k++)
    meshVert(vmOut, i, 2 * j + 1, 2 * k + 1).co = avg4(meshVert(vmIn, i, j, k), meshVert(vmIn, i, j, k + 1), meshVert(vmIn, i, j + 1, k), meshVert(vmIn, i, j + 1, k + 1));
  for (let i = 0; i < nB; i++) for (let j = 0; j < nsIn2; j++) for (let k = 1; k <= nsIn2; k++)
    meshVert(vmOut, i, 2 * j + 1, 2 * k).co = avg4(meshVert(vmIn, i, j, k), meshVert(vmIn, i, j + 1, k), meshVertCanon(vmOut, i, 2 * j + 1, 2 * k - 1), meshVertCanon(vmOut, i, 2 * j + 1, 2 * k + 1));
  for (let i = 0; i < nB; i++) for (let j = 1; j < nsIn2; j++) for (let k = 0; k < nsIn2; k++)
    meshVert(vmOut, i, 2 * j, 2 * k + 1).co = avg4(meshVert(vmIn, i, j, k), meshVert(vmIn, i, j, k + 1), meshVertCanon(vmOut, i, 2 * j - 1, 2 * k + 1), meshVertCanon(vmOut, i, 2 * j + 1, 2 * k + 1));
  let gamma = 0.25, beta = -gamma;
  for (let i = 0; i < nB; i++) for (let j = 1; j < nsIn2; j++) for (let k = 1; k <= nsIn2; k++) {
    const co1 = avg4(meshVertCanon(vmOut, i, 2 * j, 2 * k - 1), meshVertCanon(vmOut, i, 2 * j, 2 * k + 1), meshVertCanon(vmOut, i, 2 * j - 1, 2 * k), meshVertCanon(vmOut, i, 2 * j + 1, 2 * k));
    const co2 = avg4(meshVertCanon(vmOut, i, 2 * j - 1, 2 * k - 1), meshVertCanon(vmOut, i, 2 * j + 1, 2 * k - 1), meshVertCanon(vmOut, i, 2 * j - 1, 2 * k + 1), meshVertCanon(vmOut, i, 2 * j + 1, 2 * k + 1));
    meshVert(vmOut, i, 2 * j, 2 * k).co = madd(madd(co1, co2, beta), meshVert(vmIn, i, j, k).co, gamma);
  }
  vmeshCopyEquivVerts(vmOut);
  gamma = sabinGamma(nB); beta = -gamma;
  let co1 = zero(), co2 = zero();
  for (let i = 0; i < nB; i++) {
    co1 = add(co1, meshVert(vmOut, i, nsIn, nsIn - 1).co);
    co2 = add(co2, meshVert(vmOut, i, nsIn - 1, nsIn - 1).co);
    co2 = add(co2, meshVert(vmOut, i, nsIn - 1, nsIn + 1).co);
  }
  const center = madd(madd(mul(co1, 1 / nB), co2, beta / (2 * nB)), meshVert(vmIn, 0, nsIn2, nsIn2).co, gamma);
  for (let i = 0; i < nB; i++) meshVert(vmOut, i, nsIn, nsIn).co = v3(center);
  bndv = vmOut.boundstart!;
  for (let i = 0; i < nB; i++) {
    const inext = (i + 1) % nB;
    for (let k = 0; k <= nsOut; k++) {
      const co = profilePoint(bp, bndv.profile, k, nsOut);
      meshVert(vmOut, i, 0, k).co = v3(co);
      if (k >= nsIn && k < nsOut) meshVert(vmOut, inext, nsOut - k, 0).co = v3(co);
    }
    bndv = bndv.next;
  }
  return vmOut;
}
/** 只有三个边界点、和真的边界点无关的 VMesh（方块角那几个用）：边界点照单位轴。 */
function cornerVmesh(nseg: number): VMesh {
  const vm = newAdjVmesh(3, nseg, null);
  vm.count = 0;
  for (let i = 0; i < 3; i++) { const co = zero(); co[i] = 1; addNewBoundVert(vm, co); }
  return vm;
}
/** make_cube_corner_square。 */
function makeCubeCornerSquare(nseg: number): VMesh {
  const ns2 = Math.floor(nseg / 2), vm = cornerVmesh(nseg);
  for (let i = 0; i < 3; i++) for (let j = 0; j <= ns2; j++) for (let k = 0; k <= ns2; k++) {
    if (!isCanon(vm, i, j, k)) continue;
    const co = zero();
    co[i] = 1; co[(i + 1) % 3] = (k * 2) / nseg; co[(i + 2) % 3] = (j * 2) / nseg;
    meshVert(vm, i, j, k).co = co;
  }
  vmeshCopyEquivVerts(vm);
  return vm;
}
/** make_cube_corner_square_in。 */
function makeCubeCornerSquareIn(nseg: number): VMesh {
  const ns2 = Math.floor(nseg / 2), odd = nseg % 2, vm = cornerVmesh(nseg);
  const b = odd ? 2 / (2 * ns2 + Math.SQRT2) : 2 / nseg;
  for (let i = 0; i < 3; i++) for (let k = 0; k <= ns2; k++) {
    let co = zero(); co[i] = 1 - k * b;
    meshVert(vm, i, 0, k).co = co;
    co = zero(); co[(i + 1) % 3] = 1 - k * b;
    meshVert(vm, i, 0, nseg - k).co = co;
  }
  return vm;
}
/** make_cube_corner_adj_vmesh。 */
function makeCubeCornerAdjVmesh(bp: BP): VMesh {
  const nseg = bp.seg, r = bp.proSuperR;
  if (!bp.custom) {
    if (r === PRO_SQUARE_R) return makeCubeCornerSquare(nseg);
    if (r === PRO_SQUARE_IN_R) return makeCubeCornerSquareIn(nseg);
  }
  const vm0 = cornerVmesh(2);
  let bndv = vm0.boundstart!;
  for (let i = 0; i < 3; i++) {
    const coc = zero(); coc[i] = 1; coc[(i + 1) % 3] = 1;
    const pro = bndv.profile;
    pro.superR = r; pro.start = v3(bndv.nv.co); pro.end = v3(bndv.next.nv.co); pro.middle = coc;
    meshVert(vm0, i, 0, 0).co = v3(pro.start);
    pro.planeCo = v3(pro.start); pro.planeNo = cross(pro.start, pro.end); pro.projDir = v3(pro.planeNo);
    calcProfile(bp, bndv, false, false);
    meshVert(vm0, i, 0, 1).co = profilePoint(bp, pro, 1, 2);
    bndv = bndv.next;
  }
  let co: V3 = [Math.SQRT1_2 / Math.sqrt(1.5), Math.SQRT1_2 / Math.sqrt(1.5), Math.SQRT1_2 / Math.sqrt(1.5)];   // M_SQRT1_3
  if (nseg > 2) { if (r > 1.5) co = mul(co, 1.4); else if (r < 0.75) co = mul(co, 0.6); }
  meshVert(vm0, 0, 1, 1).co = co;
  vmeshCopyEquivVerts(vm0);
  let vm1 = vm0;
  while (vm1.seg < nseg) vm1 = cubicSubdiv(bp, vm1);
  if (vm1.seg !== nseg) vm1 = interpVmesh(bp, vm1, nseg);
  const ns2 = Math.floor(nseg / 2);
  for (let i = 0; i < 3; i++) for (let j = 0; j <= ns2; j++) for (let k = 0; k <= nseg; k++) {
    const nv = meshVert(vm1, i, j, k);
    nv.co = snapToSuperellipsoid(nv.co, r, false);
  }
  return vm1;
}
/** tri_corner_test：-1 = 不行；0 = 算是但别的条件不满足；1 = 正好三条倒边的方块角。 */
function triCornerTest(bp: BP, bv: BevVert): number {
  if (bp.affectVerts || bp.custom) return -1;
  if (bv.vmesh.count !== 3) return 0;
  const offset = bv.edges[0].offsetL;
  let totang = 0, inPlaneE = 0;
  for (const e of bv.edges) {
    const ang = bp.M.faceAngleSigned(e.e, 0), absang = Math.abs(ang);
    if (absang <= Math.PI / 4) inPlaneE++;
    else if (absang >= (3 * Math.PI) / 4) return -1;
    if (e.isBev && !nearF(e.offsetL, offset, BEVEL_EPSILON)) return -1;
    totang += ang;
  }
  if (inPlaneE !== bv.edgecount - 3) return -1;
  const angdiff = Math.abs(Math.abs(totang) - (3 * Math.PI) / 2);
  if ((bp.proSuperR === PRO_SQUARE_R && angdiff > Math.PI / 16) || angdiff > Math.PI / 4) return -1;
  if (bv.edgecount !== 3 || bv.selcount !== 3) return 0;
  return 1;
}
/** tri_corner_adj_vmesh。 */
function triCornerAdjVmesh(bp: BP, bv: BevVert): VMesh {
  let bndv = bv.vmesh.boundstart!;
  const co0 = v3(bndv.nv.co); bndv = bndv.next;
  const co1 = v3(bndv.nv.co); bndv = bndv.next;
  const co2 = v3(bndv.nv.co);
  const mat = makeUnitCubeMap(co0, co1, co2, bp.M.co(bv.v));
  const ns = bp.seg, ns2 = Math.floor(ns / 2), vm = makeCubeCornerAdjVmesh(bp);
  for (let i = 0; i < 3; i++) for (let j = 0; j <= ns2; j++) for (let k = 0; k <= ns; k++) { const nv = meshVert(vm, i, j, k); nv.co = mulM4V3(mat, nv.co); }
  return vm;
}
/** adj_vmesh。 */
function adjVmesh(bp: BP, bv: BevVert): VMesh {
  const nBndv = bv.vmesh.count;
  if (nBndv === 3 && triCornerTest(bp, bv) !== -1 && bp.proSuperR !== PRO_SQUARE_IN_R) return triCornerAdjVmesh(bp, bv);
  const nseg = bv.vmesh.seg, vm0 = newAdjVmesh(nBndv, 2, bv.vmesh.boundstart);
  let bndv = vm0.boundstart!, center = zero();
  for (let i = 0; i < nBndv; i++) {
    meshVert(vm0, i, 0, 0).co = v3(bndv.nv.co);
    meshVert(vm0, i, 0, 1).co = profilePoint(bp, bndv.profile, 1, 2);
    center = add(center, bndv.nv.co);
    bndv = bndv.next;
  }
  center = mul(center, 1 / nBndv);
  const original = bp.M.co(bv.v), negativeFullest = add(sub(center, original), center);
  let fullness = bp.spacing.fullness;
  const centerDir = sub(original, center);
  if (lenSq(centerDir) > BEVEL_EPSILON_SQ) {
    if (bp.custom) { fullness *= 2; meshVert(vm0, 0, 1, 1).co = madd(negativeFullest, centerDir, fullness); }
    else meshVert(vm0, 0, 1, 1).co = madd(center, centerDir, fullness);
  } else meshVert(vm0, 0, 1, 1).co = v3(center);
  vmeshCopyEquivVerts(vm0);
  let vm1 = vm0;
  do { vm1 = cubicSubdiv(bp, vm1); } while (vm1.seg < nseg);
  if (vm1.seg !== nseg) vm1 = interpVmesh(bp, vm1, nseg);
  return vm1;
}
/** snap_to_pipe_profile。 */
function snapToPipeProfile(bp: BP, vpipe: BoundVert, midline: boolean, co: RV3): V3 {
  const pro = vpipe.profile, e = vpipe.ebev!;
  if (nearV3(pro.start, pro.end, BEVEL_EPSILON_D)) return v3(pro.start);
  const [a, b] = bp.M.ev(e.e);
  const plane = planeFromPointNormal(co, sub(bp.M.co(a), bp.M.co(b)));
  const sP = closestToPlane(plane, pro.start), eP = closestToPlane(plane, pro.end), mP = closestToPlane(plane, pro.middle);
  const m = makeUnitSquareMap(sP, mP, eP), minv = m ? invertM4(m) : null;
  if (m && minv) return mulM4V3(m, snapToSuperellipsoid(mulM4V3(minv, co), pro.superR, midline));
  return closestToSegment(co, sP, eP);
}
/** pipe_adj_vmesh。 */
function pipeAdjVmesh(bp: BP, bv: BevVert, vpipe: BoundVert): VMesh {
  const vm = adjVmesh(bp, bv);
  const nBndv = bv.vmesh.count, ns = bv.vmesh.seg, halfNs = Math.floor(ns / 2);
  const ipipe1 = vpipe.index, ipipe2 = vpipe.next.next.index;
  for (let i = 0; i < nBndv; i++) for (let j = 1; j <= halfNs; j++) for (let k = 0; k <= halfNs; k++) {
    if (!isCanon(vm, i, j, k)) continue;
    if (bp.custom) {
      let p1: V3, p2: V3, f: number;
      if (i === ipipe1 || i === ipipe2) {
        if (nBndv === 3 && i === ipipe1) {
          const ring = Math.max(j, k);
          p2 = meshVert(vm, i, 0, ring).co; p1 = meshVert(vm, i, ring, 0).co;
          f = (k < j ? Math.min(j, k) : 2 * ring - j) / (2 * ring);
        } else {
          p1 = meshVert(vm, i, 0, k).co; p2 = meshVert(vm, i === ipipe1 ? ipipe2 : ipipe1, 0, ns - k).co; f = j / ns;
        }
      } else { p1 = meshVert(vm, i, j, 0).co; p2 = meshVert(vm, i, j, ns).co; f = k / ns; }
      meshVert(vm, i, j, k).co = lerp(p1, p2, f);
    } else {
      const even = ns % 2 === 0;
      const midline = even && k === halfNs && ((i === 0 && j === halfNs) || i === ipipe1 || i === ipipe2);
      const nv = meshVert(vm, i, j, k);
      nv.co = snapToPipeProfile(bp, vpipe, midline, nv.co);
    }
  }
  return vm;
}
/** closer_v3_v3v3v3。 */
const closerOf = (a: RV3, b: RV3, v: RV3): V3 => v3(distSq(a, v) <= distSq(b, v) ? a : b);
/** square_out_adj_vmesh（profile = 1、三条以上倒边）。 */
function squareOutAdjVmesh(bp: BP, bv: BevVert): VMesh {
  const M = bp.M, nBndv = bv.vmesh.count, ns = bv.vmesh.seg, ns2 = Math.floor(ns / 2), odd = ns % 2;
  let ns2inv = 1 / ns2;
  const vm = newAdjVmesh(nBndv, ns, bv.vmesh.boundstart);
  const centerline: V3[][] = Array.from({ length: nBndv }, () => Array.from({ length: ns2 + 1 }, () => zero()));
  const cset = new Array<boolean>(nBndv).fill(false);
  const bvco = M.co(bv.v);
  const edgeLine = (e: EdgeHalf): [V3, V3] => { const [a, b] = M.ev(e.e); return [M.co(a), M.co(b)]; };
  let bndv = vm.boundstart!;
  for (let i = 0; i < nBndv; i++) {
    const bndco = v3(bndv.nv.co);
    let e1 = bndv.efirst, e2 = bndv.elast;
    let angKind: AngleKind = AngleKind.STRAIGHT;
    if (e1 && e2) angKind = edgesAngleKind(bp, e1, e2, bv.v);
    if (bndv.isPatchStart) {
      centerline[i][0] = mid(bndv.nv.co, bndv.next.nv.co); cset[i] = true; bndv = bndv.next; i++;
      centerline[i][0] = mid(bndv.nv.co, bndv.next.nv.co); cset[i] = true; bndv = bndv.next; i++;
    } else if (bndv.isArcStart) {
      e1 = bndv.efirst; e2 = bndv.next.efirst;
      centerline[i][0] = v3(bndv.profile.middle); bndv = bndv.next; cset[i] = true; i++;
    } else if (angKind === AngleKind.SMALLER) {
      const [a1, b1] = edgeLine(e1!), [a2, b2] = edgeLine(e2!);
      const dir1 = sub(a1, b1), dir2 = sub(a2, b2);
      const co1 = add(bndco, dir1), co2 = add(bndco, dir2);
      let r = isectLineLine(a1, b1, bndco, co2);
      const v1set = r.kind !== 0, v1co = r.i1;
      r = isectLineLine(a2, b2, bndco, co1);
      const v2set = r.kind !== 0, v2co = r.i1;
      const iprev = i === 0 ? nBndv - 1 : i - 1;
      if (v2set) { if (cset[i]) centerline[i][0] = closerOf(centerline[i][0], v2co, bvco); else { centerline[i][0] = v3(v2co); cset[i] = true; } }
      if (v1set) { if (cset[iprev]) centerline[iprev][0] = closerOf(centerline[iprev][0], v1co, bvco); else { centerline[iprev][0] = v3(v1co); cset[iprev] = true; } }
    }
    bndv = bndv.next;
  }
  bndv = vm.boundstart!;
  for (let i = 0; i < nBndv; i++) {
    if (!cset[i]) {
      const e1 = bndv.next.efirst, co1 = v3(bndv.nv.co), co2 = v3(bndv.next.nv.co);
      if (e1) {
        const [a, b] = edgeLine(e1);
        if (bndv.prev.isArcStart && bndv.next.isArcStart) {
          const r = isectLineLine(a, b, co1, co2);
          if (r.kind !== 0) { centerline[i][0] = r.i1; cset[i] = true; }
        } else {
          centerline[i][0] = closestToSegment(bndv.prev.isArcStart ? co1 : co2, a, b);
          cset[i] = true;
        }
      }
      if (!cset[i]) { centerline[i][0] = mid(co1, co2); cset[i] = true; }
    }
    bndv = bndv.next;
  }
  let co1: V3 = zero();
  const co2 = v3(bvco);
  bndv = vm.boundstart!;
  for (let i = 0; i < nBndv; i++) {
    if (odd) {
      const ang = 0.5 * angle3(bndv.nv.co, co1, bndv.next.nv.co);   // 照抄 Blender：co1 是上一轮的值（第一轮是零向量）
      let finalfrac: number;
      if (ang > BEVEL_SMALL_ANG) finalfrac = Math.min(0.5 / Math.sin(ang), 0.8); else finalfrac = 0.8;
      ns2inv = 1 / (ns2 + finalfrac);
    }
    co1 = v3(centerline[i][0]);
    for (let j = 1; j <= ns2; j++) centerline[i][j] = lerp(co1, co2, j * ns2inv);
    bndv = bndv.next;
  }
  bndv = vm.boundstart!;
  for (let i = 0; i < nBndv; i++) {
    const c1 = v3(bndv.nv.co);
    let c2 = centerline[i === 0 ? nBndv - 1 : i - 1][0];
    for (let j = 0; j < ns2 + odd; j++) meshVert(vm, i, j, 0).co = lerp(c1, c2, j * ns2inv);
    c2 = centerline[i][0];
    for (let k = 1; k <= ns2; k++) meshVert(vm, i, 0, k).co = lerp(c1, c2, k * ns2inv);
    bndv = bndv.next;
  }
  if (!odd) meshVert(vm, 0, ns2, ns2).co = v3(bvco);
  vmeshCopyEquivVerts(vm);
  for (let i = 0; i < nBndv; i++) {
    const im1 = i === 0 ? nBndv - 1 : i - 1;
    for (let j = 1; j < ns2 + odd; j++) for (let k = 1; k <= ns2; k++) {
      const r = isectLineLine(meshVert(vm, i, 0, k).co, centerline[im1][k], meshVert(vm, i, j, 0).co, centerline[i][j]);
      meshVert(vm, i, j, k).co = r.kind === 0 ? lerp(meshVert(vm, i, 0, k).co, centerline[im1][k], j * ns2inv) : r.kind === 1 ? r.i1 : mid(r.i1, r.i2);
    }
  }
  vmeshCopyEquivVerts(vm);
  return vm;
}

// ───────────────────────────── 角上的网格：建点建面 ─────────────────────────────
/** get_incident_edges。 */
function getIncidentEdges(bp: BP, f: number | null, v: number): [number | null, number | null] {
  if (f === null) return [null, null];
  let e1: number | null = null, e2: number | null = null;
  for (const c of bp.A.ringCorners(f)) {
    const e = bp.M.le(c), [a, b] = bp.M.ev(e);
    if (a === v || b === v) { if (e1 === null) e1 = e; else if (e2 === null) e2 = e; }
  }
  return [e1, e2];
}
/** find_face_internal_boundverts。 */
function findFaceInternalBoundverts(bp: BP, bv: BevVert, f: number | null): BoundVert[] {
  const out: BoundVert[] = [];
  if (f === null) return out;
  let v = bv.vmesh.boundstart!;
  do { if (bp.M.facePointInside(f, v.nv.co)) { out.push(v); if (out.length === 3) break; } } while ((v = v.next) !== bv.vmesh.boundstart);
  return out;
}
/** projected_boundary_area / is_bad_uv_poly：只在有贴图坐标时用到；我们的网格没有，留着对照、不调。 */
function projectedBoundaryArea(bp: BP, bv: BevVert, f: number): number {
  const vm = bv.vmesh, proj = axisDominantProject(bp.M.fno(f)), [e1, e2] = getIncidentEdges(bp, f, bv.v);
  const unsnapped = findFaceInternalBoundverts(bp, bv, f), pts: [number, number][] = [];
  let v = vm.boundstart!;
  do {
    const co = v.nv.co;
    if (unsnapped.includes(v) || e1 === null || e2 === null) pts.push(proj(co));
    else {
      const [a1, b1] = bp.M.ev(e1), [a2, b2] = bp.M.ev(e2);
      const s1 = closestToSegment(co, bp.M.co(a1), bp.M.co(b1)), s2 = closestToSegment(co, bp.M.co(a2), bp.M.co(b2));
      pts.push(proj(distSq(s1, co) <= distSq(s2, co) ? s1 : s2));
    }
  } while ((v = v.next) !== vm.boundstart);
  return areaPoly2(pts);
}
void projectedBoundaryArea;
/** frep_for_center_poly。 */
function frepForCenterPoly(bp: BP, bv: BevVert): number | null {
  const considerAll = bv.selcount === 1, choices: number[] = [];
  let anyBmf: number | null = null;
  for (const e of bv.edges) {
    if (!e.isBev && !considerAll) continue;
    const bmf = chooseRepFace(bp, [e.fprev, e.fnext]);
    if (bmf !== null) {
      if (anyBmf === null) anyBmf = bmf;
      if (!choices.includes(bmf)) choices.push(bmf);   // has_math_layers 永远 false：不剔掉会让贴图坐标变成零面积的候选
    }
  }
  if (!choices.length) return anyBmf;
  return chooseRepFace(bp, choices);
}
/** build_center_ngon。 */
function buildCenterNgon(bp: BP, bv: BevVert): void {
  const vm = bv.vmesh, ns2 = Math.floor(vm.seg / 2);
  const frep = bv.anySeam ? frepForCenterPoly(bp, bv) : null;
  const vv: (number | null)[] = [], vf: (number | null)[] = [];
  let v = vm.boundstart!;
  do { vv.push(meshVert(vm, v.index, ns2, ns2).v); vf.push(frep !== null ? frep : boundvertRepFace(v).frep); } while ((v = v.next) !== vm.boundstart);
  recordFaceKind(bp, bevCreateNgon(bp, vv, frep ?? vf[0] ?? null), FKind.VERT);
}
/** build_square_in_vmesh。 */
function buildSquareInVmesh(bp: BP, bv: BevVert, vm1: VMesh): void {
  const vm = bv.vmesh, n = vm.count, ns = vm.seg, ns2 = Math.floor(ns / 2), odd = ns % 2;
  for (let i = 0; i < n; i++) for (let k = 1; k < ns; k++) {
    meshVert(vm, i, 0, k).co = v3(meshVert(vm1, i, 0, k).co);
    if (i > 0 && k <= ns2) meshVert(vm, i, 0, k).v = meshVert(vm, i - 1, 0, ns - k).v;
    else if (i === n - 1 && k > ns2) meshVert(vm, i, 0, k).v = meshVert(vm, 0, 0, ns - k).v;
    else createMeshBmvert(bp, vm, i, 0, k);
  }
  if (odd) {
    for (let i = 0; i < n; i++) meshVert(vm, i, ns2, ns2).v = meshVert(vm, i, 0, ns2).v;
    buildCenterNgon(bp, bv);
  }
}
/** bevel_build_rings（M_ADJ）。 */
function bevelBuildRings(bp: BP, bv: BevVert, vpipe: BoundVert | null): void {
  const nBndv = bv.vmesh.count, ns = bv.vmesh.seg, ns2 = Math.floor(ns / 2), odd = ns % 2;
  let vm1: VMesh;
  if (bp.proSuperR === PRO_SQUARE_R && bv.selcount >= 3 && !odd && !bp.custom) vm1 = squareOutAdjVmesh(bp, bv);
  else if (vpipe) vm1 = pipeAdjVmesh(bp, bv, vpipe);
  else if (triCornerTest(bp, bv) === 1) {
    vm1 = triCornerAdjVmesh(bp, bv);
    if (bp.proSuperR === PRO_SQUARE_IN_R && !bp.custom) { buildSquareInVmesh(bp, bv, vm1); return; }
  } else vm1 = adjVmesh(bp, bv);
  const vm = bv.vmesh;
  for (let i = 0; i < nBndv; i++) for (let j = 0; j <= ns2; j++) for (let k = 0; k <= ns; k++) {
    if (j === 0 && (k === 0 || k === ns)) continue;
    if (!isCanon(vm, i, j, k)) continue;
    meshVert(vm, i, j, k).co = v3(meshVert(vm1, i, j, k).co);
    createMeshBmvert(bp, vm, i, j, k);
  }
  vmeshCopyEquivVerts(vm);
  const repFaces: (number | null)[] = new Array(nBndv).fill(null);
  let bndv = vm.boundstart!;
  do { repFaces[bndv.index] = boundvertRepFace(bndv).frep; } while ((bndv = bndv.next) !== vm.boundstart);
  const centerVerts: (number | null)[] = new Array(nBndv).fill(null), centerFaceInterps: (number | null)[] = new Array(nBndv).fill(null);
  let frepBeatsNext: boolean[] = [], centerFrep: number | null = null;
  const edgeMode = !bp.affectVerts;
  if (odd && edgeMode) {
    centerFrep = frepForCenterPoly(bp, bv);
    frepBeatsNext = repFaces.map((f, i) => chooseRepFace(bp, [f, repFaces[(i + 1) % nBndv]]) === f);
  }
  bndv = vm.boundstart!;
  do {
    const i = bndv.index, inext = bndv.next.index, f = repFaces[i], f2 = repFaces[inext];
    const fc = odd && edgeMode ? (frepBeatsNext[i] ? f : f2) : null;
    const e = edgeMode ? bndv.ebev : bndv.efirst;
    for (let j = 0; j < ns2; j++) for (let k = 0; k < ns2 + odd; k++) {
      const bmvs = [meshVert(vm, i, j, k).v, meshVert(vm, i, j, k + 1).v, meshVert(vm, i, j + 1, k + 1).v, meshVert(vm, i, j + 1, k).v];
      // fr[0]（面上的值照谁）：Blender 的每个角各一张插值面，接口只能说一张 = 第一个角那张
      let fr0: number | null;
      if (!edgeMode) fr0 = f2;
      else {
        fr0 = f;
        if (odd && k === ns2) {
          fr0 = !e || e.isSeam ? fc : f;
          if (j === ns2 - 1) { centerVerts[i] = bmvs[3]; centerFaceInterps[i] = bv.anySeam ? centerFrep : f; }
        }
      }
      recordFaceKind(bp, bevCreateNgon(bp, bmvs, fr0), FKind.VERT);
    }
  } while ((bndv = bndv.next) !== vm.boundstart);
  if (odd) {
    if (edgeMode) {
      const frep = bv.anySeam ? frepForCenterPoly(bp, bv) : null;
      recordFaceKind(bp, bevCreateNgon(bp, centerVerts, frep ?? centerFaceInterps[0]), FKind.VERT);
    } else buildCenterNgon(bp, bv);
  }
}
/** bevel_build_cutoff（M_CUTOFF）。 */
function bevelBuildCutoff(bp: BP, bv: BevVert): void {
  const vm = bv.vmesh, nBndv = vm.count;
  let bndv = vm.boundstart!;
  do {
    const i = bndv.index;
    let down = cross(bndv.profile.planeNo, bndv.prev.profile.planeNo);
    if (dot(down, bp.M.vno(bv.v)) > 0) down = neg(down);
    const length = (bndv.profile.height / Math.SQRT2 + bndv.prev.profile.height / Math.SQRT2) / 2;
    const nv = madd(bndv.nv.co, down, length);
    meshVert(vm, i, 1, 0).co = v3(nv);
    meshVert(vm, bndv.prev.index, 1, 1).co = v3(nv);
  } while ((bndv = bndv.next) !== vm.boundstart);
  let buildCenter = true;
  if (nBndv === 3) {
    const c = (i: number) => meshVert(vm, i, 1, 0).co;
    buildCenter &&= distSq(c(0), c(1)) > BEVEL_EPSILON;
    buildCenter &&= distSq(c(0), c(2)) > BEVEL_EPSILON;
    buildCenter &&= distSq(c(1), c(2)) > BEVEL_EPSILON;
  }
  if (buildCenter) {
    do {
      const i = bndv.index;
      createMeshBmvert(bp, vm, i, 1, 0);
      meshVert(vm, bndv.prev.index, 1, 1).v = meshVert(vm, i, 1, 0).v;
    } while ((bndv = bndv.next) !== vm.boundstart);
  } else {
    createMeshBmvert(bp, vm, 0, 1, 0);
    for (let i = 1; i < nBndv; i++) meshVert(vm, i, 1, 0).v = meshVert(vm, 0, 1, 0).v;
  }
  bndv = vm.boundstart!;
  do {
    const i = bndv.index, fv: (number | null)[] = [meshVert(vm, i, 1, 0).v];
    for (let k = 0; k < bp.seg + 1; k++) fv.push(meshVert(vm, i, 0, k).v);
    if (buildCenter) fv.push(meshVert(vm, i, 1, 1).v);
    bevCreateNgon(bp, fv, null);   // Blender 这里不给代表面、也不记面的种类（照抄）
  } while ((bndv = bndv.next) !== vm.boundstart);
  if (buildCenter) {
    const fv: (number | null)[] = [];
    for (let i = 0; i < nBndv; i++) fv.push(meshVert(vm, i, 1, 0).v);
    bevCreateNgon(bp, fv, null);
  }
}
/** bevel_build_poly（M_POLY）：交回这一圈点和代表面（三角扇要接着用）。 */
function bevelBuildPolyRing(bp: BP, bv: BevVert): { ring: (number | null)[]; rep: number | null } {
  const vm = bv.vmesh;
  const repface = bv.anySeam ? frepForCenterPoly(bp, bv) : null;
  const ring: (number | null)[] = [], faces: (number | null)[] = [];
  let bndv = vm.boundstart!;
  do {
    ring.push(bndv.nv.v);
    faces.push(repface !== null ? repface : boundvertRepFace(bndv).frep);
    if (bndv.ebev && bndv.ebev.seg > 1) for (let k = 1; k < bndv.ebev.seg; k++) { ring.push(meshVert(vm, bndv.index, 0, k).v); faces.push(repface !== null ? repface : boundvertRepFace(bndv).frep); }
  } while ((bndv = bndv.next) !== vm.boundstart);
  return { ring, rep: repface ?? faces[0] ?? null };
}
function bevelBuildPoly(bp: BP, bv: BevVert): void {
  const { ring, rep } = bevelBuildPolyRing(bp, bv);
  if (ring.length > 2) recordFaceKind(bp, bevCreateNgon(bp, ring, rep), FKind.VERT);
}
/** bevel_build_trifan（M_TRI_FAN）：Blender 先建整张再从「第一个角的上一个点」一刀一刀切成扇；这里直接建扇里的三角形（形状、面上的值一样）。 */
function bevelBuildTrifan(bp: BP, bv: BevVert): void {
  const { ring, rep } = bevelBuildPolyRing(bp, bv);
  if (ring.length <= 2) return;
  const n = ring.length, fan = ring[n - 1];
  if (n === 3) { recordFaceKind(bp, bevCreateNgon(bp, ring, rep), FKind.VERT); return; }
  for (let i = 0; i < n - 2; i++) recordFaceKind(bp, bevCreateNgon(bp, [fan, ring[i], ring[i + 1]], rep), FKind.VERT);
}
/** bevel_vert_two_edges。 */
function bevelVertTwoEdges(bp: BP, bv: BevVert): void {
  const vm = bv.vmesh, ns = vm.seg;
  let v1 = meshVert(vm, 0, 0, 0).v!, v2 = meshVert(vm, 1, 0, 0).v!;
  if (ns > 1) {
    const pro = vm.boundstart!.profile;
    pro.superR = bp.proSuperR; pro.start = v3(bp.M.co(v1)); pro.end = v3(bp.M.co(v2)); pro.middle = v3(bp.M.co(bv.v));
    pro.planeCo = zero(); pro.planeNo = zero(); pro.projDir = zero();
    calcProfile(bp, vm.boundstart!, false, false);   // Blender 这里直接拿截面点：profCo 在 calculate_vm_profiles 里已经按别的参数算过一遍，这里照新参数重算
    for (let k = 1; k < ns; k++) { meshVert(vm, 0, 0, k).co = profilePoint(bp, pro, k, ns); createMeshBmvert(bp, vm, 0, 0, k); }
    meshVert(vm, 0, 0, ns).co = v3(bp.M.co(v2));
    for (let k = 1; k < ns; k++) copyMeshVert(vm, 1, 0, ns - k, 0, 0, k);
  }
  if (!bp.A.facesOfPoint(bv.v).length) {
    const pairs: [number, number][] = [];
    for (let k = 0; k < ns; k++) { v1 = meshVert(vm, 0, 0, k).v!; v2 = meshVert(vm, 0, 0, k + 1).v!; pairs.push([v1, v2]); }
    bp.A.addEdges(pairs);
  }
}
/** build_vmesh。 */
function buildVmesh(bp: BP, bv: BevVert): void {
  const vm = bv.vmesh, n = vm.count, ns = vm.seg;
  vm.mesh = allocMesh(n, ns);
  const weld = bv.selcount === 2 && vm.count === 2;
  let weld1: BoundVert | null = null, weld2: BoundVert | null = null;
  let bndv = vm.boundstart!;
  do {
    const i = bndv.index;
    meshVert(vm, i, 0, 0).co = v3(bndv.nv.co);
    createMeshBmvert(bp, vm, i, 0, 0);
    bndv.nv.v = meshVert(vm, i, 0, 0).v;
    if (weld && bndv.ebev) {
      if (!weld1) weld1 = bndv;
      else { weld2 = bndv; setProfileParams(bp, bv, weld1); setProfileParams(bp, bv, weld2); moveWeldProfilePlanes(bp, bv, weld1, weld2); }
    }
  } while ((bndv = bndv.next) !== vm.boundstart);
  calculateVmProfiles(bp, bv, vm);
  bndv = vm.boundstart!;
  do {
    const i = bndv.index;
    copyMeshVert(vm, i, 0, ns, bndv.next.index, 0, 0);
    if (vm.meshKind !== MeshKind.ADJ) for (let k = 1; k < ns; k++) {
      if (bndv.ebev) {
        meshVert(vm, i, 0, k).co = profilePoint(bp, bndv.profile, k, ns);
        if (!weld) createMeshBmvert(bp, vm, i, 0, k);
      } else if (n === 2 && !bndv.ebev) copyMeshVert(vm, i, 0, k, 1 - i, 0, ns - k);
    }
  } while ((bndv = bndv.next) !== vm.boundstart);
  if (weld && weld1 && weld2) {
    vm.meshKind = MeshKind.NONE;
    for (let k = 1; k < ns; k++) {
      const w1 = meshVert(vm, weld1.index, 0, k).co, w2 = meshVert(vm, weld2.index, 0, ns - k).co;
      let co: V3;
      if (bp.custom) co = mid(w1, w2);
      else if (weld1.profile.superR === PRO_LINE_R && weld2.profile.superR !== PRO_LINE_R) co = v3(w2);
      else if (weld2.profile.superR === PRO_LINE_R && weld1.profile.superR !== PRO_LINE_R) co = v3(w1);
      else co = mid(w1, w2);
      meshVert(vm, weld1.index, 0, k).co = co;
      createMeshBmvert(bp, vm, weld1.index, 0, k);
    }
    for (let k = 1; k < ns; k++) copyMeshVert(vm, weld2.index, 0, ns - k, weld1.index, 0, k);
  }
  let vpipe: BoundVert | null = null;
  if ((vm.count === 3 || vm.count === 4) && bp.seg > 1) { vpipe = pipeTest(bp, bv); if (vpipe) vm.meshKind = MeshKind.ADJ; }
  switch (vm.meshKind) {
    case MeshKind.NONE: if (n === 2 && bp.affectVerts) bevelVertTwoEdges(bp, bv); break;
    case MeshKind.POLY: bevelBuildPoly(bp, bv); break;
    case MeshKind.ADJ: bevelBuildRings(bp, bv, vpipe); break;
    case MeshKind.TRI_FAN: bevelBuildTrifan(bp, bv); break;
    case MeshKind.CUTOFF: bevelBuildCutoff(bp, bv); break;
  }
}

// ───────────────────────────── 每个点：排边、定宽度（bevel_vert_construct） ─────────────────────────────
/** edge_face_angle。 */
function edgeFaceAngle(bp: BP, e: EdgeHalf): number {
  if (e.fprev !== null && e.fnext !== null) return Math.PI - angleNormalized(bp.M.fno(e.fprev), bp.M.fno(e.fnext));
  return 0;
}
/** bevel_edge_order_extend（可能指数级，只在点上有「桥」面时）。 */
function bevelEdgeOrderExtend(bp: BP, bv: BevVert, i: number, tag: Set<number>): number {
  const M = bp.M, sucs: number[] = [], bme = bv.edges[i].e;
  for (const l of M.loopsOfEdge(bme)) { const bme2 = M.lv(l) === bv.v ? M.le(M.lp(l)) : M.le(M.ln(l)); if (!tag.has(bme2)) sucs.push(bme2); }
  let bestj = i, savePath: number[] = [];
  const j = i;
  for (const nextbme of sucs) {
    if (tag.has(nextbme)) continue;
    if (j + 1 >= bv.edgecount) break;
    bv.edges[j + 1].e = nextbme; tag.add(nextbme);
    const tryj = bevelEdgeOrderExtend(bp, bv, j + 1, tag);
    if (tryj > bestj || (tryj === bestj && edgesFaceConnectedAtVert(M, bv.edges[tryj].e, bv.edges[0].e))) {
      bestj = tryj; savePath = [];
      for (let k = j + 1; k <= bestj; k++) savePath.push(bv.edges[k].e);
    }
    for (let k = j + 1; k <= tryj; k++) { tag.delete(bv.edges[k].e); bv.edges[k].e = -1; }
  }
  if (bestj > j) for (let k = j + 1; k <= bestj; k++) { bv.edges[k].e = savePath[k - (j + 1)]; tag.add(bv.edges[k].e); }
  return bestj;
}
/** fast_bevel_edge_order（老的那一版，Blender 默认用它）。 */
function fastBevelEdgeOrder(bp: BP, bv: BevVert, tag: Set<number>): boolean {
  const M = bp.M, ntot = bv.edgecount;
  let bme = bv.edges[0].e;
  if (!M.faceCount(bme)) return false;
  for (let i = 1; i < ntot; i++) {
    let numShared = 0, firstSuc: number | null = null;
    for (const bme2 of bp.A.edgesOfPoint(bv.v)) {
      if (tag.has(bme2)) continue;
      for (const f of M.facesOfEdge(bme2)) if (M.faceEdgeLoop(f, bme) !== null) { numShared++; if (firstSuc === null) firstSuc = bme2; }
      if (numShared >= 3) break;
    }
    if (numShared === 1 || (i === 1 && numShared === 2)) { bv.edges[i].e = bme = firstSuc!; tag.add(bme); }
    else { for (let k = 1; k < i; k++) { tag.delete(bv.edges[k].e); bv.edges[k].e = -1; } return false; }
  }
  return true;
}
/** find_bevel_edge_order。 */
function findBevelEdgeOrder(bp: BP, bv: BevVert, firstBme: number, tag: Set<number>): void {
  const M = bp.M, ntot = bv.edgecount;
  for (let i = 0; ;) {
    bv.edges[i].e = firstBme; tag.add(firstBme);
    if (i === 0 && fastBevelEdgeOrder(bp, bv, tag)) break;
    i = bevelEdgeOrderExtend(bp, bv, i, tag);
    i++;
    if (i >= bv.edgecount) break;
    let next: number | null = null;
    for (const bme of bp.A.edgesOfPoint(bv.v)) {
      if (tag.has(bme)) continue;
      if (next === null) next = bme;
      if (M.faceCount(bme) === 1) { next = bme; break; }
    }
    if (next === null) break;   // 照理不会：还有没排的边
    firstBme = next;
  }
  for (let i = 0; i < ntot; i++) {
    const e = bv.edges[i], e2 = i === bv.edgecount - 1 ? bv.edges[0] : bv.edges[i + 1];
    if (e.fnext !== null || e2.fprev !== null) continue;
    let bestf: number | null = null;
    for (const l of M.loopsOfEdge(e.e)) {
      const f = M.lf(l);
      if (M.le(M.lp(l)) === e2.e || M.le(M.ln(l)) === e2.e) if (bestf === null || M.lv(l) === bv.v) bestf = f;
      if (bestf !== null) { e.fnext = bestf; e2.fprev = bestf; }
    }
  }
}
/** bevel_vert_construct：选中的 = tagEdges 里的边（倒边）。不倒这个点 = null。 */
function bevelVertConstruct(bp: BP, v: number, tagEdges: ReadonlySet<number>): BevVert | null {
  const M = bp.M, tag = new Set<number>();
  let nsel = 0, totEdges = 0, totWire = 0, firstBme: number | null = null;
  const vEdges = bp.A.edgesOfPoint(v);
  for (const bme of vEdges) {
    const fc = M.faceCount(bme);
    if (tagEdges.has(bme) && !bp.affectVerts) { nsel++; if (firstBme === null) firstBme = bme; }
    if (fc === 1) firstBme = bme;
    if (fc > 0 || bp.affectVerts) totEdges++;
    if (fc === 0) { totWire++; if (!bp.affectVerts) tag.add(bme); }
  }
  if (firstBme === null) firstBme = vEdges[0] ?? null;
  if ((nsel === 0 && !bp.affectVerts) || (totEdges < 2 && bp.affectVerts) || firstBme === null) return null;
  const edges: EdgeHalf[] = Array.from({ length: totEdges }, () => ({
    e: -1, fprev: null, fnext: null, leftv: null, rightv: null, profileIndex: 0, seg: 0,
    offsetL: 0, offsetR: 0, offsetLSpec: 0, offsetRSpec: 0, isBev: false, isRev: false, isSeam: false, visitedRpo: false,
  }) as unknown as EdgeHalf);
  const bv: BevVert = {
    v, edgecount: totEdges, selcount: nsel, wirecount: totWire, offset: bp.offset, anySeam: false, visited: false, edges, wireEdges: [],
    vmesh: { mesh: [], boundstart: null, count: 0, seg: bp.seg, meshKind: MeshKind.NONE },
  };
  bp.vertHash.set(v, bv);
  findBevelEdgeOrder(bp, bv, firstBme, tag);
  for (const e of bv.edges) {
    if (tagEdges.has(e.e) && !bp.affectVerts) { e.isBev = true; e.seg = bp.seg; } else { e.isBev = false; e.seg = 0; }
    e.isRev = M.ev(e.e)[1] === v;
  }
  if (totEdges > 1) {
    let sum = 0;
    for (let i = 0; i < totEdges; i++) sum += bevCcwTest(bp, bv.edges[i].e, bv.edges[(i + 1) % totEdges].e, bv.edges[i].fnext);
    if (sum < 0) {
      const swapF = (e: EdgeHalf) => { const t = e.fprev; e.fprev = e.fnext; e.fnext = t; };
      bv.edges.reverse();
      for (const e of bv.edges) swapF(e);
    }
  }
  let vertAxis = zero();
  if (bp.affectVerts && (bp.offsetType === "width" || bp.offsetType === "depth"))
    for (const e of bv.edges) vertAxis = add(vertAxis, unit(sub(M.co(v), M.co(M.other(e.e, v)))));
  for (let i = 0; i < totEdges; i++) {
    const e = bv.edges[i];
    e.next = bv.edges[(i + 1) % totEdges];
    e.prev = bv.edges[(i + totEdges - 1) % totEdges];
  }
  for (const e of bv.edges) {
    if (e.isBev) {
      switch (bp.offsetType) {
        case "offset": e.offsetLSpec = bp.offset; break;
        case "width": { const z = Math.abs(2 * Math.sin(edgeFaceAngle(bp, e) / 2)); e.offsetLSpec = z < BEVEL_EPSILON ? 0.01 * bp.offset : bp.offset / z; break; }
        case "depth": { const z = Math.abs(Math.cos(edgeFaceAngle(bp, e) / 2)); e.offsetLSpec = z < BEVEL_EPSILON ? 0.01 * bp.offset : bp.offset / z; break; }
        case "percent": e.offsetLSpec = (M.edgeLen(e.prev.e) * bp.offset) / 100; e.offsetRSpec = (M.edgeLen(e.next.e) * bp.offset) / 100; break;
        case "absolute": e.offsetLSpec = bp.offset; e.offsetRSpec = bp.offset; break;
      }
      if (bp.offsetType !== "percent" && bp.offsetType !== "absolute") e.offsetRSpec = e.offsetLSpec;
    } else if (bp.affectVerts) {
      const edgeDir = sub(M.co(v), M.co(M.other(e.e, v)));
      switch (bp.offsetType) {
        case "offset": e.offsetLSpec = bv.offset; break;
        case "width": { const z = Math.abs(2 * Math.sin(angle(vertAxis, edgeDir))); e.offsetLSpec = z < BEVEL_EPSILON ? 0.01 * bp.offset : bp.offset / z; break; }
        case "depth": { const z = Math.abs(Math.cos(angle(vertAxis, edgeDir))); e.offsetLSpec = z < BEVEL_EPSILON ? 0.01 * bp.offset : bp.offset / z; break; }
        case "percent": e.offsetLSpec = (M.edgeLen(e.e) * bv.offset) / 100; break;
        case "absolute": e.offsetLSpec = bv.offset; break;
      }
      e.offsetRSpec = e.offsetLSpec;
    } else { e.offsetLSpec = 0; e.offsetRSpec = 0; }
    e.offsetL = e.offsetLSpec; e.offsetR = e.offsetRSpec;
    e.isSeam = !(e.fprev !== null && e.fnext !== null);   // contig_ldata_across_edge：网格没有角上的数据层 = 永远连续
  }
  if (totWire) bv.wireEdges = vEdges.filter((bme) => M.faceCount(bme) === 0);
  return bv;
}

// ───────────────────────────── 重建原来的面、倒角带、线框边 ─────────────────────────────
/** bev_rebuild_polygon：面 f 上有要倒的点 → 照着它建新的一圈（原来的面最后统一删）。 */
function bevRebuildPolygon(bp: BP, f: number): boolean {
  const M = bp.M;
  let doRebuild = false;
  const vv: (number | null)[] = [], ee: number[] = [];
  for (const l of bp.A.ringCorners(f)) {
    const lv = M.lv(l), bv = findBevVert(bp, lv);
    if (bv) {
      const lprev = M.lp(l), vm = bv.vmesh;
      const e = findEdgeHalf(bv, M.le(l)), eprev = findEdgeHalf(bv, M.le(lprev));
      if (!e || !eprev) { vv.push(lv); ee.push(M.le(l)); continue; }   // 照理不会（Blender 断言）
      const bme = e.e;
      let goCcw: boolean;
      if (e.prev === eprev) goCcw = eprev.prev === e ? e.fnext !== f : true;
      else if (eprev.prev === e) goCcw = false;
      else goCcw = countCcwEdgesBetween(eprev, e) < countCcwEdgesBetween(e, eprev);
      let onProfileStart = false, vstart: BoundVert, vend: BoundVert;
      if (goCcw) { vstart = eprev.rightv!; vend = e.leftv!; if (e.profileIndex > 0) { vstart = vstart.prev; onProfileStart = true; } }
      else { vstart = eprev.leftv!; vend = e.rightv!; if (eprev.profileIndex > 0) { vstart = vstart.next; onProfileStart = true; } }
      let v = vstart;
      if (!onProfileStart) { vv.push(v.nv.v); ee.push(bme); }
      while (v !== vend) {
        if (goCcw) {
          const i = v.index;
          let kstart: number;
          if (onProfileStart) { kstart = e.profileIndex; onProfileStart = false; } else kstart = 1;
          const kend = eprev.rightv === v && eprev.profileIndex > 0 ? eprev.profileIndex : vm.seg;
          for (let k = kstart; k <= kend; k++) { const bmv = meshVert(vm, i, 0, k).v; if (bmv !== null) { vv.push(bmv); ee.push(bme); } }
          v = v.next;
        } else {
          const i = v.prev.index;
          let kstart: number;
          if (onProfileStart) { kstart = eprev.profileIndex; onProfileStart = false; } else kstart = vm.seg - 1;
          const kend = e.rightv === v.prev && e.profileIndex > 0 ? e.profileIndex : 0;
          for (let k = kstart; k >= kend; k--) { const bmv = meshVert(vm, i, 0, k).v; if (bmv !== null) { vv.push(bmv); ee.push(bme); } }
          v = v.prev;
        }
      }
      doRebuild = true;
    } else { vv.push(lv); ee.push(M.le(l)); }
  }
  if (doRebuild) {
    const fNew = bevCreateNgon(bp, vv, f, true);
    const n = vv.length;
    if (fNew !== null) {
      let bmePrev = ee[n - 1];
      for (let k = 0; k < n; k++) {
        const a = vv[k], b = vv[(k + 1) % n];
        if (a === null || b === null || a === b) continue;
        const bmeNew = M.edgeExists(a, b);
        if (bmeNew === null || ee[k] === bmeNew) continue;
        bp.edgeCopies.push({ to: bmeNew, from: ee[k] });
        if (k < n - 1 && ee[k] === ee[k + 1]) {
          if (bp.marks(ee[k]).seam && !bp.marks(bmePrev).seam) bp.edgeFlags.push({ edge: bmeNew, seam: false });
          if (bp.marks(ee[k]).sharp && !bp.marks(bmePrev).sharp) bp.edgeFlags.push({ edge: bmeNew, sharp: false });
        } else bmePrev = ee[k];
      }
      recordFaceKind(bp, fNew, FKind.RECON);
    }
  }
  return doRebuild;
}
/** bevel_reattach_wires。 */
function bevelReattachWires(bp: BP, v: number): void {
  const bv = findBevVert(bp, v);
  if (!bv || bv.wirecount === 0) return;
  for (const e of bv.wireEdges) {
    let vclosest: number | null = null, votherclosest: number | null = null, dclosest = FLT_MAX;
    const vother = bp.M.other(e, v), bvother = findBevVert(bp, vother);
    let bndv = bv.vmesh.boundstart!;
    do {
      if (bvother) {
        let bo = bvother.vmesh.boundstart!;
        do { const d = distSq(bo.nv.co, bndv.nv.co); if (d < dclosest) { vclosest = bndv.nv.v; votherclosest = bo.nv.v; dclosest = d; } } while ((bo = bo.next) !== bvother.vmesh.boundstart);
      } else {
        const d = distSq(bp.M.co(vother), bndv.nv.co);
        if (d < dclosest) { vclosest = bndv.nv.v; votherclosest = vother; dclosest = d; }
      }
    } while ((bndv = bndv.next) !== bv.vmesh.boundstart);
    if (vclosest !== null && votherclosest !== null && vclosest !== votherclosest) {
      const { rows } = bp.A.addEdges([[vclosest, votherclosest]]);
      bp.edgeCopies.push({ to: rows[0], from: e });
    }
  }
}
/** bevvert_is_weld_cross。 */
const bevvertIsWeldCross = (bv: BevVert): boolean =>
  bv.edgecount === 4 && bv.selcount === 2 && ((bv.edges[0].isBev && bv.edges[2].isBev) || (bv.edges[1].isBev && bv.edges[3].isBev));
/** weld_cross_attrs_copy。 */
function weldCrossAttrsCopy(bp: BP, bv: BevVert, vm: VMesh, vmindex: number, e: EdgeHalf): void {
  const i = bv.edges.indexOf(e);
  if (i < 0) return;
  const bmePrev = bv.edges[(i + 3) % 4].e, bmeNext = bv.edges[(i + 1) % 4].e;
  const disableSeam = bp.marks(bmePrev).seam !== bp.marks(bmeNext).seam;
  const enableSmooth = bp.marks(bmePrev).sharp !== bp.marks(bmeNext).sharp;
  for (let k = 0; k < e.seg; k++) {
    const a = meshVert(vm, vmindex, 0, k).v, b = meshVert(vm, vmindex, 0, k + 1).v;
    const bme = a !== null && b !== null ? bp.M.edgeExists(a, b) : null;
    if (bme === null) continue;
    bp.edgeCopies.push({ to: bme, from: bmePrev });
    if (disableSeam) bp.edgeFlags.push({ edge: bme, seam: false });
    if (enableSmooth) bp.edgeFlags.push({ edge: bme, sharp: false });
  }
}
/** bevel_build_edge_polygons：一条倒边的倒角带。 */
function bevelBuildEdgePolygons(bp: BP, bme: number): void {
  const M = bp.M;
  if (M.faceCount(bme) !== 2) return;
  const [ev1, ev2] = M.ev(bme);
  const bv1 = findBevVert(bp, ev1), bv2 = findBevVert(bp, ev2);
  if (!bv1 || !bv2) return;
  const e1 = findEdgeHalf(bv1, bme), e2 = findEdgeHalf(bv2, bme);
  if (!e1 || !e2) return;
  const nseg = e1.seg;
  const bmv1 = e1.leftv!.nv.v, bmv4 = e1.rightv!.nv.v, bmv2 = e2.rightv!.nv.v, bmv3 = e2.leftv!.nv.v;
  const f1 = e1.fprev, f2 = e1.fnext;
  const i1 = e1.leftv!.index, i2 = e2.leftv!.index, vm1 = bv1.vmesh, vm2 = bv2.vmesh;
  const verts: (number | null)[] = [bmv1, bmv2, null, null];
  const odd = nseg % 2, midk = Math.floor(nseg / 2);
  let fChoice: number | null = null;
  if (odd && e1.isSeam) fChoice = chooseRepFace(bp, [f1, f2]);
  for (let k = 1; k <= nseg; k++) {
    verts[3] = meshVert(vm1, i1, 0, k).v;
    verts[2] = meshVert(vm2, i2, 0, nseg - k).v;
    // 面上的值照谁：Blender 跨中线那一条按 f_choice / 左半 f1；别的 k ≤ 中间 = f1、否则 f2（贴图坐标的分段插值这里没有）
    let rep: number | null;
    if (odd && k === midk + 1) rep = e1.isSeam ? fChoice : f1;
    else if (!odd && k === midk) rep = f1;
    else if (!odd && k === midk + 1) rep = f2;
    else rep = k <= midk ? f1 : f2;
    recordFaceKind(bp, bevCreateNgon(bp, [verts[0], verts[1], verts[2], verts[3]], rep), FKind.EDGE);
    verts[0] = verts[3]; verts[1] = verts[2];
  }
  const bme1 = bmv1 !== null && bmv2 !== null ? M.edgeExists(bmv1, bmv2) : null, bme2 = bmv3 !== null && bmv4 !== null ? M.edgeExists(bmv3, bmv4) : null;
  if (bme1 !== null) bp.edgeCopies.push({ to: bme1, from: bme });
  if (bme2 !== null) bp.edgeCopies.push({ to: bme2, from: bme });
  if (bevvertIsWeldCross(bv1)) weldCrossAttrsCopy(bp, bv1, vm1, i1, e1);
  if (bevvertIsWeldCross(bv2)) weldCrossAttrsCopy(bp, bv2, vm2, i2, e2);
}

// ───────────────────────────── 夹宽度（clamp_overlap） ─────────────────────────────
/** geometry_collide_offset。 */
function geometryCollideOffset(bp: BP, eb: EdgeHalf): number {
  const M = bp.M, noCollide = bp.offset + 1e6;
  let limit = noCollide;
  if (bp.offset === 0) return noCollide;
  let kb = eb.offsetLSpec;
  const ea = eb.next, ka = ea.offsetRSpec;
  const [ebv1, ebv2] = M.ev(eb.e);
  let vb: number, vc: number;
  if (eb.isRev) { vc = ebv1; vb = ebv2; } else { vb = ebv1; vc = ebv2; }
  const [eav1, eav2] = M.ev(ea.e), va = ea.isRev ? eav1 : eav2;
  const other = findOtherEndEdgeHalf(bp, eb), ebother = other.eh;
  let ec: EdgeHalf | null, vd: number, kc: number;
  if (bp.offsetType === "percent" || bp.offsetType === "absolute") {
    if (ea.isBev && ebother !== null && ebother.prev.isBev) {
      if (bp.offsetType === "percent") return 50;
      const blen = M.edgeLen(eb.e);
      return bp.offset > blen / 2 ? blen / 2 : blen;
    }
    return noCollide;
  }
  if (ebother !== null) {
    ec = ebother.prev; vc = other.bv!.v; kc = ec.offsetLSpec;
    const [c1, c2] = M.ev(ec.e); vd = ec.isRev ? c1 : c2;
  } else {
    kc = 0; ec = null;
    if (eb.fnext === null) return noCollide;
    const lb = M.faceEdgeLoop(eb.fnext, eb.e);
    if (lb === null) return noCollide;
    if (M.lv(M.ln(lb)) === vc) vd = M.lv(M.ln(M.ln(lb)));
    else if (M.lv(lb) === vc) vd = M.lv(M.lp(lb));
    else return noCollide;
  }
  if (ea.e === eb.e || (ec && ec.e === eb.e)) return noCollide;
  const th1 = angle3(M.co(va), M.co(vb), M.co(vc)), th2 = angle3(M.co(vb), M.co(vc), M.co(vd));
  const sin1 = Math.sin(th1), sin2 = Math.sin(th2), cos1 = Math.cos(th1), cos2 = Math.cos(th2);
  let proj = safeDivide(ka + cos1 * kb, sin1) + safeDivide(kc + cos2 * kb, sin2);
  if (proj > BEVEL_EPSILON) {
    proj = bp.offset * (dist(M.co(vb), M.co(vc)) / proj);
    if (proj > BEVEL_EPSILON) limit = proj;
  }
  if (kb > FLT_EPSILON && (ka === 0 || kc === 0)) {
    kb = bp.offset / kb;
    if (ka === 0 && eb.fnext !== null) {
      let la = M.faceEdgeLoop(eb.fnext, ea.e);
      if (la !== null) {
        let slide = 0, ext = 0, first = true, guard = 0;
        while (ext < 0.0001 && guard++ < 10000) {
          if (first) { ext = Math.PI - th1; first = false; }
          else { la = M.lp(la!); ext += Math.PI - angle3(M.co(M.lv(la)), M.co(M.lv(M.ln(la))), M.co(M.lv(M.ln(M.ln(la))))); }
          slide += M.edgeLen(M.le(la!)) * Math.sin(ext);
        }
        limit = Math.min(slide * kb, limit);
      }
    }
    if (kc === 0 && eb.fnext !== null) {
      let lc = M.faceEdgeLoop(eb.fnext, eb.e);
      if (lc !== null) {
        lc = M.ln(lc);
        let slide = 0, ext = 0, first = true, guard = 0;
        while (ext < 0.0001 && guard++ < 10000) {
          if (first) { ext = Math.PI - th2; first = false; }
          else { lc = M.ln(lc!); ext += Math.PI - angle3(M.co(M.lv(M.lp(lc))), M.co(M.lv(lc)), M.co(M.lv(M.ln(lc)))); }
          slide += M.edgeLen(M.le(lc!)) * Math.sin(ext);
        }
        limit = Math.min(slide * kb, limit);
      }
    }
  }
  return limit;
}
/** vertex_collide_offset。 */
function vertexCollideOffset(bp: BP, ea: EdgeHalf): number {
  const noCollide = bp.offset + 1e6;
  if (bp.offset === 0) return noCollide;
  const ka = ea.offsetLSpec / bp.offset, eb = findOtherEndEdgeHalf(bp, ea).eh;
  const kb = eb ? eb.offsetLSpec / bp.offset : 0, kab = ka + kb;
  if (kab <= 0) return noCollide;
  return bp.M.edgeLen(ea.e) / kab;
}
/** bevel_limit_offset。 */
function bevelLimitOffset(bp: BP, tagged: readonly number[]): void {
  let limited = bp.offset;
  for (const v of tagged) {
    const bv = findBevVert(bp, v);
    if (!bv) continue;
    for (const eh of bv.edges) limited = Math.min(bp.affectVerts ? vertexCollideOffset(bp, eh) : geometryCollideOffset(bp, eh), limited);
  }
  if (limited < bp.offset) {
    const factor = limited / bp.offset;
    for (const v of tagged) {
      const bv = findBevVert(bp, v);
      if (!bv) continue;
      for (const eh of bv.edges) { eh.offsetLSpec *= factor; eh.offsetRSpec *= factor; eh.offsetL *= factor; eh.offsetR *= factor; }
    }
    bp.offset = limited;
  }
}

// ───────────────────────────── 总入口（BM_mesh_bevel） ─────────────────────────────
function run(A: EditMesh, affectVerts: boolean, input: readonly number[], o: BevelOptions): BevelResult {
  const M = new Mesh(A);
  const seg = Math.max(1, Math.round(o.segments ?? 1));
  const profile = o.profile ?? 0.5;
  let superR = -Math.log(2.0) / Math.log(Math.sqrt(profile));
  if (profile >= 0.95) superR = PRO_SQUARE_R;
  else if (Math.abs(superR - PRO_CIRCLE_R) < 1e-4) superR = PRO_CIRCLE_R;
  else if (Math.abs(superR - PRO_LINE_R) < 1e-4) superR = PRO_LINE_R;
  else if (!(superR >= 1e-4)) superR = PRO_SQUARE_IN_R;
  const offsetType = o.offsetType ?? "offset";
  const custom = !!o.customProfile && o.customProfile.length >= 2;
  const cutoff = o.vmeshMethod === "cutoff";
  let miterOuter: BevelMiter = o.miterOuter ?? "sharp", miterInner: BevelMiter = o.miterInner ?? "sharp";
  if (cutoff) { miterOuter = "sharp"; miterInner = "sharp"; }
  const pp: ProfileParams = { seg, profile, superR, custom, customPoints: custom ? o.customProfile! : null, cutoff };
  const spacing = setProfileSpacing(pp, custom);
  if (seg > 1) spacing.fullness = findProfileFullness(pp, spacing);
  const spacingMiter = custom && (miterInner !== "sharp" || miterOuter !== "sharp") ? setProfileSpacing(pp, false) : null;
  const markCache = new Map<number, BevelEdgeMarks>();
  const bp: BP = {
    M, A, offset: o.amount, offsetType, custom, affectVerts, seg, profile, proSuperR: superR,
    loopSlide: o.loopSlide !== false, limitOffset: o.clampOverlap === true,
    offsetAdjust: !affectVerts && offsetType !== "percent" && offsetType !== "absolute",
    markSeam: o.markSeam === true, markSharp: o.markSharp === true, miterOuter, miterInner, spread: o.spread ?? 0.1, cutoff,
    pp, spacing, spacingMiter, vertHash: new Map(), faceKind: new Map(),
    marks: (e) => { let m = markCache.get(e); if (!m) { m = o.edgeMarks ? o.edgeMarks(e) : { seam: false, sharp: false }; markCache.set(e, m); } return m; },
    faceRank: o.faceRank ?? (() => []), edgeCopies: [], edgeFlags: [], badFaces: 0,
  };
  const asked = bp.offset;
  // 选中（bmo_bevel：倒边只认正好两张面的边，并把两头记上；倒点 = 选的点）
  const tagEdges = new Set<number>(), taggedSet = new Set<number>();
  let skipped = 0;
  if (affectVerts) for (const v of input) taggedSet.add(v);
  else for (const e of input) { if (M.faceCount(e) === 2) { tagEdges.add(e); for (const v of M.ev(e)) taggedSet.add(v); } else skipped++; }
  const none = (): BevelResult => ({ faces: [], rebuilt: [], smoothEdges: [], edgeCopies: [], edgeFlags: [], width: 0, clamped: false, skipped: affectVerts ? input.length : skipped, badFaces: 0 });
  if (!(bp.offset > 0) || !taggedSet.size) return none();
  const tagged: number[] = [];
  for (const v of [...taggedSet].sort((a, b) => a - b)) {
    for (const e of A.edgesOfPoint(v)) bp.marks(e);   // 原来的边上的标记趁活着先读下来
    const bv = bevelVertConstruct(bp, v, tagEdges);
    if (bv) { tagged.push(v); M.vno(v); if (!bp.limitOffset) buildBoundary(bp, bv, true); }
    else if (affectVerts) skipped++;
  }
  if (!tagged.length) return none();
  if (bp.limitOffset) { bevelLimitOffset(bp, tagged); for (const v of tagged) buildBoundary(bp, bp.vertHash.get(v)!, true); }
  if (bp.offsetAdjust) adjustOffsets(bp, tagged);
  if (bp.custom) for (const e of [...tagEdges].sort((a, b) => a - b)) regularizeProfileOrientation(bp, e);
  for (const v of tagged) buildVmesh(bp, bp.vertHash.get(v)!);
  if (!affectVerts) for (const e of [...tagEdges].sort((a, b) => a - b)) bevelBuildEdgePolygons(bp, e);
  for (const v of tagged) bevelExtendEdgeData(bp, bp.vertHash.get(v)!);
  const rebuiltOrig = new Set<number>();
  for (const v of tagged) {
    for (const f of A.facesOfPoint(v)) if (!rebuiltOrig.has(f) && getFaceKind(bp, f) === FKind.ORIG) if (bevRebuildPolygon(bp, f)) rebuiltOrig.add(f);
    bevelReattachWires(bp, v);
  }
  if (rebuiltOrig.size) A.deleteFaces([...rebuiltOrig].sort((a, b) => a - b));
  // BM_vert_kill：原来的点连着的边、点一起删（面都已重建删掉）
  const killEdges = new Set<number>();
  for (const v of tagged) for (const e of A.edgesOfPoint(v)) killEdges.add(e);
  if (killEdges.size) A.deleteEdges([...killEdges].sort((a, b) => a - b));
  A.deletePoints(tagged);
  // 交回去
  const faces: number[] = [], rebuilt: number[] = [];
  for (const [f, k] of bp.faceKind) { if (!A.faceAlive(f)) continue; if (k === FKind.RECON) rebuilt.push(f); else if (k === FKind.VERT || k === FKind.EDGE) faces.push(f); }
  // cutoff 的面 Blender 不记种类，但也在 faces.out 里（建面时打了 TAG）：没记种类、活着、不是重建的新面一并算进来
  const smoothEdges: number[] = [];
  if (seg > 1) {
    const isNew = new Set(faces);
    const seen = new Set<number>();
    for (const f of faces) for (const c of A.ringCorners(f)) {
      const e = A.cornerEdge(c);
      if (e < 0 || seen.has(e)) continue;
      seen.add(e);
      const fs = M.facesOfEdge(e);
      if (fs.length === 2 && fs.every((x) => isNew.has(x))) smoothEdges.push(e);
    }
  }
  return {
    faces, rebuilt, smoothEdges, edgeCopies: bp.edgeCopies, edgeFlags: bp.edgeFlags,
    width: bp.offset, clamped: bp.offset < asked - 1e-12, skipped, badFaces: bp.badFaces,
  };
}

/** 倒边（Blender bmo_bevel，affect = edges）。不是正好两张面的边跳过。边不是活的、给了两遍 = 命令那一层查。 */
export function bevelEdges(A: EditMesh, edges: readonly number[], o: BevelOptions): BevelResult { return run(A, false, edges, o); }
/** 倒点（Blender bmo_bevel，affect = vertices）。连着的边不到两条的点跳过。 */
export function bevelVerts(A: EditMesh, points: readonly number[], o: BevelOptions): BevelResult { return run(A, true, points, o); }
