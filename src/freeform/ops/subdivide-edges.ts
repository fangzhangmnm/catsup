// src/freeform/ops/subdivide-edges.ts —— 细分边：给的每条边切成 cuts + 1 段，挨着的面照「图样」连起来（环切、细分都走它）。算法只对着接口（../kernel/edit-mesh.ts）写。
// created 2026-11-28 by Claude Opus 5.5（上岸表第 13 件「切割、环切重写」；user 11-28「参考blender，旧设计也许过时，开始执行」）。
// 照 Blender 4.5 的 bmo_subdivide_edges_exec（source/blender/bmesh/operators/bmo_subdivide.cc）一段一段搬，函数名后面注 Blender 原名；源码拷在
//   ~/jupyter/third-party/blender-source/knife-loopcut/bmo_subdivide.cc。
// 没搬的：fractal / along_normal / seed（随机起伏，要 BLI_noise 的湍流，环切不用；Blender 的「细分」菜单才用）、use_sphere（只给新建图元用）、
//   edge_percents（单刀时按给的比例切，环切不用）、custom_patterns（只给别的算子用）、形态键（我们没有）。
// 和 Blender 不一样的地方：
//   · 面的法向一律 Newell（Blender 三角、四边形用叉乘）；点的法向 = 用到它的面的法向按角度加权（Blender BM_vert_normal_update 同）。
//   · Blender 的 BM_edge_split 留下的那条边接着切；我们的 splitEdges 原来那一行留给靠第一个点的那一半，所以每一刀都按「从哪个点往哪个点量」重新找那一行（cutToward）。
//   · 没有图样、两条边的面（环切最常走的这一条）：Blender 每一刀都对着同一张面 face 切（BM_face_split 让 face 留着还要切的那一半）；
//     我们的 splitFaces 不保证哪一半留在原来的行，所以每一刀在「这张面和它切出来的」里找两个点都在、又不挨着的那一张。几何一样，行号可能不一样。
//   · 「挑最小的面连」（connect_smallest_face）里几张面一样小时取哪张：Blender 看绕着点走的先后，我们取 cornersOfPoint 的先后。
import type { EditMesh } from "../kernel/edit-mesh.ts";
import { acos, hypot, sin } from "../../utilities/exact-math/index.ts";

/** 平滑的衰减（Blender SUBD_FALLOFF_*）。环切默认 inverse_square（editmesh_loopcut.cc 的 falloff 默认 PROP_INVSQUARE）。 */
export type SubdivideFalloff = "smooth" | "sphere" | "root" | "sharp" | "linear" | "inverse_square";
/** 四边形上两条挨着的边被选时怎么连（Blender SUBD_CORNER_*）。环切用 path。 */
export type SubdivideCorner = "innerVert" | "path" | "fan" | "straightCut";

export interface SubdivideOptions {
  /** 每条边切几刀（≥ 1）。Blender 的 cuts。 */
  readonly cuts: number;
  /** 平滑：新点往两头的法向定的球面上鼓多少（0 = 直线上）。Blender 的 smooth。 */
  readonly smooth?: number;
  readonly smoothFalloff?: SubdivideFalloff;
  /** 平滑按两头法向的夹角补长（Blender use_smooth_even）。 */
  readonly smoothEven?: boolean;
  readonly corner?: SubdivideCorner;
  /** 一张面上只选了一条边也连（Blender use_single_edge）。 */
  readonly singleEdge?: boolean;
  /** 四边形四条边、三角形三条边都选了 = 填成网格（Blender use_grid_fill）。 */
  readonly gridFill?: boolean;
  /** 只动四边形（Blender use_only_quads）。 */
  readonly onlyQuads?: boolean;
}

export interface SubdivideResult {
  /** 每条给的边上切出来的点，从这条边写的第一个点往第二个点排。 */
  readonly splitPoints: ReadonlyMap<number, readonly number[]>;
  /** 里面长出来的（Blender geom_inner.out = ELE_INNER）：切出来的点、连出来的边、连出来的面。 */
  readonly inner: { readonly points: readonly number[]; readonly edges: readonly number[]; readonly faces: readonly number[] };
}

