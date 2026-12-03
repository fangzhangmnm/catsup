// src/freeform/ops/beautify.ts —— 四边形切成三角（挑好看的那条对角线）、三角形之间翻边整理。桥接两圈点数不一样时用（./bridge.ts）。算法只对着接口（../kernel/edit-mesh.ts）写。
// created 2026-12-03 by Claude Opus 5.5（user 12-03「我们做blender的桥接……做」）。
// 照 Blender 4.5.0 搬，源码拷在 ~/jupyter/third-party/blender-source/bridge-loft/：
//   · 四边形切三角 = bmesh_polygon.cc 的 BM_face_triangulate，quad_method = MOD_TRIANGULATE_QUAD_BEAUTY（桥接叫 triangulate 时没给，默认就是它）；
//   · 「好看」的面积判据 = polyfill_2d_beautify.cc 的 BLI_polyfill_edge_calc_rotate_beauty__area / BLI_polyfill_beautify_quad_rotate_calc_ex；
//   · 翻边整理 = bmesh_beautify.cc 的 BM_mesh_beautify_fill + bmo_beautify.cc（method = 1 角度、可选「只翻连着两边的」）。
// 和 Blender 不一样的地方：
//   · double，不是 float。投到平面上的那一步 Blender 用 axis_dominant_v3_to_m3（法向当 z，另两根轴由 ortho_basis 定）；这里另取一组过同一个法向的正交基——
//     面积、长度、正负和取哪组正交基无关，判据的结果一样（除了最后几位）。
//   · 翻边 = 先并两张三角（joinFaces）再从另一条对角线分开（splitFaces）。Blender 的 BM_edge_rotate 让新边照着老边的属性抄，这里新边凭空（splitFaces 的刀口）。
//   · 堆里几条边一样好时先翻哪条：Blender 的堆不保证；这里取行号（进堆时的序号）小的。
import type { EditMesh, MeshView } from "../kernel/edit-mesh.ts";
import { asin, hypot } from "../../utilities/exact-math/index.ts";
import { at, cross, dot, sub, type V3 } from "./position-adjust/shared.ts";

const FLT_MAX = 3.4028234663852886e38;

/** 过 n（单位）的一组正交基，(u, v, n) 右手。 */
function planeAxes(n: readonly number[]): [V3, V3] {
  const a: V3 = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u0 = cross(n, a), l = hypot(u0[0], u0[1], u0[2]);
  const u: V3 = [u0[0] / l, u0[1] / l, u0[2] / l];
  return [u, cross(n, u)];
}
const cross2 = (a: readonly number[], b: readonly number[], c: readonly number[]) => (a[0] - b[0]) * (b[1] - c[1]) + (a[1] - b[1]) * (c[0] - b[0]);   // cross_tri_v2
const len2 = (a: readonly number[], b: readonly number[]) => hypot(a[0] - b[0], a[1] - b[1]);
const signumEx = (x: number, eps: number) => (x > eps ? 1 : x < -eps ? -1 : 0);

/** BLI_polyfill_beautify_quad_rotate_calc_ex：负数 = 换成 1-3 那条对角线更好。 */
function quadRotateCalc(v1: readonly number[], v2: readonly number[], v3: readonly number[], v4: readonly number[], lockDegenerate: boolean): number {
  const epsZero = 1e-12;
  const a234 = cross2(v2, v3, v4), a241 = cross2(v2, v4, v1), a123 = cross2(v1, v2, v3), a134 = cross2(v1, v3, v4);
  if ((a123 >= 0) !== (a134 >= 0)) return FLT_MAX;
  if (Math.abs(a123) <= epsZero || Math.abs(a134) <= epsZero) return FLT_MAX;
  if ((a234 >= 0) !== (a241 >= 0)) return lockDegenerate ? FLT_MAX : -FLT_MAX;
  if (Math.abs(a234) <= epsZero || Math.abs(a241) <= epsZero) return -FLT_MAX;
  const l12 = len2(v1, v2), l23 = len2(v2, v3), l34 = len2(v3, v4), l41 = len2(v4, v1), l13 = len2(v1, v3), l24 = len2(v2, v4);
  const fac24 = Math.abs(a234) / (l23 + l34 + l24) + Math.abs(a241) / (l41 + l12 + l24);
  const fac13 = Math.abs(a123) / (l12 + l23 + l13) + Math.abs(a134) / (l34 + l41 + l13);
  return fac24 - fac13;
}

