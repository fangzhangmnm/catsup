// src/utilities/nurbs/surface.ts —— NURBS 曲面：形状、在 (u, v) 处取点、穿过一张点网的整体插值（蒙皮 / 放样就是它：每一行是一个截面）。
// created 2026-12-03 by Claude Opus 5.5（user 12-03「我们做……一个成熟的nurbs放样」「nurbs可以做成小库，到时候硬表面也可以用」）。
// 照《The NURBS Book》：取点 A3.5 SurfacePoint / A4.3（有理）；整体插值 9.2.5（先每一行在 u 方向插出控制点，再每一列在 v 方向插）；
//   蒙皮（10.3 节）在截面点数一样、共用一组参数时，就是这张网的整体插值：每个截面 = v 方向上的一行。
//   截面点数不一样时书上要先把各截面的曲线做成「相容的」（同次数、同节点，插节点），这里还没做，叫的人先把截面做成点数一样。
// 记号：网是 rows × cols，第 k 行第 i 列 = 第 k 个截面上的第 i 个点；u 沿着截面（列的方向），v 跨过截面（行的方向）。
import { curvePoint, type NurbsCurve } from "./curve.ts";
import { averageParams, interpolateCurve, averagedKnots, periodicKnots, effectiveDegree, type ParamMethod } from "./interpolate.ts";

export interface NurbsSurface {
  /** u 方向：每一行控制点的那条曲线的样子（次数、节点、开闭；它自己的 points 不用）。 */
  readonly u: { readonly degree: number; readonly knots: readonly number[]; readonly closed: boolean };
  readonly v: { readonly degree: number; readonly knots: readonly number[]; readonly closed: boolean };
  /** 控制点网，rows × cols × 3（第 j 行 = v 方向第 j 个，第 i 列 = u 方向第 i 个）。 */
  readonly points: readonly number[];
  readonly rows: number;
  readonly cols: number;
  /** 权重，rows × cols；不给 = 全是 1。 */
  readonly weights?: readonly number[];
}

/** 在 (u, v) 处取点（A3.5 / A4.3 的做法：先沿 v 方向把每一列控制点取成一个点，再沿 u 取。和直接双重求和一样，只是先后不同）。 */
export function surfacePoint(S: NurbsSurface, u: number, v: number): number[] {
  // 有理的：在齐次坐标里做，最后除权重
  const col: number[] = [], colW: number[] = [];
  for (let i = 0; i < S.cols; i++) {
    const pts: number[] = [], w: number[] = [];
    for (let j = 0; j < S.rows; j++) {
      const k = j * S.cols + i, wk = S.weights ? S.weights[k] : 1;
      pts.push(S.points[3 * k] * wk, S.points[3 * k + 1] * wk, S.points[3 * k + 2] * wk);
      w.push(wk);
    }
    const c: NurbsCurve = { degree: S.v.degree, knots: S.v.knots, points: pts, closed: S.v.closed };
    const p = curvePoint(c, v);
    // 权重本身也沿 v 插：用同一组基函数，把权重当成 x、其余当 0
    const cw: NurbsCurve = { degree: S.v.degree, knots: S.v.knots, points: w.flatMap((x) => [x, 0, 0]), closed: S.v.closed };
    const wv = curvePoint(cw, v)[0];
    col.push(p[0], p[1], p[2]); colW.push(wv);
  }
  const cu: NurbsCurve = { degree: S.u.degree, knots: S.u.knots, points: col, closed: S.u.closed };
  const h = curvePoint(cu, u);
  if (!S.weights) return h;
  const wu = curvePoint({ degree: S.u.degree, knots: S.u.knots, points: colW.flatMap((x) => [x, 0, 0]), closed: S.u.closed }, u)[0];
  return [h[0] / wu, h[1] / wu, h[2] / wu];
}

export interface SkinOptions {
  /** 截面自己是不是闭的（u 方向）。 */
  readonly closedU?: boolean;
  /** 最后一个截面要不要接回第一个（v 方向闭的）。 */
  readonly closedV?: boolean;
  /** 想要的次数（默认都是 3；点不够时降）。 */
  readonly degreeU?: number;
  readonly degreeV?: number;
  readonly method?: ParamMethod;
}

/**
 * 蒙皮 / 曲面整体插值（9.2.5、10.3）。sections[k] = 第 k 个截面的点（x y z 一组一组），每个截面点数一样。
 * 交回曲面，和两个方向的数据参数：S(uParams[i], vParams[k]) = sections[k] 的第 i 个点。
 */
export function skin(sections: readonly ArrayLike<number>[], o: SkinOptions = {}): { readonly surface: NurbsSurface; readonly uParams: readonly number[]; readonly vParams: readonly number[] } {
  const rows = sections.length, cols = sections[0].length / 3;
  if (sections.some((s) => s.length !== 3 * cols)) throw new Error("nurbs.skin: every section needs the same number of points");
  const closedU = o.closedU === true, closedV = o.closedV === true, method = o.method ?? "chord";
  const pu = effectiveDegree(cols, o.degreeU ?? 3), pv = effectiveDegree(rows, o.degreeV ?? 3);
  // u 方向的参数：各截面平均；v 方向：各列平均
  const uParams = averageParams(sections, closedU, method);
  const columns = Array.from({ length: cols }, (_, i) => { const c: number[] = []; for (const s of sections) c.push(s[3 * i], s[3 * i + 1], s[3 * i + 2]); return c; });
  const vParams = averageParams(columns, closedV, method);
  const uKnots = closedU ? periodicKnots(uParams, pu) : averagedKnots(uParams, pu);
  const vKnots = closedV ? periodicKnots(vParams, pv) : averagedKnots(vParams, pv);
  // 先每个截面在 u 方向插出一行控制点
  const R = sections.map((s) => interpolateCurve(s, { closed: closedU, degree: pu, params: uParams, knots: uKnots }).points);
  // 再每一列在 v 方向插
  const P = new Array<number>(rows * cols * 3);
  for (let i = 0; i < cols; i++) {
    const c: number[] = [];
    for (let k = 0; k < rows; k++) c.push(R[k][3 * i], R[k][3 * i + 1], R[k][3 * i + 2]);
    const q = interpolateCurve(c, { closed: closedV, degree: pv, params: vParams, knots: vKnots }).points;
    for (let j = 0; j < rows; j++) for (let d = 0; d < 3; d++) P[3 * (j * cols + i) + d] = q[3 * j + d];
  }
  return {
    surface: { u: { degree: pu, knots: uKnots, closed: closedU }, v: { degree: pv, knots: vKnots, closed: closedV }, points: P, rows, cols },
    uParams, vParams,
  };
}