type V3 = [number, number, number];
type Ctx = {
  readonly A: EditMesh;
  readonly cuts: number;
  readonly smooth: number;
  readonly useSmooth: boolean;
  readonly falloff: SubdivideFalloff;
  readonly smoothEven: boolean;
  /** 点的法向（Blender v->no）：一开始给所有要用到的老点算好，新点照两头插。 */
  readonly no: Map<number, V3>;
  /** 挪过的位置（Blender 的临时形态键 cd_vert_shape_offset_tmp）：所有刀切完再一起挪上去。 */
  readonly tmp: Map<number, V3>;
  readonly innerPoints: Set<number>;
  readonly innerEdges: Set<number>;
  readonly innerFaces: Set<number>;
};

const SMALL_NUMBER = 1e-8;
/** 两条挨着的边快要共线就不当两条（Blender FLT_FACE_SPLIT_EPSILON，bug #32665：约 1°）。 */
const FLT_FACE_SPLIT_EPSILON = 0.00005;
const sub = (a: readonly number[], b: readonly number[]): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: readonly number[], b: readonly number[]): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: readonly number[], s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const cross = (a: readonly number[], b: readonly number[]): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: readonly number[], b: readonly number[]): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: readonly number[]): number => hypot(a[0], a[1], a[2]);
const lerp = (a: readonly number[], b: readonly number[], t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** normalize_v3：零向量原样，交回原来的长度。 */
const normalize = (a: V3): number => { const l = len(a); if (l > 0) { a[0] /= l; a[1] /= l; a[2] /= l; } return l; };
const lenSq = (a: readonly number[], b: readonly number[]) => { const d = sub(a, b); return dot(d, d); };
/** saacos：夹到 [−1, 1] 再 acos。 */
const saacos = (x: number) => (x <= -1 ? Math.PI : x >= 1 ? 0 : acos(x));

/** shell_v3v3_mid_normalized_to_dist（math_geom_inline.cc）：两个单位向量的半角 θ，交回 1 / cos θ。 */
function shellMid(a: readonly number[], b: readonly number[]): number {
  const ab = add(a, b);
  const c = normalize(ab) !== 0 ? Math.abs(dot(a, ab)) : 0;
  return c < SMALL_NUMBER ? 1 : 1 / c;
}
/** reflect_v3_v3v3：v 对法向 n 反射（n 是单位向量）。 */
const reflect = (v: readonly number[], n: readonly number[]): V3 => sub(v, mul(n, 2 * dot(v, n)));
/** project_v3_plane：v 去掉沿平面法向的那一份。 */
function projectPlane(v: readonly number[], n: readonly number[]): V3 { const nn = dot(n, n); return nn > 0 ? sub(v, mul(n, dot(v, n) / nn)) : [v[0], v[1], v[2]]; }
type Plane = [number, number, number, number];
/** plane_from_point_normal_v3。 */
const planeOf = (co: readonly number[], no: readonly number[]): Plane => [no[0], no[1], no[2], -dot(no, co)];
/** isect_plane_plane_plane_v3（math_geom.cc）：三个平面交一点；平行 = null。 */
function isectPlanes3(a: Plane, b: Plane, c: Plane): V3 | null {
  const det = dot(a, cross(b, c));
  if (det === 0) return null;
  const r = add(add(mul(cross(b, c), a[3]), mul(cross(c, a), b[3])), mul(cross(a, b), c[3]));
  return mul(r, -1 / det);
}
/** interp_v3_v3v3_slerp（math_vector.cc）：两个单位向量之间球面插值；方向正好相反 = 失败（交回 null）。 */
function slerp(a: readonly number[], b: readonly number[], t: number): V3 | null {
  const cosom = dot(a, b);
  if (cosom > 1 - 1e-4) return lerp(a, b, t);
  if (cosom < -1 + 1e-4) return null;   // Blender：方向相反就不做（交回 false），调的人退回直线插
  const omega = saacos(cosom), sinom = sin(omega);
  const w0 = sin((1 - t) * omega) / sinom, w1 = sin(t * omega) / sinom;
  return add(mul(a, w0), mul(b, w1));
}
/** bmesh_subd_falloff_calc（bmesh_query.cc）。 */
export function falloffCalc(f: SubdivideFalloff, v: number): number {
  switch (f) {
    case "smooth": return 3 * v * v - 2 * v * v * v;
    case "sphere": return Math.sqrt(2 * v - v * v);
    case "root": return Math.sqrt(v);
    case "sharp": return v * v;
    case "linear": return v;
    case "inverse_square": return v * (2 - v);
  }
}

/** interp_slerp_co_no_v3：两点各带一个法向，定一个球，在球面上插。 */
function interpSlerpCoNo(coA: readonly number[], noA: readonly number[], coB: readonly number[], noB: readonly number[], noDir: readonly number[], fac: number): V3 {
  let center: V3 | null = null;
  const noMid = add(noA, noB); normalize(noMid);
  const noOrtho = cross(noMid, noDir);
  if (normalize(noOrtho) !== 0) {
    const aOrtho = projectPlane(cross(noOrtho, noA), noOrtho), bOrtho = projectPlane(cross(noOrtho, noB), noOrtho);
    center = isectPlanes3(planeOf(coA, aOrtho), planeOf(coB, bOrtho), planeOf(coB, noOrtho));
  }
  if (center === null) center = lerp(coA, coB, 0.5);
  const ofsA = sub(coA, center), ofsB = sub(coB, center);
  const distA = normalize(ofsA), distB = normalize(ofsB);
  const s = slerp(ofsA, ofsB, fac);
  return s ? add(center, mul(s, distA + (distB - distA) * fac)) : lerp(coA, coB, fac);
}

/** alter_co：算这个点平滑之后该在哪（写进 tmp，不马上挪）。v_a、v_b = 这条线原来的两头。 */
function alterCo(C: Ctx, v: number, perc: number, va: number, vb: number): void {
  const { A } = C;
  let co: V3 = [...A.pointAt(v)] as V3;
  if (C.useSmooth) {
    const eps = 1e-5, pa = A.pointAt(va), pb = A.pointAt(vb), na = C.no.get(va)!, nb = C.no.get(vb)!;
    const noDir = sub(pa, pb); normalize(noDir);
    // USE_SPHERE_DUAL_BLEND：两头各定一个球，两个结果再按 perc 混（去掉接缝）
    let r = reflect(na, noDir);
    const coA = lenSq(na, r) < eps ? lerp(pa, pb, perc) : interpSlerpCoNo(pa, na, pb, r, noDir, perc);
    r = reflect(nb, noDir);
    const coB = lenSq(nb, r) < eps ? lerp(pa, pb, perc) : interpSlerpCoNo(pa, r, pb, nb, noDir, perc);
    co = lerp(coA, coB, perc);
    let smooth: number;
    if (C.falloff === "linear") smooth = 1;
    else { smooth = Math.abs(1 - 2 * Math.abs(0.5 - perc)); smooth = 1 + falloffCalc(C.falloff, smooth); }
    if (C.smoothEven) smooth *= shellMid(na, nb);
    smooth *= C.smooth;
    if (smooth !== 1) co = lerp(lerp(pa, pb, perc), co, smooth);
  }
  C.tmp.set(v, co);
}

/** 从 from 往 to 量 fac 的地方切一刀（Blender BM_edge_split(e, from, …, fac)）。交回新点。from–to 之间没有边 = 抛。 */
function cutToward(A: EditMesh, from: number, to: number, fac: number): number {
  const rows = A.edgeRowsOfPair(from, to);
  if (!rows.length) throw new Error(`subdivideEdges: no edge between points ${from} and ${to}`);
  const [a] = A.edgePoints(rows[0]);
  return A.splitEdges([{ edge: rows[0], t: a === from ? fac : 1 - fac }])[0];
}

/** bm_subdivide_edge_addvert：在 from–to 上 fac 处切一刀，标成「里面的」，算平滑后的位置和法向。 */
function addVert(C: Ctx, from: number, to: number, factorEdgeSplit: number, factorSubd: number, va: number, vb: number): number {
  const v = cutToward(C.A, from, to, factorEdgeSplit);
  C.innerPoints.add(v);
  alterCo(C, v, factorSubd, va, vb);
  const n = lerp(C.no.get(va)!, C.no.get(vb)!, factorSubd); normalize(n);
  C.no.set(v, n);
  return v;
}

/** subdivide_edge_num + bm_subdivide_multicut：在 va–vb 这条线上切 cuts 刀（每刀切剩下那一截的 1 / (剩下几刀 + 1)）。交回新点，从 va 往 vb 排。 */
function multicut(C: Ctx, va: number, vb: number, cuts: number): number[] {
  const out: number[] = [];
  let from = va;
  for (let i = 0; i < cuts; i++) {
    const v = addVert(C, from, vb, 1 / (cuts + 1 - i), (i + 1) / (cuts + 1), va, vb);
    out.push(v); from = v;
  }
  return out;
}

/** 两张面都有这两个点时挑一圈最短的（BM_vert_pair_share_face_by_len，allow_adjacent）。 */
function shareFaceByLen(A: EditMesh, va: number, vb: number): number {
  let best = -1, bestLen = 0;
  for (const c of A.cornersOfPoint(va)) {
    const f = A.cornerFace(c), n = A.ringCorners(f).length;
    if (best === -1 || n < bestLen) if (A.ringPoints(f).includes(vb)) { best = f; bestLen = n; }
  }
  return best;
}

/** connect_smallest_face：在两个点共用的最小的面里连一条边，把面切成两张。交回新边（没有共用的面 = −1）。 */
function connectSmallest(C: Ctx, va: number, vb: number): { edge: number; face: number } {
  const f = shareFaceByLen(C.A, va, vb);
  if (f === -1) return { edge: -1, face: -1 };
  const r = C.A.splitFaces([{ face: f, a: va, b: vb }]);
  return { edge: C.A.edgeRowsOfPair(va, vb)[0] ?? -1, face: r.faces[0] ?? -1 };
}
/** 连一条「里面的」边、切出一张「里面的」面（图样里标 ELE_INNER 的那几处）。 */
function connectInner(C: Ctx, va: number, vb: number): number {
  const r = connectSmallest(C, va, vb);
  if (r.edge >= 0) C.innerEdges.add(r.edge);
  if (r.face >= 0) C.innerFaces.add(r.face);
  return r.edge;
}

// —— 图样（verts 从第一条被选的边上的第一个新点起，沿这张面原来的圈排） ——
type Fill = (C: Ctx, verts: readonly number[]) => void;
interface Pattern { readonly sel: readonly number[]; readonly fill: Fill }

/** quad_1edge_split。 */
const quad1Edge: Pattern = { sel: [1, 0, 0, 0], fill(C, v) {
  const n = C.cuts;
  let add2 = 2;
  if (n % 2 === 0) {
    for (let i = 0; i < n; i++) { if (i === n / 2) add2 -= 1; connectSmallest(C, v[i], v[n + add2]); }
  } else {
    for (let i = 0; i < n; i++) {
      connectSmallest(C, v[i], v[n + add2]);
      if (i === Math.floor(n / 2)) { add2 -= 1; connectSmallest(C, v[i], v[n + add2]); }
    }
  }
} };
/** quad_2edge_split_path。 */
const quad2EdgePath: Pattern = { sel: [1, 1, 0, 0], fill(C, v) {
  const n = C.cuts;
  for (let i = 0; i < n; i++) connectSmallest(C, v[i], v[n + (n - i)]);
  connectSmallest(C, v[n * 2 + 3], v[n * 2 + 1]);
} };
/** quad_2edge_split_innervert。 */
const quad2EdgeInnerVert: Pattern = { sel: [1, 1, 0, 0], fill(C, v) {
  const n = C.cuts;
  let last = v[n];
  for (let i = n - 1; i >= 0; i--) {
    const { edge } = connectSmallest(C, v[i], v[n + (n - i)]);
    if (edge < 0) continue;
    const [e1, e2] = C.A.edgePoints(edge);
    const x = addVert(C, e1, e2, 0.5, 0.5, e1, e2);
    if (i !== n - 1) connectSmallest(C, last, x);
    last = x;
  }
  connectSmallest(C, last, v[n * 2 + 2]);
} };
/** quad_2edge_split_fan。 */
const quad2EdgeFan: Pattern = { sel: [1, 1, 0, 0], fill(C, v) {
  const n = C.cuts;
  for (let i = 0; i < n; i++) { connectSmallest(C, v[i], v[n * 2 + 2]); connectSmallest(C, v[n + (n - i)], v[n * 2 + 2]); }
} };
/** quad_3edge_split。 */
const quad3Edge: Pattern = { sel: [1, 1, 1, 0], fill(C, v) {
  const n = C.cuts;
  let off = 0;
  for (let i = 0; i < n; i++) {
    if (i === Math.floor(n / 2)) {
      if (n % 2 !== 0) connectSmallest(C, v[n - i - 1 + off], v[i + n + 1]);
      off = n * 2 + 2;
    }
    connectSmallest(C, v[n - i - 1 + off], v[i + n + 1]);
  }
  for (let i = 0; i < Math.floor(n / 2) + 1; i++) connectSmallest(C, v[i], v[(n - i) + n * 2 + 1]);
} };
/** quad_4edge_subdivide：四条边都选了 = 填成 (cuts + 1)² 的网格。 */
const quad4Edge: Pattern = { sel: [1, 1, 1, 1], fill(C, v) {
  const n = C.cuts, s = n + 2, lines: number[] = new Array<number>(s * s).fill(-1);
  for (let i = 0; i < s; i++) lines[i] = v[n * 3 + 2 + (n - i + 1)];   // 第一行
  for (let i = 0; i < s; i++) lines[(s - 1) * s + i] = v[n + i];      // 最后一行
  for (let i = 0; i < n; i++) {   // 中间每一行：先连两头，再把这条线切 cuts 刀
    const a = i, b = n + 1 + n + 1 + (n - i - 1);
    if (connectInner(C, v[a], v[b]) < 0) continue;
    lines[(i + 1) * s] = v[a]; lines[(i + 1) * s + s - 1] = v[b];
    const mids = multicut(C, v[a], v[b], n);
    mids.forEach((m, k) => { lines[(i + 1) * s + k + 1] = m; C.innerEdges.add(C.A.edgeRowsOfPair(k ? mids[k - 1] : v[a], m)[0]); });
    C.innerEdges.add(C.A.edgeRowsOfPair(mids[n - 1], v[b])[0]);
  }
  for (let i = 1; i < s; i++) for (let j = 1; j <= n; j++) {
    const a = lines[i * s + j], b = lines[(i - 1) * s + j];
    if (a >= 0 && b >= 0) connectInner(C, a, b);
  }
} };
/** tri_1edge_split。 */
const tri1Edge: Pattern = { sel: [1, 0, 0], fill(C, v) { for (let i = 0; i < C.cuts; i++) connectSmallest(C, v[i], v[C.cuts + 1]); } };
/** tri_3edge_subdivide：三条边都选了 = 填成三角网格。 */
const tri3Edge: Pattern = { sel: [1, 1, 1], fill(C, v) {
  const n = C.cuts, lines: number[][] = [[v[n * 2 + 1]]];
  const last: number[] = new Array<number>(n + 2);
  for (let i = 0; i < n; i++) last[i + 1] = v[i];
  last[0] = v[n * 3 + 2]; last[n + 1] = v[n];
  for (let i = 0; i < n; i++) {
    const a = n * 2 + 2 + i, b = n + n - i;
    if (connectInner(C, v[a], v[b]) < 0) return;   // Blender goto cleanup：后面的不做
    const row = [v[a], ...multicut(C, v[a], v[b], i), v[b]];
    for (let k = 1; k < row.length; k++) C.innerEdges.add(C.A.edgeRowsOfPair(row[k - 1], row[k])[0]);
    lines.push(row);
  }
  lines.push(last);
  for (let i = 1; i <= n; i++) for (let j = 0; j < i; j++) {
    connectInner(C, lines[i][j], lines[i + 1][j + 1]);
    connectInner(C, lines[i][j + 1], lines[i + 1][j + 1]);
  }
} };

/** 面的法向（Newell，归一；面积是零 = 零向量）。 */
function faceNormal(A: EditMesh, f: number): V3 {
  const P = A.ringPoints(f).map((p) => A.pointAt(p)), n: V3 = [0, 0, 0];
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  }
  normalize(n);
  return n;
}
/** 点的法向（bm_vert_calc_normals_accum）：用到它的每张面的法向乘这张面在它那里的角；加起来是零 = 位置归一。 */
function pointNormal(A: EditMesh, p: number): V3 {
  const acc: V3 = [0, 0, 0], co = A.pointAt(p);
  for (const c of A.cornersOfPoint(p)) {
    const e1 = sub(A.pointAt(A.cornerPoint(A.prevCorner(c))), co), e2 = sub(A.pointAt(A.cornerPoint(A.nextCorner(c))), co);
    normalize(e1); normalize(e2);
    const fac = saacos(dot(e1, e2)), fn = faceNormal(A, A.cornerFace(c));
    acc[0] += fn[0] * fac; acc[1] += fn[1] * fac; acc[2] += fn[2] * fac;
  }
  if (normalize(acc) === 0) { const v: V3 = [co[0], co[1], co[2]]; normalize(v); return v; }
  return acc;
}

