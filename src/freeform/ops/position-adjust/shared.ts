// src/freeform/ops/position-adjust/shared.ts —— 位置调整（UX 表第 47 件）几条命令共用的：找环、拟合平面 / 直线、样条、按力度落点。
// created 2026-12-02 by Claude Opus 5.5（UX 表第 47 件第一轮：只做内核的命令）。
// 照 LoopTools（blender-addons 的 mesh_looptools.py）和 Blender 源码对拍；和它们不一样的地方在每个函数头上写明。
// 位置调整只挪点：不加行、不删行、不改拓扑。读几何只经 MeshView，写只经 EditMesh.movePoints。
import type { EditMesh, MeshView } from "../../kernel/edit-mesh.ts";
import { acos, hypot } from "../../../utilities/exact-math/index.ts";

export type V3 = [number, number, number];
/** 一串点：closed = 首尾连着（LoopTools 的 circular）。 */
export interface Chain { readonly points: number[]; readonly closed: boolean }
/** 一个位置调整算出来的结果：每个点挪到哪（米）。 */
export type Moves = Map<number, V3>;

export const sub = (a: readonly number[], b: readonly number[]): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: readonly number[], b: readonly number[]): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale = (a: readonly number[], s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: readonly number[], b: readonly number[]): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: readonly number[], b: readonly number[]): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: readonly number[]): number => hypot(a[0], a[1], a[2]);
export const lerp = (a: readonly number[], b: readonly number[], t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const unit = (a: readonly number[]): V3 => { const l = len(a); return l > 0 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0]; };
export const at = (m: MeshView, p: number): V3 => { const q = m.pointAt(p); return [q[0], q[1], q[2]]; };
export function centroid(m: MeshView, ps: readonly number[]): V3 {
  const c: V3 = [0, 0, 0];
  for (const p of ps) { const q = m.pointAt(p); c[0] += q[0]; c[1] += q[1]; c[2] += q[2]; }
  return scale(c, 1 / Math.max(1, ps.length));
}

// ───────────── 找环 ─────────────

/** 点 → 和它连着的点（只看给的这些边；照边给的先后）。LoopTools 的 dict_vert_verts。 */
function neighbours(m: MeshView, edges: readonly number[]): Map<number, number[]> {
  const nb = new Map<number, number[]>();
  const push = (a: number, b: number) => { const l = nb.get(a); if (l) l.push(b); else nb.set(a, [b]); };
  for (const e of edges) { const [a, b] = m.edgePoints(e); push(a, b); push(b, a); }
  return nb;
}

/** 给的边连成一串一串（LoopTools 的 get_connected_selections，照原样搬：从还剩连接的第一个点起往一头长，长不动了掉头往另一头长；
 *  首尾之间还有一条没用过的边 = 闭合）。有分叉时和 LoopTools 一样贪心地走，分出去的那一截另成一串。
 *  起点：LoopTools 取字典里的第一个点（边给的先后）；这里同样照边给的先后。 */
export function chainsOfEdges(m: MeshView, edges: readonly number[]): Chain[] {
  const vv = neighbours(m, edges), out: Chain[] = [];
  const unlink = (a: number, b: number) => {
    const la = vv.get(a); if (la) { const i = la.indexOf(b); if (i >= 0) la.splice(i, 1); if (!la.length) vv.delete(a); }
  };
  while (vv.size) {
    const loop = [vv.keys().next().value as number];
    let flipped = false;
    for (;;) {
      const last = loop[loop.length - 1], next = vv.get(last)?.find((x) => !loop.includes(x));
      if (next === undefined) { if (flipped) break; loop.reverse(); flipped = true; continue; }
      unlink(last, next); unlink(next, last);
      loop.push(next);
    }
    let closed = false;
    if (loop.length > 2 && vv.get(loop[0])?.includes(loop[loop.length - 1])) { unlink(loop[0], loop[loop.length - 1]); unlink(loop[loop.length - 1], loop[0]); closed = true; }
    // 只剩自己的点（一条边两头都已经在别的串里用过）：LoopTools 也会出一个一个点的「串」，交给检查那一步丢掉
    out.push({ points: loop, closed });
  }
  return out;
}

