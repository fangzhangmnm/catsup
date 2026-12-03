// src/freeform/ops/edge-loops.ts —— 边环：从一批边里找出一串一串的点（开的、闭的），算中心、法向，翻过来，几圈排先后，补点补到一样长。
//   桥接（./bridge.ts）、沿一圈边细分（./subdivide-edgering.ts）、放样（./loft.ts）用。算法只对着接口（../kernel/edit-mesh.ts）写。
// created 2026-12-03 by Claude Opus 5.5（user 12-03「我们做blender的桥接和一个成熟的nurbs放样，桥接的时候多圈也和blender本体对齐。做」）。
// 照 Blender 4.5.0 的 source/blender/bmesh/intern/bmesh_edgeloop.cc 一个函数一个函数搬，函数名后面注 Blender 原名；源码拷在
//   ~/jupyter/third-party/blender-source/bridge-loft/。
// 和 Blender 不一样的地方：
//   · Blender 用 float，这里用 double；长度从数学小库拿（hypot）。
//   · 找边环时绕着一个点的边的先后：Blender 是盘的先后，这里是 edgesOfPoint 的先后。只在分叉时有关，分叉的那一串 Blender 整串不要，这里也整串不要，所以结果一样。
//   · 法向归一不了（Newell 长度 < 1e-10）：Blender 把 z 设成 1（另外两个分量注释说是 0，长度大于 1e-35 时其实留着归一后的值）；这里直接给 (0, 0, 1)。
//   · 只搬了补点里 split = false 那一种（桥接用的）：补的是同一个点重复，不切边。
import type { MeshView } from "../kernel/edit-mesh.ts";
import { add, at, cross, dot, len, scale, sub, type V3 } from "./position-adjust/shared.ts";

/** 一圈边环（BMEdgeLoopStore）：点照先后；闭的 = 最后一个点和第一个点之间也有边。co、no 由下面的函数算，没算之前是 0。 */
export interface EdgeLoop {
  verts: number[];
  closed: boolean;
  co: V3;
  no: V3;
}

const EDGELOOP_EPS = 1e-10;

/** 一个点上、被标着的边里，不通到 prev 的那些：交回条数和最后一条（bm_vert_other_tag）。 */
function otherTagged(A: MeshView, tagged: Set<number>, v: number, prev: number): { count: number; edge: number } {
  let count = 0, edge = -1;
  for (const e of A.edgesOfPoint(v)) {
    if (!tagged.has(e)) continue;
    const [a, b] = A.edgePoints(e), other = a === v ? b : a;
    if (other !== prev) { edge = e; count++; }
  }
  return { count, edge };
}

/** 从 v 起沿着标着的边一直走（bm_loop_build）。dir = 1 往头上加，−1 往尾上加。走到分叉 = false（这一串不要）。 */
function build(A: MeshView, tagged: Set<number>, tagV: Set<number>, loop: EdgeLoop, prev0: number, v0: number, dir: 1 | -1): boolean {
  let prev = prev0, v: number | null = v0;
  const first = v0;
  if (!tagV.has(v0)) return true;
  while (v !== null) {
    if (dir === 1) loop.verts.unshift(v); else loop.verts.push(v);
    tagV.delete(v);
    const { count, edge } = otherTagged(A, tagged, v, prev);
    let next: number | null;
    if (count === 1) {
      const [a, b] = A.edgePoints(edge);
      next = a === v ? b : a;
      tagged.delete(edge);
      if (next === first) { loop.closed = true; next = null; }
    } else if (count === 0) next = null;
    else return false;
    prev = v; v = next;
  }
  return true;
}

/** 从给的边里找边环（BM_mesh_edgeloops_find）。edges 照行号升序给（Blender 照网格里边的先后）。分叉的那一串整串不要；只有一个点的不要。 */
export function findEdgeLoops(A: MeshView, edges: readonly number[]): EdgeLoop[] {
  const tagged = new Set<number>(), tagV = new Set<number>(), order: number[] = [];
  for (const e of edges) {
    if (!A.edgeAlive(e) || tagged.has(e)) continue;
    tagged.add(e); order.push(e);
    const [a, b] = A.edgePoints(e);
    tagV.add(a); tagV.add(b);
  }
  const out: EdgeLoop[] = [];
  for (const e of order) {
    if (!tagged.has(e)) continue;
    const [v1, v2] = A.edgePoints(e);
    const loop: EdgeLoop = { verts: [], closed: false, co: [0, 0, 0], no: [0, 0, 0] };
    if (build(A, tagged, tagV, loop, v1, v2, 1) && build(A, tagged, tagV, loop, v2, v1, -1) && loop.verts.length > 1) out.push(loop);
  }
  return out;
}

/** 中心（BM_edgeloop_calc_center）：每个点按它前后两条边（当成一圈，开的也接上首尾）的长度加权。 */
export function calcCenter(A: MeshView, L: EdgeLoop): void {
  const P = L.verts.map((v) => at(A, v)), n = P.length;
  let co: V3 = [0, 0, 0], totw = 0;
  let wPrev = len(sub(P[n - 2 < 0 ? 0 : n - 2], P[n - 1]));
  // 照 Blender 的走法：curr 从最后一个起，接着第一个、第二个……到倒数第二个
  for (let k = 0; k < n; k++) {
    const ci = (n - 1 + k) % n, ni = (ci + 1) % n;
    const wCurr = len(sub(P[ci], P[ni])), w = wCurr + wPrev;
    co = add(co, scale(P[ci], w));
    totw += w;
    wPrev = wCurr;
  }
  L.co = totw !== 0 ? scale(co, 1 / totw) : co;
}

