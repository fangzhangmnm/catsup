// src/utilities/nurbs/curve.ts —— NURBS 曲线：形状（次数、节点、控制点、权重、开 / 闭）和在参数 u 处取点。
// created 2026-12-03 by Claude Opus 5.5（user 12-03「nurbs可以做成小库，到时候硬表面也可以用」）。
// 取点照《The NURBS Book》A3.1 CurvePoint（非有理）和 A4.1 CurvePoint（有理：齐次坐标里算完再除权重）。
// 闭曲线（periodic）的存法：控制点只存 n 个，节点只存 n 个「一圈里的节点」κ_0 … κ_{n−1}（不减，κ_{n−1} < κ_0 + 1，周期是 1）；
//   取点时展开成一条不夹端的样条：控制点 P_0 … P_{n−1}, P_0 … P_{p−1}，节点 κ_{−p} … κ_{n+p}（κ_{j+n} = κ_j + 1），定义域 [κ_0, κ_0 + 1)，u 先折进这一段。
import { basisFuns, findSpan } from "./basis.ts";

/** 一条 NURBS 曲线。点都是三维（米或者叫的人自己的单位）。 */
export interface NurbsCurve {
  readonly degree: number;
  /** 开的：完整的节点向量（长度 = 控制点数 + degree + 1）。闭的：一圈里的 n 个节点（见文件头）。 */
  readonly knots: readonly number[];
  /** 控制点，x y z 一组一组。 */
  readonly points: readonly number[];
  /** 权重（每个控制点一个）；不给 = 全是 1（非有理）。 */
  readonly weights?: readonly number[];
  readonly closed: boolean;
}

/** 闭曲线展开成不夹端的样条（文件头那一段）。 */
export function unrollClosed(c: NurbsCurve): { knots: number[]; points: number[]; weights: number[] | undefined } {
  const p = c.degree, k = c.knots, n = k.length;
  const knotAt = (j: number) => { const q = Math.floor(j / n), r = j - q * n; return k[r] + q; };
  const knots: number[] = [];
  for (let j = -p; j <= n + p; j++) knots.push(knotAt(j));
  const points = [...c.points];
  for (let i = 0; i < p; i++) points.push(c.points[3 * i], c.points[3 * i + 1], c.points[3 * i + 2]);
  const weights = c.weights ? [...c.weights, ...c.weights.slice(0, p)] : undefined;
  return { knots, points, weights };
}

/** 在 u 处取点（A3.1 / A4.1）。开的：u 夹到定义域里。闭的：u 折进 [κ_0, κ_0 + 1)。 */
export function curvePoint(c: NurbsCurve, u: number, out: number[] = [0, 0, 0]): number[] {
  const p = c.degree;
  let U: readonly number[], P: readonly number[], W: readonly number[] | undefined;
  if (c.closed) {
    const r = unrollClosed(c);
    U = r.knots; P = r.points; W = r.weights;
    const k0 = c.knots[0];
    u = k0 + (((u - k0) % 1) + 1) % 1;
  } else { U = c.knots; P = c.points; W = c.weights; }
  const n = P.length / 3 - 1;
  u = Math.min(Math.max(u, U[p]), U[n + 1]);
  const span = findSpan(n, p, u, U), N = new Float64Array(p + 1);
  basisFuns(span, u, p, U, N);
  let x = 0, y = 0, z = 0, w = 0;
  for (let i = 0; i <= p; i++) {
    const j = span - p + i, wi = W ? W[j] : 1, b = N[i] * wi;
    x += b * P[3 * j]; y += b * P[3 * j + 1]; z += b * P[3 * j + 2]; w += b;
  }
  out[0] = x / w; out[1] = y / w; out[2] = z / w;
  return out;
}