/** BLI_polyfill_edge_calc_rotate_beauty__area：三维的四个点投到两张三角的平均法向的平面上再比。 */
function rotateBeautyArea(v1: V3, v2: V3, v3: V3, v4: V3, lockDegenerate: boolean): number {
  const noA = cross(sub(v3, v2), sub(v4, v2)), noB = cross(sub(v4, v2), sub(v1, v2));   // cross_tri_v3(v2, v3, v4) / (v2, v4, v1)
  const no: V3 = [noA[0] + noB[0], noA[1] + noB[1], noA[2] + noB[2]];
  const scale = hypot(no[0], no[1], no[2]);
  if (scale === 0) return FLT_MAX;
  const n: V3 = [no[0] / scale, no[1] / scale, no[2] / scale], [u, v] = planeAxes(n);
  const p = (q: V3) => [dot(q, u), dot(q, v)];
  const a = p(v1), b = p(v2), c = p(v3), d = p(v4);
  if (!(signumEx(cross2(b, c, d) / scale, 1e-5) + signumEx(cross2(b, d, a) / scale, 1e-5))) return FLT_MAX;
  return quadRotateCalc(a, b, c, d, lockDegenerate);
}

/** normal_tri_v3：交回单位法向和归一之前的长度。 */
function normalTri(a: V3, b: V3, c: V3): { n: V3; l: number } {
  const n = cross(sub(b, a), sub(c, b)), l = hypot(n[0], n[1], n[2]);   // Blender：normal_tri_v3 = cross(v1 - v2, v2 - v3)
  return { n: l > 1e-35 ? [n[0] / l, n[1] / l, n[2] / l] : [0, 0, 0], l };
}
const angleNormalized = (a: V3, b: V3): number => {
  // angle_normalized_v3v3：小角度用差的长度算，大角度用和的长度算
  const d = dot(a, b);
  if (d >= 0) return 2 * asin(Math.min(1, hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 2));
  return Math.PI - 2 * asin(Math.min(1, hypot(a[0] + b[0], a[1] + b[1], a[2] + b[2]) / 2));
};

/** bm_edge_calc_rotate_beauty__angle：负数 = 换过去两张三角的折角更小。 */
function rotateBeautyAngle(v1: V3, v2: V3, v3: V3, v4: V3): number {
  const a = normalTri(v2, v3, v4), b = normalTri(v2, v4, v1);
  const angle24 = angleNormalized(a.n, b.n);
  const c = normalTri(v1, v2, v3), d = normalTri(v1, v3, v4);
  if (c.l === 0 || d.l === 0) return FLT_MAX;
  return angleNormalized(c.n, d.n) - angle24;
}

/** is_quad_flip_v3：第 0 位 = 沿 1-3 对角线是凹的，第 1 位 = 沿 2-4。 */
function isQuadFlip(v1: V3, v2: V3, v3: V3, v4: V3): number {
  const d12 = sub(v1, v2), d23 = sub(v2, v3), d34 = sub(v3, v4), d41 = sub(v4, v1);
  let ret = 0;
  if (dot(cross(d12, d23), cross(d34, d41)) < 0) ret |= 1;
  if (dot(cross(d23, d34), cross(d41, d12)) < 0) ret |= 2;
  return ret;
}

/**
 * 四边形切成两张三角（BM_face_triangulate，四边形、BEAUTY）。三角形和别的面不动。交回切完的全部面（原来的行和新切出来的）。
 */
export function triangulateQuadsBeauty(A: EditMesh, faces: readonly number[]): number[] {
  const out: number[] = [];
  for (const f of faces) {
    if (!A.faceAlive(f)) continue;
    const ring = A.ringPoints(f);
    if (ring.length !== 4) { out.push(f); continue; }
    const [p0, p1, p2, p3] = ring.map((p) => at(A, p));
    // l_v1 = 第二个角，l_v2 = 第三个，l_v3 = 第四个，l_v4 = 第一个
    const flip = isQuadFlip(p1, p2, p3, p0);
    let split24: boolean;
    if (flip & 1) split24 = true;
    else if (flip & 2) split24 = false;
    else split24 = ring[1] === ring[3] ? false : rotateBeautyArea(p1, p2, p3, p0, false) > 0;   // BM_verts_calc_rotate_beauty：v1 == v3 = FLT_MAX
    const [a, b] = split24 ? [ring[0], ring[2]] : [ring[1], ring[3]];
    const r = A.splitFaces([{ face: f, a, b }]);
    out.push(f, ...r.faces);
  }
  return out;
}