/** 给的点按给的边分成连着的几块（LoopTools 的 flatten_get_input）：一条边都没给 = 所有点一块。只连在给的边上、不在给的点里的点不算进来。 */
export function groupsByEdges(m: MeshView, points: readonly number[], edges: readonly number[]): number[][] {
  if (!edges.length) return points.length ? [[...points]] : [];
  const vv = neighbours(m, edges), left = new Set(points), out: number[][] = [];
  for (const p0 of points) {
    if (!left.has(p0)) continue;
    left.delete(p0);
    const g = [p0], todo = [...(vv.get(p0) ?? [])];
    while (todo.length) {
      const q = todo.shift()!;
      if (!left.has(q)) continue;
      left.delete(q); g.push(q);
      todo.push(...(vv.get(q) ?? []));
    }
    out.push(g);
  }
  return out;
}

/** LoopTools 的 check_loops：至少三个点、不是所有点叠在同一处（相邻两个点之间有一段长过 1e-6 米）。 */
export function usableChain(m: MeshView, c: Chain): boolean {
  if (c.points.length < 3) return false;
  for (let i = 0; i + 1 < c.points.length; i++) if (len(sub(at(m, c.points[i]), at(m, c.points[i + 1]))) > 1e-6) return true;
  return false;
}

// ───────────── 拟合 ─────────────

/** 对称 3×3 矩阵的特征分解（Jacobi 转）：交回特征值从小到大、对应的单位特征向量。 */
export function symEigen3(a: readonly number[][]): { values: number[]; vectors: V3[] } {
  const A = a.map((r) => [...r]), V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 50; sweep++) {
    const off = A[0][1] * A[0][1] + A[0][2] * A[0][2] + A[1][2] * A[1][2];
    if (off < 1e-30 * (A[0][0] * A[0][0] + A[1][1] * A[1][1] + A[2][2] * A[2][2] + 1e-300)) break;
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]] as const) {
      if (Math.abs(A[p][q]) < 1e-300) continue;
      const th = (A[q][q] - A[p][p]) / (2 * A[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < 3; k++) { const akp = A[k][p], akq = A[k][q]; A[k][p] = c * akp - s * akq; A[k][q] = s * akp + c * akq; }
      for (let k = 0; k < 3; k++) { const apk = A[p][k], aqk = A[q][k]; A[p][k] = c * apk - s * aqk; A[q][k] = s * apk + c * aqk; }
      for (let k = 0; k < 3; k++) { const vkp = V[k][p], vkq = V[k][q]; V[k][p] = c * vkp - s * vkq; V[k][q] = s * vkp + c * vkq; }
    }
  }
  const idx = [0, 1, 2].sort((i, j) => A[i][i] - A[j][j]);
  return { values: idx.map((i) => A[i][i]), vectors: idx.map((i) => unit([V[0][i], V[1][i], V[2][i]])) };
}
function covariance(ps: readonly V3[], c: V3): number[][] {
  const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const p of ps) { const d = sub(p, c); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) M[i][j] += d[i] * d[j]; }
  return M;
}
/** 最贴的平面（LoopTools calculate_plane 的 best_fit）：过重心，法向 = 协方差最小的特征值的特征向量。
 *  和 LoopTools 不一样：LoopTools 用逆矩阵的幂迭代求同一个向量，协方差刚好奇异（点已经在一个和坐标轴对齐的平面上）时退到一根坐标轴；
 *  这里直接做特征分解，奇异时照样交回那个平面的法向。 */
export function bestFitPlane(ps: readonly V3[]): { center: V3; normal: V3 } {
  const c: V3 = [0, 0, 0];
  for (const p of ps) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }
  const center = scale(c, 1 / Math.max(1, ps.length));
  return { center, normal: symEigen3(covariance(ps, center)).vectors[0] };
}
/** 最贴的直线：过重心，方向 = 协方差最大的特征值的特征向量（S X 0 S Y 0 的「自己找方向」版本；LoopTools 没有）。 */
export function bestFitLine(ps: readonly V3[]): { center: V3; direction: V3 } {
  const c: V3 = [0, 0, 0];
  for (const p of ps) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }
  const center = scale(c, 1 / Math.max(1, ps.length));
  return { center, direction: symEigen3(covariance(ps, center)).vectors[2] };
}

