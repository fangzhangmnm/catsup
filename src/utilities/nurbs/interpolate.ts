// src/utilities/nurbs/interpolate.ts —— 整体插值：给一串点，求一条正好经过它们的 B 样条曲线（开的、闭的）；取参数、定节点、解方程。
// created 2026-12-03 by Claude Opus 5.5（user 12-03「我们做……一个成熟的nurbs放样」「nurbs可以做成小库，到时候硬表面也可以用」）。
// 照《The NURBS Book》第九章：
//   · 参数：弦长（9.5 式）、向心（9.6 式）；一张网格的一个方向取各行的平均（9.3 节「曲面插值」那一段：每行各算一遍，再平均；一行长度是零的不参加）；
//   · 节点：求平均（9.8 式）；
//   · 解方程：开曲线的系数矩阵是带状的、全正的，照书上说的不选主元做高斯消去（de Boor），只扫带宽之内。
// 闭曲线（书里没有单讲，这里是通常的做法）：参数照弦长 / 向心算到首尾那一段也算上，落在 [0, 1)；节点放在一圈里——
//   次数是奇数 = 节点就在参数处，偶数 = 节点在相邻两个参数的正中；方程是循环的，这里用选主元的高斯消去整块解（点多时慢：n 个点 ~ n³；放样那一头只解几圈的那个方向，不受影响）。
import type { NurbsCurve } from "./curve.ts";
import { basisFuns, findSpan } from "./basis.ts";
import { unrollClosed } from "./curve.ts";
import { hypot } from "../exact-math/index.ts";

/** 取参数的办法：chord = 弦长，centripetal = 弦长开方（拐急弯时不易打结）。 */
export type ParamMethod = "chord" | "centripetal";

const dist = (P: ArrayLike<number>, i: number, j: number) => hypot(P[3 * i] - P[3 * j], P[3 * i + 1] - P[3 * j + 1], P[3 * i + 2] - P[3 * j + 2]);

/** 一串点的参数（9.5 / 9.6 式）。开的：t_0 = 0 … t_last = 1；闭的：n 个，t_0 = 0，首尾那一段也算进总长，最后一个 < 1。总长是零 = null。 */
export function curveParams(P: ArrayLike<number>, closed: boolean, method: ParamMethod = "chord"): number[] | null {
  const n = P.length / 3, seg: number[] = [];
  const f = (d: number) => (method === "centripetal" ? Math.sqrt(d) : d);
  for (let i = 1; i < n; i++) seg.push(f(dist(P, i - 1, i)));
  if (closed) seg.push(f(dist(P, n - 1, 0)));
  const total = seg.reduce((s, x) => s + x, 0);
  if (!(total > 0)) return null;
  const t = [0];
  for (let i = 0; i < n - 1; i++) t.push(t[i] + seg[i] / total);
  if (!closed) t[n - 1] = 1;
  return t;
}

/** 几串点（个数一样）的平均参数：每串各算一遍再平均，长度是零的那串不算；全是零 = 均匀。 */
export function averageParams(rows: readonly ArrayLike<number>[], closed: boolean, method: ParamMethod = "chord"): number[] {
  const n = rows[0].length / 3, sum = new Array<number>(n).fill(0);
  let used = 0;
  for (const r of rows) { const t = curveParams(r, closed, method); if (!t) continue; used++; t.forEach((x, i) => { sum[i] += x; }); }
  if (!used) return Array.from({ length: n }, (_, i) => (closed ? i / n : i / (n - 1)));
  return sum.map((x) => x / used);
}

/** 开曲线的节点，求平均（9.8 式）：两头各 p + 1 个重复，中间 u_{j+p} = (t_j + … + t_{j+p−1}) / p。 */
export function averagedKnots(t: readonly number[], p: number): number[] {
  const n = t.length - 1, U: number[] = [];
  for (let i = 0; i <= p; i++) U.push(0);
  for (let j = 1; j <= n - p; j++) { let s = 0; for (let i = j; i < j + p; i++) s += t[i]; U.push(s / p); }
  for (let i = 0; i <= p; i++) U.push(1);
  return U;
}

/** 闭曲线一圈里的节点（文件头）：奇数次 = 参数本身；偶数次 = 相邻参数的正中（第一个落在 [−1/2 段, 0) 里）。 */
export function periodicKnots(t: readonly number[], p: number): number[] {
  if (p % 2 === 1) return [...t];
  const n = t.length;
  return t.map((x, i) => (i === 0 ? (t[n - 1] - 1 + x) / 2 : (t[i - 1] + x) / 2));
}

