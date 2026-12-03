// src/freeform/ops/position-adjust/laplacian.ts —— 拉普拉斯光滑。照 Blender bmo_smooth_laplacian.cc（隐式的余切权重拉普拉斯：解一个方程组，
//   每个给的点 = 原来的位置 + lambda × 「一圈邻点按余切加权的平均 − 自己」；挨着没给的面、在网格的边上的点按 lambda_border 只顺着边光滑）。
// created 2026-12-02 by Claude Opus 5.5（UX 表第 47 件第一轮）。
// 「给的面」= 一圈点都给了的面，「给的边」= 两头都给了的边（Blender 选中的冲刷：选点时面和边跟着选上）。
// 和 Blender 不一样：
//   ① 方程只列给的点那几行。Blender 的最小二乘器里没给的点也各占一行，网格开口处有一头没给的边会往那一行里写一格、右边是 0，
//      等于把给的点往原点拉一下（看上去是 Blender 的毛病）；这里不列那几行，方程是方的，直接解。
//   ② 解法：Blender 用 Eigen 的最小二乘；这里用带 Jacobi 预条件的 BiCGSTAB（方的、可逆时解是同一个）。解不出来 = 一个点都不动、交回 solved = false。
// 照搬的（看上去别扭，但就是 Blender 的样子）：面积小于 1e-5 平方米的角、短于 1e-5 米的开口边让那个点不动（Blender 的 min_area 拿面积的门槛比长度）；
//   网格开口上两头都给了的边不算（只有一头没给的开口边参与）；解出来的边长变成原来的 0.15 倍以下或 1.8 倍以上，两头都不动；
//   保体积 = 整个网格的体积前后比开三次方，给的点绕原点（这份几何自己的原点）缩放。
import type { EditMesh, MeshView } from "../../kernel/edit-mesh.ts";
import { cbrt } from "../../../utilities/exact-math/index.ts";
import { at, cross, dot, len, sub, type AdjustResult, type V3, applyMoves, type Moves } from "./shared.ts";

const MIN_AREA = 0.00001;
const MAX_EDGE = 1.8, MIN_EDGE = 0.15;

export interface LaplacianOptions {
  readonly repeat: number;
  readonly lambdaFactor: number;
  readonly lambdaBorder: number;
  readonly axes: readonly [boolean, boolean, boolean];
  readonly preserveVolume: boolean;
}

const triArea = (a: V3, b: V3, c: V3) => len(cross(sub(b, a), sub(c, a))) / 2;
/** Blender cotangent_tri_weight_v3(v1, v2, v3)：v1 处的角的余切；退化 = 0。 */
function cot(v1: V3, v2: V3, v3: V3): number {
  const a = sub(v2, v1), b = sub(v3, v1), c = len(cross(a, b));
  return c > 1.1920929e-7 ? dot(a, b) / c : 0;
}

/** 整个网格的体积（Blender BM_mesh_calc_volume(bm, false)：每张面扇形切成三角形，和原点围成的四面体的有向体积加起来，取绝对值）。 */
function volume(m: MeshView, faces: readonly number[]): number {
  let v = 0;
  for (const f of faces) {
    const r = m.ringPoints(f).map((p) => at(m, p));
    for (let i = 1; i + 1 < r.length; i++) v += dot(r[0], cross(r[i], r[i + 1])) / 6;
  }
  return Math.abs(v);
}

/** 稀疏的行：列 → 值。 */
type Row = Map<number, number>;
/** BiCGSTAB（Jacobi 预条件）：A x = b，A 是 n 行的稀疏矩阵。收敛 = 交回 x，不然 null。 */
function bicgstab(A: readonly Row[], b: Float64Array, x0: Float64Array): Float64Array | null {
  const n = b.length, diag = new Float64Array(n);
  for (let i = 0; i < n; i++) diag[i] = A[i].get(i) || 1;
  const mul = (v: Float64Array, out: Float64Array) => { for (let i = 0; i < n; i++) { let s = 0; for (const [j, a] of A[i]) s += a * v[j]; out[i] = s; } };
  const pre = (v: Float64Array, out: Float64Array) => { for (let i = 0; i < n; i++) out[i] = v[i] / diag[i]; };
  const d = (u: Float64Array, v: Float64Array) => { let s = 0; for (let i = 0; i < n; i++) s += u[i] * v[i]; return s; };
  const x = Float64Array.from(x0), r = new Float64Array(n), t = new Float64Array(n);
  mul(x, t);
  for (let i = 0; i < n; i++) r[i] = b[i] - t[i];
  const r0 = Float64Array.from(r), p = new Float64Array(n), v = new Float64Array(n), s = new Float64Array(n), y = new Float64Array(n), z = new Float64Array(n);
  const bn = Math.sqrt(d(b, b)) || 1;
  let rho = 1, alpha = 1, omega = 1;
  for (let it = 0; it < 2000; it++) {
    if (Math.sqrt(d(r, r)) <= 1e-12 * bn) return x;
    const rho1 = d(r0, r);
    if (rho1 === 0 || omega === 0) return null;
    const beta = (rho1 / rho) * (alpha / omega);
    for (let i = 0; i < n; i++) p[i] = r[i] + beta * (p[i] - omega * v[i]);
    pre(p, y); mul(y, v);
    const r0v = d(r0, v);
    if (r0v === 0) return null;
    alpha = rho1 / r0v;
    for (let i = 0; i < n; i++) s[i] = r[i] - alpha * v[i];
    if (Math.sqrt(d(s, s)) <= 1e-12 * bn) { for (let i = 0; i < n; i++) x[i] += alpha * y[i]; return x; }
    pre(s, z); mul(z, t);
    const tt = d(t, t);
    omega = tt === 0 ? 0 : d(t, s) / tt;
    for (let i = 0; i < n; i++) { x[i] += alpha * y[i] + omega * z[i]; r[i] = s[i] - omega * t[i]; }
    rho = rho1;
    if (!x.every(Number.isFinite)) return null;
  }
  return Math.sqrt(d(r, r)) <= 1e-8 * bn ? x : null;
}