/** 面的法向：一圈点的 Newell 法向归一（和 src/freeform/kernel/face-geometry.ts 的 faceNormal 同一个算法；算法文件只许读接口，照 subdivide-edges.ts 在这里另写一份）。面积是零 = [0, 0, 0]。 */
export function faceNormal(m: MeshView, f: number): V3 {
  const r = m.ringPoints(f).map((p) => m.pointAt(p)), n: V3 = [0, 0, 0];
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return unit(n);
}
/** 点的法向（Blender 的点法向：连着的面的法向按这张面在这个点上的角度加权，再归一）。没有面 = [0, 0, 0]。 */
export function pointNormal(m: MeshView, p: number): V3 {
  const n: V3 = [0, 0, 0];
  for (const f of m.facesOfPoint(p)) {
    const ring = m.ringPoints(f), i = ring.indexOf(p);
    if (i < 0) continue;
    const P = at(m, p), a = unit(sub(at(m, ring[(i + ring.length - 1) % ring.length]), P)), b = unit(sub(at(m, ring[(i + 1) % ring.length]), P));
    const w = acos(Math.max(-1, Math.min(1, dot(a, b)))), fn = faceNormal(m, f);
    n[0] += fn[0] * w; n[1] += fn[1] * w; n[2] += fn[2] * w;
  }
  return unit(n);
}

// ───────────── 样条（LoopTools calculate_cubic_splines / calculate_linear_splines，照原样搬） ─────────────

/** 一段：cubic = 每个坐标 [a, b, c, d, t0]（a + b s + c s² + d s³，s = t − t0）；linear = 起点、差、t0、tΔ。 */
export type Spline = { readonly kind: "cubic"; readonly co: readonly (readonly number[])[] } | { readonly kind: "linear"; readonly a: V3; readonly d: V3; readonly t: number; readonly u: number };

/** 一条样条：一段一段，和取段用的参数表（闭合的三次样条两头各借了四个点，参数表也跟着加长；LoopTools 里调用的人手上的 tknots 被就地改长了，这里照样交回加长后的那一份）。 */
export interface SplineSet { readonly segs: readonly Spline[]; readonly tknots: readonly number[] }
/** 过这些结点、参数为 tknots 的样条，一段一个。首尾是同一个点 = 闭合（LoopTools 的 hack：两头各借四个点再算）。少于两个结点 = 没有段。 */
export function splines(kind: "cubic" | "linear", pos: (p: number) => V3, tknots0: readonly number[], knots0: readonly number[]): SplineSet {
  if (kind === "linear") {
    const out: Spline[] = [];
    for (let i = 0; i + 1 < knots0.length; i++) { const a = pos(knots0[i]); out.push({ kind: "linear", a, d: sub(pos(knots0[i + 1]), a), t: tknots0[i], u: tknots0[i + 1] - tknots0[i] }); }
    return { segs: out, tknots: tknots0 };
  }
  const knots = [...knots0], tknots = [...tknots0];
  const circular = knots.length > 1 && knots[0] === knots[knots.length - 1];
  if (circular) {   // LoopTools 的 hack：Python 的负下标照样搬
    const L = knots.length, ix = (i: number) => ((i % L) + L) % L;
    const k1: number[] = [];
    for (let k = -1; k > -5; k--) { let kk = k; if (kk - 1 < -L) kk += L; k1.push(knots[ix(kk - 1)]); }
    const k2: number[] = [];
    for (let k = 0; k < 4; k++) { let kk = k; if (kk + 1 > L - 1) kk -= L; k2.push(knots[ix(kk + 1)]); }
    const T = tknots.length, tx = (i: number) => ((i % T) + T) % T;
    const t1: number[] = []; let tot1 = 0;
    for (let t = -1; t > -5; t--) { let tt = t; if (tt - 1 < -T) tt += T; tot1 += tknots[tx(tt)] - tknots[tx(tt - 1)]; t1.push(tknots[0] - tot1); }
    const t2: number[] = []; let tot2 = 0;
    for (let t = 0; t < 4; t++) { let tt = t; if (tt + 1 > T - 1) tt -= T; tot2 += tknots[tx(tt + 1)] - tknots[tx(tt)]; t2.push(tknots[T - 1] + tot2); }
    for (const k of k1) knots.unshift(k);
    knots.push(...k2);
    for (const t of t1) tknots.unshift(t);
    tknots.push(...t2);
  }
  const n = knots.length;
  if (n < 2) return { segs: [], tknots };
  const x = tknots, locs = knots.map(pos), per: number[][][] = [];
  for (let j = 0; j < 3; j++) {
    const a = locs.map((l) => l[j]), h: number[] = [];
    for (let i = 0; i < n - 1; i++) h.push(x[i + 1] - x[i] === 0 ? 1e-8 : x[i + 1] - x[i]);
    const q = [0];
    for (let i = 1; i < n - 1; i++) q.push((3 / h[i]) * (a[i + 1] - a[i]) - (3 / h[i - 1]) * (a[i] - a[i - 1]));
    const l = [1], u = [0], z = [0];
    for (let i = 1; i < n - 1; i++) {
      let li = 2 * (x[i + 1] - x[i - 1]) - h[i - 1] * u[i - 1];
      if (li === 0) li = 1e-8;
      l.push(li); u.push(h[i] / li); z.push((q[i] - h[i - 1] * z[i - 1]) / li);
    }
    l.push(1); z.push(0);
    const b = new Array<number>(n - 1), c = new Array<number>(n).fill(0), d = new Array<number>(n - 1);
    for (let i = n - 2; i >= 0; i--) {
      c[i] = z[i] - u[i] * c[i + 1];
      b[i] = (a[i + 1] - a[i]) / h[i] - (h[i] * (c[i + 1] + 2 * c[i])) / 3;
      d[i] = (c[i + 1] - c[i]) / (3 * h[i]);
    }
    per.push(Array.from({ length: n - 1 }, (_, i) => [a[i], b[i], c[i], d[i], x[i]]));
  }
  const out: Spline[] = [];
  for (let i = 0; i < n - 1; i++) out.push({ kind: "cubic", co: [per[0][i], per[1][i], per[2][i]] });
  return { segs: out, tknots };
}