/** 不选主元的带状高斯消去（开曲线；系数矩阵全正）。A 是 n × n 稠密存的，只在带宽 w 之内动。B 是 n × 3。 */
function solveBanded(A: Float64Array[], B: number[][], w: number): number[][] {
  const n = A.length;
  for (let k = 0; k < n; k++) {
    const piv = A[k][k];
    if (piv === 0) throw new Error("nurbs.interpolate: singular system");
    for (let i = k + 1; i < Math.min(n, k + w + 1); i++) {
      const f = A[i][k] / piv;
      if (f === 0) continue;
      for (let j = k; j < Math.min(n, k + w + 1); j++) A[i][j] -= f * A[k][j];
      for (let d = 0; d < 3; d++) B[i][d] -= f * B[k][d];
    }
  }
  const X = B.map(() => [0, 0, 0]);
  for (let i = n - 1; i >= 0; i--) for (let d = 0; d < 3; d++) {
    let s = B[i][d];
    for (let j = i + 1; j < Math.min(n, i + w + 1); j++) s -= A[i][j] * X[j][d];
    X[i][d] = s / A[i][i];
  }
  return X;
}

/** 选主元的高斯消去（闭曲线的循环方程）。 */
function solveDense(A: Float64Array[], B: number[][]): number[][] {
  const n = A.length;
  for (let k = 0; k < n; k++) {
    let piv = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(A[i][k]) > Math.abs(A[piv][k])) piv = i;
    if (A[piv][k] === 0) throw new Error("nurbs.interpolate: singular system");
    [A[k], A[piv]] = [A[piv], A[k]]; [B[k], B[piv]] = [B[piv], B[k]];
    for (let i = k + 1; i < n; i++) {
      const f = A[i][k] / A[k][k];
      if (f === 0) continue;
      for (let j = k; j < n; j++) A[i][j] -= f * A[k][j];
      for (let d = 0; d < 3; d++) B[i][d] -= f * B[k][d];
    }
  }
  const X = B.map(() => [0, 0, 0]);
  for (let i = n - 1; i >= 0; i--) for (let d = 0; d < 3; d++) {
    let s = B[i][d];
    for (let j = i + 1; j < n; j++) s -= A[i][j] * X[j][d];
    X[i][d] = s / A[i][i];
  }
  return X;
}

export interface InterpolateOptions {
  readonly closed?: boolean;
  /** 想要的次数（默认 3）；点不够时降到「点数 − 1」。 */
  readonly degree?: number;
  readonly method?: ParamMethod;
  /** 直接给参数（几条曲线共用同一组参数时用；放样、曲面插值）。不给 = 照 method 算。 */
  readonly params?: readonly number[];
  /** 直接给节点（同上）。不给 = 开的求平均、闭的照文件头。 */
  readonly knots?: readonly number[];
}

/** 实际用的次数：想要的，和点数 − 1 取小的，至少 1。 */
export const effectiveDegree = (count: number, degree = 3): number => Math.max(1, Math.min(degree, count - 1));

/**
 * 整体插值（《The NURBS Book》9.2.1；闭的见文件头）。P = 点，x y z 一组一组（开的至少两个，闭的至少三个）。
 * 交回的曲线在 params[k] 处正好经过 P_k（最后几位除外）。点重合得没有长度 / 方程解不了 = 抛。
 */
export function interpolateCurve(P: ArrayLike<number>, o: InterpolateOptions = {}): NurbsCurve & { readonly params: readonly number[] } {
  const closed = o.closed === true, n = P.length / 3;
  if (n < (closed ? 3 : 2)) throw new Error(`nurbs.interpolate: need at least ${closed ? 3 : 2} points, got ${n}`);
  const p = effectiveDegree(n, o.degree ?? 3);
  const t = o.params ? [...o.params] : curveParams(P, closed, o.method ?? "chord");
  if (!t) throw new Error("nurbs.interpolate: all points coincide");
  const B = Array.from({ length: n }, (_, i) => [P[3 * i], P[3 * i + 1], P[3 * i + 2]]);
  const M = Array.from({ length: n }, () => new Float64Array(n)), N = new Float64Array(p + 1);
  if (!closed) {
    const U = o.knots ? [...o.knots] : averagedKnots(t, p);
    for (let k = 0; k < n; k++) {
      const span = findSpan(n - 1, p, t[k], U);
      basisFuns(span, t[k], p, U, N);
      for (let i = 0; i <= p; i++) M[k][span - p + i] = N[i];
    }
    const X = solveBanded(M, B, p);
    return { degree: p, knots: U, points: X.flat(), closed: false, params: t };
  }
  const kappa = o.knots ? [...o.knots] : periodicKnots(t, p);
  const proto = { degree: p, knots: kappa, points: new Array<number>(3 * n).fill(0), closed: true };
  const U = unrollClosed(proto).knots, nn = n + p - 1, k0 = kappa[0];
  for (let k = 0; k < n; k++) {
    const u = k0 + ((((t[k] - k0) % 1) + 1) % 1);
    const span = findSpan(nn, p, u, U);
    basisFuns(span, u, p, U, N);
    for (let i = 0; i <= p; i++) M[k][(span - p + i) % n] += N[i];
  }
  const X = solveDense(M, B);
  return { degree: p, knots: kappa, points: X.flat(), closed: true, params: t };
}