const normalizeInPlace = (v: V3): number => { const l = len(v); if (l > 1e-35) { v[0] /= l; v[1] /= l; v[2] /= l; } else { v[0] = v[1] = v[2] = 0; } return l; };

/** 法向，Newell（BM_edgeloop_calc_normal）；当成一圈。归一不了 = (0, 0, 1)、交回 false。 */
export function calcNormal(A: MeshView, L: EdgeLoop): boolean {
  const P = L.verts.map((v) => at(A, v)), n = P.length, no: V3 = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const p = P[(i + n - 1) % n], c = P[i];   // add_newell_cross_v3_v3v3(no, prev, curr)
    no[0] += (p[1] - c[1]) * (p[2] + c[2]);
    no[1] += (p[2] - c[2]) * (p[0] + c[0]);
    no[2] += (p[0] - c[0]) * (p[1] + c[1]);
  }
  if (normalizeInPlace(no) < EDGELOOP_EPS) { L.no = [0, 0, 1]; return false; }
  L.no = no;
  return true;
}

/** 对着一个方向算的法向（BM_edgeloop_calc_normal_aligned）：每条边 dir，加上 dir ×（align × dir）。 */
export function calcNormalAligned(A: MeshView, L: EdgeLoop, align: readonly number[]): boolean {
  const P = L.verts.map((v) => at(A, v)), n = P.length, no: V3 = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const dir = sub(P[i], P[(i + n - 1) % n]);
    const c = cross(dir, cross(align, dir));
    no[0] += c[0]; no[1] += c[1]; no[2] += c[2];
  }
  if (normalizeInPlace(no) < EDGELOOP_EPS) { L.no = [0, 0, 1]; return false; }
  L.no = no;
  return true;
}

/** 翻过来（BM_edgeloop_flip）：法向取反、点倒过来。 */
export function flipLoop(L: EdgeLoop): void {
  L.no = [-L.no[0], -L.no[1], -L.no[2]];
  L.verts.reverse();
}

/** 抄一份（BM_edgeloop_copy）。 */
export const copyLoop = (L: EdgeLoop): EdgeLoop => ({ verts: [...L.verts], closed: L.closed, co: [...L.co] as V3, no: [...L.no] as V3 });

/** 几圈排先后（BM_mesh_edgeloops_calc_order）：先取离所有中心的平均最远的那一圈，之后每次取离上一圈最近的。
 *  useNormals = 距离再乘上「两圈有多不对着」（成对桥接用）。要先算好中心（和 useNormals 时的法向）。交回新的先后。 */
export function calcOrder(loops: readonly EdgeLoop[], useNormals: boolean): EdgeLoop[] {
  const rest = [...loops], out: EdgeLoop[] = [];
  let cent: V3 = [0, 0, 0];
  for (const L of rest) cent = add(cent, L.co);
  cent = scale(cent, 1 / rest.length);
  const d2 = (a: readonly number[], b: readonly number[]) => { const d = sub(a, b); return dot(d, d); };
  let best = 0, bestLen = -1;
  rest.forEach((L, i) => { const l = d2(cent, L.co); if (l > bestLen) { bestLen = l; best = i; } });
  out.push(rest.splice(best, 1)[0]);
  while (rest.length) {
    const last = out[out.length - 1];
    let bi = 0, bl = Infinity;
    rest.forEach((L, i) => {
      let l: number;
      if (useNormals) {
        const dir = sub(last.co, L.co), dl = len(dir);
        const u: V3 = dl > 1e-35 ? scale(dir, 1 / dl) : [0, 0, 0];
        l = dl * ((1 - Math.abs(dot(u, last.no))) + (1 - Math.abs(dot(u, L.no))));
      } else l = d2(last.co, L.co);
      if (l < bl) { bl = l; bi = i; }
    });
    out.push(rest.splice(bi, 1)[0]);
  }
  return out;
}

/** divide_floor_i。 */
const divFloor = (a: number, b: number): number => Math.floor(a / b);

/** 补点补到 target 个（BM_edgeloop_expand，split = false）：同一个点重复。先整串翻倍到超过一半，再照 BLI_FOREACH_SPARSE_RANGE 撒匀了补。 */
export function expandLoop(L: EdgeLoop, target: number): void {
  let v = L.verts;
  while (v.length * 2 < target) { const w: number[] = []; for (const x of v) w.push(x, x); v = w; }
  if (v.length < target) {
    const src = v.length, dst = target - v.length, pick = new Set<number>();
    // BLI_FOREACH_SPARSE_RANGE(src, dst, i)
    let error = 2 * dst - src, i = 0;
    for (;;) {
      const delta = divFloor(error, 2 * dst);
      i -= delta;
      if (!(i < src)) break;
      pick.add(i);
      error -= delta * 2 * dst + 2 * src;
    }
    const w: number[] = [];
    v.forEach((x, k) => { w.push(x); if (pick.has(k)) w.push(x); });
    v = w;
  }
  L.verts = v;
}

/** 这一圈的边（BM_edgeloop_edges_get）：相邻两点之间那一行；闭的再加首尾那一条。同一个点重复的那一格跳过。 */
export function loopEdges(A: MeshView, L: EdgeLoop): number[] {
  const out: number[] = [], n = L.verts.length;
  const pair = (a: number, b: number) => { if (a === b) return; const e = A.edgeRowsOfPair(a, b)[0]; if (e !== undefined) out.push(e); };
  for (let i = 0; i + 1 < n; i++) pair(L.verts[i], L.verts[i + 1]);
  if (L.closed && n > 2) pair(L.verts[n - 1], L.verts[0]);
  return out;
}