/** 一条边两边的三角：交回 v1..v4（Blender 的命名：v2-v4 是这条边，v1、v3 是两边对着的点）；不是两张三角 = null。 */
function quadOf(A: MeshView, e: number): { v1: number; v2: number; v3: number; v4: number; fa: number; fb: number } | null {
  const [a, b] = A.edgePoints(e), fs = A.facesOnPair(a, b);
  if (fs.length !== 2 || fs[0] === fs[1]) return null;
  const [fa, fb] = [...fs].sort((x, y) => x - y);
  const ra = A.ringPoints(fa), rb = A.ringPoints(fb);
  if (ra.length !== 3 || rb.length !== 3) return null;
  // e->l = fa 上走这条边的角：v2 = 它的点，v4 = 下一个点，v1 = 上一个点；v3 = fb 上不在这条边上的点
  const i = ra.findIndex((p, k) => (p === a && ra[(k + 1) % 3] === b) || (p === b && ra[(k + 1) % 3] === a));
  if (i < 0) return null;
  const v2 = ra[i], v4 = ra[(i + 1) % 3], v1 = ra[(i + 2) % 3], v3 = rb.find((p) => p !== a && p !== b);
  if (v3 === undefined || v1 === v3) return null;   // BM_edge_rotate_check：两边对着的点不能是同一个
  return { v1, v2, v3, v4, fa, fb };
}

/**
 * 翻边整理（BM_mesh_beautify_fill，method = 角度）。只看两边都是 faces 里的三角形的边。
 * side 给了 = 只许翻成连着两边的（Blender 的 VERT_RESTRICT_TAG：新边两头的标记要不一样）。
 * 交回翻出来的新边和翻过的面。
 */
export function beautifyFill(A: EditMesh, faces: readonly number[], side: ReadonlyMap<number, boolean> | null): { readonly edges: number[]; readonly faces: number[] } {
  const marked = new Set(faces.filter((f) => A.faceAlive(f) && A.ringPoints(f).length === 3));
  const edgeSet = new Set<number>();
  for (const f of marked) for (const c of A.ringCorners(f)) { const e = A.cornerEdge(c); if (e >= 0) edgeSet.add(e); }
  const arr = [...edgeSet].sort((x, y) => x - y).filter((e) => { const q = quadOf(A, e); return q !== null && marked.has(q.fa) && marked.has(q.fb); });
  const idx = new Map<number, number>();
  arr.forEach((e, i) => idx.set(e, i));
  const states: (Set<string> | undefined)[] = new Array(arr.length);
  const key = (vp: readonly number[], fp: readonly number[]) => { const s = (x: readonly number[]) => [...x].sort((p, q) => p - q).join(","); return `${s(vp)}|${s(fp)}`; };
  const cost = (e: number): number => {
    const q = quadOf(A, e);
    if (!q) return FLT_MAX;
    if (side && (side.get(q.v1) ?? false) === (side.get(q.v3) ?? false)) return FLT_MAX;
    return rotateBeautyAngle(at(A, q.v1), at(A, q.v2), at(A, q.v3), at(A, q.v4));
  };
  const heap = new Map<number, number>();   // 序号 → 代价（只放 < 0 的）
  arr.forEach((e, i) => { const c = cost(e); if (c < 0) heap.set(i, c); });
  const newEdges = new Set<number>(), touched = new Set<number>();
  while (heap.size) {
    let bi = -1, bc = Infinity;
    for (const [i, c] of heap) if (c < bc || (c === bc && i < bi)) { bc = c; bi = i; }
    heap.delete(bi);
    const e = arr[bi], q = quadOf(A, e);
    if (!q || A.edgeRowsOfPair(q.v1, q.v3).length) continue;   // BM_EDGEROT_CHECK_EXISTS
    const kept = A.joinFaces([e])[0];
    const r = A.splitFaces([{ face: kept, a: q.v1, b: q.v3 }]);
    const ne = A.edgeRowsOfPair(q.v1, q.v3)[0];
    (states[bi] ??= new Set()).add(key([q.v1, q.v3], [q.v2, q.v4]));
    arr[bi] = ne; idx.delete(e); idx.set(ne, bi);
    newEdges.add(ne);
    const fs = [kept, ...r.faces];
    for (const f of fs) { marked.add(f); touched.add(f); }
    // bm_edge_update_beauty_cost：两张新三角上别的四条边重算
    for (const f of fs) for (const c of A.ringCorners(f)) {
      const e2 = A.cornerEdge(c);
      if (e2 === ne || e2 < 0) continue;
      const j = idx.get(e2);
      if (j === undefined) continue;
      heap.delete(j);
      const q2 = quadOf(A, e2);
      if (!q2) continue;
      if (states[j]?.has(key([q2.v1, q2.v3], [q2.v2, q2.v4]))) continue;   // 不翻回走过的样子
      const c2 = cost(e2);
      if (c2 < 0) heap.set(j, c2);
    }
  }
  return { edges: [...newEdges].filter((e) => A.edgeAlive(e)), faces: [...touched].filter((f) => A.faceAlive(f)) };
}