/** 细分边（bmo_subdivide_edges_exec）。edges 里不是活的、重复的 = 抛，抛之前一格不写。 */
export function subdivideEdges(A: EditMesh, edges: readonly number[], o: SubdivideOptions): SubdivideResult {
  const cuts = o.cuts;
  if (!Number.isInteger(cuts) || cuts < 1) throw new Error(`subdivideEdges: cuts ${cuts} must be a whole number of 1 or more`);
  const sel = new Set<number>();
  for (const e of edges) {
    if (!A.edgeAlive(e)) throw new Error(`subdivideEdges: edge ${e} is not alive`);
    if (sel.has(e)) throw new Error(`subdivideEdges: edge ${e} is given twice`);
    sel.add(e);
  }
  const smooth = o.smooth ?? 0;
  const C: Ctx = {
    A, cuts, smooth, useSmooth: smooth !== 0, falloff: o.smoothFalloff ?? "smooth", smoothEven: o.smoothEven === true,
    no: new Map(), tmp: new Map(), innerPoints: new Set(), innerEdges: new Set(), innerFaces: new Set(),
  };
  // 点的法向：只给这几条边的两头算（别的老点用不到）
  for (const e of sel) for (const p of A.edgePoints(e)) if (!C.no.has(p)) C.no.set(p, pointNormal(A, p));

  // 图样表（patterns[]，按开关填）
  const corner = o.corner ?? "straightCut";
  const patterns: (Pattern | null)[] = [
    o.singleEdge ? quad1Edge : null,
    corner === "path" ? quad2EdgePath : corner === "innerVert" ? quad2EdgeInnerVert : corner === "fan" ? quad2EdgeFan : null,
    o.singleEdge ? tri1Edge : null,
    o.gridFill ? quad4Edge : null,
    quad3Edge,
    o.gridFill ? tri3Edge : null,
  ];

  // 先给每张碰到的面挑图样（切之前的样子）
  type FaceData = { face: number; pat: Pattern | null; start: number; totesel: number };
  const facedata: FaceData[] = [];
  const touched = new Set<number>();
  for (const e of sel) { const [a, b] = A.edgePoints(e); for (const f of A.facesOnPair(a, b)) touched.add(f); }
  for (const face of [...touched].sort((x, y) => x - y)) {   // Blender 按面的行号走一遍、压栈
    const corners = A.ringCorners(face);
    if (o.onlyQuads && corners.length !== 4) continue;
    const verts = corners.map((c) => A.cornerPoint(c)), es = corners.map((c) => A.cornerEdge(c)), on = es.map((e) => sel.has(e));
    let totesel = 0, e1 = -1, e2 = -1;
    on.forEach((s, i) => { if (s) { if (e1 < 0) e1 = es[i]; else e2 = es[i]; totesel++; } });
    if (totesel === 2) {   // 两条挨着的边快要共线 = 不当两条
      const [a1, b1] = A.edgePoints(e1), [a2, b2] = A.edgePoints(e2);
      if (a1 === a2 || a1 === b2 || b1 === a2 || b1 === b2) {
        const v1 = sub(A.pointAt(b1), A.pointAt(a1)), v2 = sub(A.pointAt(b2), A.pointAt(a2));
        normalize(v1); normalize(v2);
        if (Math.abs(dot(v1, v2)) > 1 - FLT_FACE_SPLIT_EPSILON) totesel = 0;
      }
    }
    let matched: FaceData | null = null;
    for (const pat of patterns) {
      if (!pat || pat.sel.length !== corners.length) continue;
      for (let a = 0; a < pat.sel.length && !matched; a++) {
        let ok = true;
        for (let b = 0; b < pat.sel.length; b++) if (on[(b + a) % pat.sel.length] !== (pat.sel[b] === 1)) { ok = false; break; }
        if (ok) matched = { face, pat, start: verts[a], totesel };
      }
      if (matched) break;
    }
    if (matched) facedata.push(matched);
    else if (totesel) facedata.push({ face, pat: null, start: -1, totesel });
  }

  // 切边（照给的先后），每条从它写的第一个点往第二个点切
  const splitPoints = new Map<number, number[]>();
  for (const e of edges) { const [a, b] = A.edgePoints(e); splitPoints.set(e, multicut(C, a, b, cuts)); }
  const flush = () => {   // copy original-geometry displacements to current coordinates
    const rows: number[] = [], at: number[] = [];
    for (const [p, co] of C.tmp) if (A.pointAlive(p)) { rows.push(p); at.push(co[0], co[1], co[2]); }
    if (rows.length) A.movePoints(rows, at);
    C.tmp.clear();
  };
  flush();

  // 一张一张连（Blender 出栈 = 倒着走）
  for (const fd of facedata.reverse()) {
    if (!A.faceAlive(fd.face)) continue;
    if (!fd.pat && fd.totesel === 2) { connectTwoEdges(C, fd.face); continue; }
    if (!fd.pat) continue;
    const ring = A.ringPoints(fd.face), j = ring.indexOf(fd.start), a = j + 1;
    const verts = ring.map((_, k) => ring[(k + a) % ring.length]);
    fd.pat.fill(C, verts);
  }
  flush();

  const live = <T extends number>(xs: Iterable<T>, alive: (x: number) => boolean) => [...xs].filter(alive);
  return {
    splitPoints,
    inner: {
      points: live(C.innerPoints, (p) => A.pointAlive(p)),
      edges: live(C.innerEdges, (e) => A.edgeAlive(e)),
      faces: live(C.innerFaces, (f) => A.faceAlive(f)),
    },
  };
}

