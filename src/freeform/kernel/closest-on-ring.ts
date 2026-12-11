// src/freeform/kernel/closest-on-ring.ts —— 一个位置到一圈点围成的多边形上最近的那一点（绘制工单第 12 刀：correctFaceAttributes 的三句规矩要问「在不在这张 face 里面」「离得最近的是哪一点」）。
// created 2026-12-10 by Claude Fable 5.2。
// 只懂几何：进来的是坐标，不认识表、行号、attribute。用它的只有自由建模的中层（./edit-mesh-core.ts 的 finish）。
// 住在自由建模的内核目录里、没有进几何小库：小库（src/utilities/geometry）对外开几个函数要先问 user；这里只有一家用。
// 做法：多边形当成躺在自己的 Newell 法向定的平面上（过第一个点）。位置沿法向投到平面上；投影落在多边形里面（含落在边界上，容差跟这一圈的大小走：最长的跨度 × 1e-9，
//   和小库 ringWeights 的「落在边上」同一个数）= 最近的那一点就是投影；落在外面 = 边界上离投影最近的那一点（在平面里，离投影最近 = 离原来的位置最近）。
//   里外 = 平面里的射线穿过边界几次（奇数次 = 里面），凹的多边形也对。
import { ringNormal } from "../../utilities/geometry/index.ts";
import { hypot } from "../../utilities/exact-math/index.ts";

export interface ClosestOnRing {
  /** 多边形上最近的那一点（米）。 */
  readonly point: readonly [number, number, number];
  /** 位置沿法向投到平面上之后落在多边形里面（含边界）。 */
  readonly inside: boolean;
  /** 位置到最近的那一点的距离（米）。 */
  readonly distance: number;
}

/** P 里前 m 个点（三个数一个点）围成的多边形上，离 at 最近的那一点。不到三个点、没有面积 = null。 */
export function closestOnRing(P: ArrayLike<number>, m: number, at: ArrayLike<number>): ClosestOnRing | null {
  if (m < 3) return null;
  const n = ringNormal(P, m);
  if (n[0] === 0 && n[1] === 0 && n[2] === 0) return null;
  // 平面上的两根轴（同 ringWeights：先拿和法向最不平行的那根坐标轴叉一下）
  const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
  const hx = ax <= ay && ax <= az ? 1 : 0, hy = hx ? 0 : ay <= az ? 1 : 0, hz = hx || hy ? 0 : 1;
  let ux = n[1] * hz - n[2] * hy, uy = n[2] * hx - n[0] * hz, uz = n[0] * hy - n[1] * hx;
  const ul = hypot(ux, uy, uz);
  ux /= ul; uy /= ul; uz /= ul;
  const vx = n[1] * uz - n[2] * uy, vy = n[2] * ux - n[0] * uz, vz = n[0] * uy - n[1] * ux;
  // 压平：以第一个点为原点
  const X = new Float64Array(m), Y = new Float64Array(m);
  let span = 0;
  for (let i = 0; i < m; i++) {
    const dx = P[3 * i] - P[0], dy = P[3 * i + 1] - P[1], dz = P[3 * i + 2] - P[2];
    X[i] = dx * ux + dy * uy + dz * uz; Y[i] = dx * vx + dy * vy + dz * vz;
    span = Math.max(span, Math.abs(X[i]), Math.abs(Y[i]));
  }
  const ex = at[0] - P[0], ey = at[1] - P[1], ez = at[2] - P[2];
  const off = ex * n[0] + ey * n[1] + ez * n[2];   // 离平面多远（带正负）
  const x = ex * ux + ey * uy + ez * uz, y = ex * vx + ey * vy + ez * vz;
  // 边界上离投影最近的那一点；顺手数射线（往 +x）穿过边界几次
  let best = Infinity, bi = 0, bt = 0, crossings = 0;
  for (let i = 0; i < m; i++) {
    const j = (i + 1) % m, sx = X[j] - X[i], sy = Y[j] - Y[i], ss = sx * sx + sy * sy;
    const t = ss > 0 ? Math.min(1, Math.max(0, ((x - X[i]) * sx + (y - Y[i]) * sy) / ss)) : 0;
    const qx = X[i] + t * sx - x, qy = Y[i] + t * sy - y, d = qx * qx + qy * qy;
    if (d < best) { best = d; bi = i; bt = t; }
    if ((Y[i] > y) !== (Y[j] > y) && x < X[i] + ((y - Y[i]) / (Y[j] - Y[i])) * sx) crossings++;
  }
  const eps = span * 1e-9;
  if (crossings % 2 === 1 || best <= eps * eps) {
    return { point: [at[0] - off * n[0], at[1] - off * n[1], at[2] - off * n[2]], inside: true, distance: Math.abs(off) };
  }
  const i = 3 * bi, j = 3 * ((bi + 1) % m);
  const point: [number, number, number] = [P[i] + bt * (P[j] - P[i]), P[i + 1] + bt * (P[j + 1] - P[i + 1]), P[i + 2] + bt * (P[j + 2] - P[i + 2])];
  return { point, inside: false, distance: hypot(point[0] - at[0], point[1] - at[1], point[2] - at[2]) };
}