/** 做一遍（Blender 的一次 smooth_laplacian_vert）。交回解出来没有、挪了几个点。 */
function once(m: EditMesh, points: readonly number[], allFaces: readonly number[], o: LaplacianOptions): { solved: boolean; moved: number } {
  const sel = new Set(points), idx = new Map(points.map((p, i) => [p, i] as [number, number])), n = points.length;
  // 碰到给的点的边、面（别的边、面对这几行没有贡献）
  const edgeSet = new Set<number>(), faceSet = new Set<number>();
  for (const p of points) { for (const e of m.edgesOfPoint(p)) edgeSet.add(e); for (const f of m.facesOfPoint(p)) faceSet.add(f); }
  const edges = [...edgeSet].sort((a, b) => a - b), faces = [...faceSet].sort((a, b) => a - b);
  const faceSel = (f: number) => m.ringPoints(f).every((p) => sel.has(p));
  const edgeSel = (e: number) => { const [a, b] = m.edgePoints(e); return sel.has(a) && sel.has(b); };
  const boundaryEdge = (e: number) => { const [a, b] = m.edgePoints(e); return m.facesOnPair(a, b).length === 1; };
  const vertBoundary = (p: number) => m.edgesOfPoint(p).some(boundaryEdge) || m.facesOfPoint(p).some((f) => !faceSel(f));
  const zerola = new Set<number>(), ringArea = new Map<number, number>(), vlen = new Map<number, number>(), vw = new Map<number, number>(), ew = new Map<number, number>();
  const acc = (mp: Map<number, number>, k: number, v: number) => mp.set(k, (mp.get(k) ?? 0) + v);
  // init_laplacian_matrix
  for (const e of edges) {
    if (edgeSel(e) || !boundaryEdge(e)) continue;
    const [a, b] = m.edgePoints(e), w = len(sub(at(m, a), at(m, b)));
    if (w > MIN_AREA) { ew.set(e, 1 / w); acc(vlen, a, 1 / w); acc(vlen, b, 1 / w); } else { zerola.add(a); zerola.add(b); }
  }
  const fw = new Map<number, [number, number, number][]>();   // 面 → 每个角的三个余切权重
  for (const f of faces) {
    if (!faceSel(f)) continue;
    const r = m.ringPoints(f), k = r.length, ws: [number, number, number][] = [];
    for (let i = 0; i < k; i++) {
      const vp = r[(i + k - 1) % k], vc = r[i], vn = r[(i + 1) % k], cp = at(m, vp), cc = at(m, vc), cn = at(m, vn);
      const area = triArea(cp, cc, cn);
      if (area < MIN_AREA) zerola.add(vc);
      acc(ringArea, vp, area); acc(ringArea, vc, area); acc(ringArea, vn, area);
      const w1 = cot(cc, cn, cp) / 2, w2 = cot(cn, cp, cc) / 2, w3 = cot(cp, cc, cn) / 2;
      ws.push([w1, w2, w3]);
      acc(vw, vp, w1 + w2); acc(vw, vc, w2 + w3); acc(vw, vn, w1 + w3);
    }
    fw.set(f, ws);
  }
  // 对角、右边
  const A: Row[] = Array.from({ length: n }, () => new Map()), B = [0, 1, 2].map(() => new Float64Array(n)), X0 = [0, 1, 2].map(() => new Float64Array(n));
  const put = (row: number, col: number, v: number) => {   // 列是没给的点 = 固定的数，挪到右边
    const i = idx.get(row);
    if (i === undefined) return;   // 没给的点那一行不列（见头注释 ①）
    const j = idx.get(col);
    if (j !== undefined) { A[i].set(j, (A[i].get(j) ?? 0) + v); return; }
    const c = m.pointAt(col);
    for (let a = 0; a < 3; a++) B[a][i] -= v * c[a];
  };
  const isBoundary = new Map(points.map((p) => [p, vertBoundary(p)] as [number, boolean]));
  for (const p of points) {
    const i = idx.get(p)!, c = m.pointAt(p);
    for (let a = 0; a < 3; a++) { B[a][i] += c[a]; X0[a][i] = c[a]; }
    const ra = ringArea.get(p) ?? 0;
    if (!zerola.has(p) && ra !== 0) {
      const w = (vw.get(p) ?? 0) * ra;
      vw.set(p, w === 0 ? 0 : -o.lambdaFactor / (4 * w));
      const wl = vlen.get(p) ?? 0;
      vlen.set(p, wl === 0 ? 0 : (-o.lambdaBorder * 2) / wl);
      put(p, p, isBoundary.get(p) ? 1 + o.lambdaBorder * 2 : 1 + o.lambdaFactor / (4 * ra));
    } else put(p, p, 1);
  }
  // fill_laplacian_matrix
  const ok = (p: number) => sel.has(p) && !zerola.has(p) && !isBoundary.get(p);   // 没给的点那一行不列，ok 只对给的点有意义
  for (const f of faces) {
    const ws = fw.get(f);
    if (!ws) continue;
    const r = m.ringPoints(f), k = r.length;
    for (let i = 0; i < k; i++) {
      const vp = r[(i + k - 1) % k], vc = r[i], vn = r[(i + 1) % k], [w0, w1, w2] = ws[i];
      if (ok(vp)) { put(vp, vc, w1 * vw.get(vp)!); put(vp, vn, w0 * vw.get(vp)!); }
      if (ok(vc)) { put(vc, vn, w2 * vw.get(vc)!); put(vc, vp, w1 * vw.get(vc)!); }
      if (ok(vn)) { put(vn, vc, w2 * vw.get(vn)!); put(vn, vp, w0 * vw.get(vn)!); }
    }
  }
  for (const e of edges) {
    if (edgeSel(e) || !boundaryEdge(e)) continue;
    const [a, b] = m.edgePoints(e);
    if (zerola.has(a) || zerola.has(b)) continue;
    put(a, b, ew.get(e)! * (vlen.get(a) ?? 0)); put(b, a, ew.get(e)! * (vlen.get(b) ?? 0));
  }
  const sol: Float64Array[] = [];
  for (let a = 0; a < 3; a++) { const x = bicgstab(A, B[a], X0[a]); if (!x) return { solved: false, moved: 0 }; sol.push(x); }
  const nw = (p: number): V3 => { const i = idx.get(p); if (i === undefined) return at(m, p); return [sol[0][i], sol[1][i], sol[2][i]]; };
  // validate_solution：边长变得太多的两头不动
  const still = new Set(zerola);
  for (const e of edges) {
    const [a, b] = m.edgePoints(e), li = len(sub(at(m, a), at(m, b))), le = len(sub(nw(a), nw(b)));
    if (le > li * MAX_EDGE || le < li * MIN_EDGE) { still.add(a); still.add(b); }
  }
  const vini = o.preserveVolume ? volume(m, allFaces) : 0;
  const moves: Moves = new Map();
  for (const p of points) {
    if (still.has(p)) continue;
    const c = at(m, p), s = nw(p);
    moves.set(p, [o.axes[0] ? s[0] : c[0], o.axes[1] ? s[1] : c[1], o.axes[2] ? s[2] : c[2]]);
  }
  let moved = applyMoves(m, moves);
  if (o.preserveVolume) {
    const vend = volume(m, allFaces);
    if (vend !== 0) {
      const beta = cbrt(vini / vend), sc: Moves = new Map();
      for (const p of points) { const c = at(m, p); sc.set(p, [o.axes[0] ? c[0] * beta : c[0], o.axes[1] ? c[1] * beta : c[1], o.axes[2] ? c[2] * beta : c[2]]); }
      moved = Math.max(moved, applyMoves(m, sc));
    }
  }
  return { solved: true, moved };
}

export function smoothLaplacian(m: EditMesh, points: readonly number[], o: LaplacianOptions): AdjustResult & { readonly solved: boolean } {
  // 整个网格的面（保体积要整个的体积）：从所有点出发收
  const fs = new Set<number>();
  for (const p of m.allPoints()) for (const f of m.facesOfPoint(p)) fs.add(f);
  const allFaces = [...fs].sort((a, b) => a - b);
  if (!allFaces.length) return { moved: 0, skipped: 0, solved: true };   // Blender：网格一张面都没有 = 什么都不做
  let moved = 0;
  for (let i = 0; i < o.repeat; i++) {
    const r = once(m, points, allFaces, o);
    if (!r.solved) return { moved, skipped: 0, solved: false };
    moved = Math.max(moved, r.moved);
  }
  return { moved, skipped: 0, solved: true };
}