/** 参数 m 落在哪一段（LoopTools 的写法：正好是某个结点 = 那一段；不然插进去排序后的前一段；夹在 [0, 段数 − 1]）。 */
function segmentOf(tknots: readonly number[], m: number, count: number): number {
  let n = tknots.indexOf(m);
  if (n < 0) { const t = [...tknots, m].sort((p, q) => p - q); n = t.indexOf(m) - 1; }
  return Math.max(0, Math.min(count - 1, n));
}
/** 样条在参数 m 处的位置。 */
export function evalSpline(sp: SplineSet, m: number): V3 {
  const s = sp.segs[segmentOf(sp.tknots, m, sp.segs.length)];
  if (s.kind === "linear") { const u = s.u === 0 ? 1e-8 : s.u; return add(scale(s.d, (m - s.t) / u), s.a); }
  return s.co.map(([a, b, c, d, t]) => { const k = m - t; return a + b * k + c * k * k + d * k * k * k; }) as V3;
}

// ───────────── 落点 ─────────────

/** 照力度把点挪过去（LoopTools 的 move_verts：新 = 算出来的 × 力度 + 原来的 ×（1 − 力度）；力度 0–1）。
 *  只写真的会变的点（存的时候按微米记：换成微米后三个数都和原来一样的不写），交回写了几个点。 */
export function applyMoves(m: EditMesh, moves: Moves, influence = 1): number {
  const rows: number[] = [], out: number[] = [];
  for (const p of [...moves.keys()].sort((a, b) => a - b)) {
    const old = m.pointAt(p), to = moves.get(p)!, nw = influence === 1 ? to : lerp(old, to, influence);
    if (!nw.every(Number.isFinite)) continue;
    if (nw.every((v, i) => Math.round(v * 1e6) === Math.round(old[i] * 1e6))) continue;
    rows.push(p); out.push(nw[0], nw[1], nw[2]);
  }
  if (rows.length) m.movePoints(rows, out);
  return rows.length;
}

/** 一个位置调整做完的交代：挪了几个点、跳过了几块（点太少、叠在一起、成不了圆……）。 */
export interface AdjustResult { readonly moved: number; readonly skipped: number }