/** 没有图样、选了两条边的面（bmo_subdivide_edges_exec 里 `!pat && fd->totedgesel == 2` 那一段）：两条边上的新点一对一对连直线。环切走的就是这条。 */
function connectTwoEdges(C: Ctx, face: number): void {
  const { A, cuts: numcuts } = C, loops = A.ringPoints(face), vlen = loops.length;
  const md = (x: number) => ((x % vlen) + vlen) % vlen;
  const inner = (x: number) => C.innerPoints.has(loops[md(x)]);
  let a = 0;
  for (a = 0; a < vlen; a++) if (!inner(a - 1) && inner(a)) break;   // 一条被切的边的头
  if (a === vlen) return;   // Blender 断言；不该到这里
  let b: number;
  if (inner(a + numcuts + 1)) b = md(a + numcuts + 1);
  else {
    b = md(a + numcuts + 1);
    for (let j = 0; j < vlen; j++) { b = md(j + a + numcuts + 1); if (!inner(b - 1) && inner(b)) break; }
  }
  b += numcuts - 1;
  const pairs: ([number, number] | null)[] = [];
  for (let j = 0; j < numcuts; j++) {
    // #32500：这两个点除了这张面还共用别的面（又不是那张面的一条边）= 不知道该切哪张，跳过
    const pa = loops[md(a)], pb = loops[md(b)];
    const ok = !A.cornersOfPoint(pa).some((c) => A.cornerFace(c) !== face && A.ringPoints(A.cornerFace(c)).includes(pb));
    pairs.push(ok ? [pa, pb] : null);
    b = md(b - 1); a = md(a + 1);
  }
  const family = [face];   // 这张面和它切出来的
  for (const pr of pairs) {
    if (!pr) continue;
    const [pa, pb] = pr;
    const f = family.find((x) => {
      if (!A.faceAlive(x)) return false;
      const r = A.ringPoints(x), ia = r.indexOf(pa), ib = r.indexOf(pb);
      if (ia < 0 || ib < 0) return false;
      const d = Math.abs(ia - ib);
      return d !== 1 && d !== r.length - 1;
    });
    if (f === undefined || A.edgeRowsOfPair(pa, pb).length) continue;
    const r = A.splitFaces([{ face: f, a: pa, b: pb }]);
    family.push(...r.faces);
    const e = A.edgeRowsOfPair(pa, pb)[0];
    if (e !== undefined) C.innerEdges.add(e);
  }
}
