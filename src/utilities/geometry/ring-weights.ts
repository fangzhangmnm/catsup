// src/utilities/geometry/ring-weights.ts —— 一个点落在一圈点上，各占多少（绘制工单第 3 刀）。
// created 2026-12-09 by Claude Fable 5.2，先放在 src/freeform/kernel/between.ts；同日搬进几何小库（user 12-09：「搬库可以」）。设计 ai-docs/20261127-freeform-base-provenance-and-inheritance.md 第二节第 3 条第 3 种（新角到老面上按位置取值）、
//   第八节第 3 条（「等第一列连续的数来的时候对标 Blender 的多边形内插再定」）。
// 对标 Blender：BM_loop_interp_from_face（bmesh_interp.cc）把面压到它自己的平面上，再叫 interp_weights_poly_v2（math_geom.cc）——mean value coordinates；
//   点落在圈的一条边上（含落在圈上的一个点上）时，只有那条边的两头有权重，照在边上的位置分。
// 和 Blender 不一样的一处：「落在边上」的容差 Blender 是写死的 1e-5（它的数是单精度、单位不定）；这里的数是米、双精度，容差跟这一圈的大小走（最长的跨度 × 1e-9）。
// 只懂几何：进来的是坐标，不认识表、行号、列。用它的人（现在是自由建模的中层）拿权重去混连续的列、给离散的列挑占得最多的那个角。
import { ringNormal } from "./ring.ts";
import { hypot } from "../exact-math/index.ts";

/** P 里前 m 个点（三个数一个点）围成的一圈上，点 at 各占多少：m 个权重，和是 1。圈不到三个点、没有面积 = null（取不出来，叫的人另想办法并且说一声）。
 *  点不在这一圈的平面上 = 先压到平面上；落在圈外面 = 照样算（有的权重是负的）。 */
export function ringWeights(P: ArrayLike<number>, m: number, at: ArrayLike<number>): number[] | null {
  if (m < 3) return null;
  const n = ringNormal(P, m);
  if (n[0] === 0 && n[1] === 0 && n[2] === 0) return null;
  // 平面上的两根轴：先拿和法向最不平行的那根坐标轴叉一下
  const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
  const hx = ax <= ay && ax <= az ? 1 : 0, hy = hx ? 0 : ay <= az ? 1 : 0, hz = hx || hy ? 0 : 1;
  let ux = n[1] * hz - n[2] * hy, uy = n[2] * hx - n[0] * hz, uz = n[0] * hy - n[1] * hx;
  const ul = hypot(ux, uy, uz);
  ux /= ul; uy /= ul; uz /= ul;
  const vx = n[1] * uz - n[2] * uy, vy = n[2] * ux - n[0] * uz, vz = n[0] * uy - n[1] * ux;
  // 压平：以 at 为原点（下面每个点都是「从 at 看过去」的那根向量）
  const X = new Float64Array(m), Y = new Float64Array(m);
  let span = 0;
  for (let i = 0; i < m; i++) {
    const dx = P[3 * i] - at[0], dy = P[3 * i + 1] - at[1], dz = P[3 * i + 2] - at[2];
    X[i] = dx * ux + dy * uy + dz * uz; Y[i] = dx * vx + dy * vy + dz * vz;
  }
  for (let i = 1; i < m; i++) span = Math.max(span, Math.abs(X[i] - X[0]), Math.abs(Y[i] - Y[0]));
  const eps = span * 1e-9, epsSq = eps * eps;
  const w = new Array<number>(m).fill(0);
  const halfTan = (ax_: number, ay_: number, al: number, bx: number, by: number, bl: number): number => {
    const area = ax_ * by - ay_ * bx;
    return area !== 0 ? (al * bl - (ax_ * bx + ay_ * by)) / area : 0;
  };
  // 照 interp_weights_poly_v2 的走法：i 是「现在这个点」，j 是下一个；先看 at 是不是落在 i → j 这条边上
  let i = m - 1, total = 0, onEdge = -1;
  let cx = X[m - 2], cy = Y[m - 2], cl = hypot(cx, cy), nx = X[m - 1], ny = Y[m - 1], nl = hypot(nx, ny);
  let htPrev = halfTan(cx, cy, cl, nx, ny, nl);
  for (let j = 0; j < m; j++) {
    // at（原点）到线段 i → j 的距离
    const ex = X[j] - X[i], ey = Y[j] - Y[i], ee = ex * ex + ey * ey;
    const t = ee > 0 ? Math.min(1, Math.max(0, -(X[i] * ex + Y[i] * ey) / ee)) : 0;
    const qx = X[i] + t * ex, qy = Y[i] + t * ey;
    if (qx * qx + qy * qy <= epsSq) { onEdge = j; w.fill(0); w[i] = 1 - t; w[j] += t; break; }
    cx = nx; cy = ny; cl = nl; nx = X[j]; ny = Y[j]; nl = hypot(nx, ny);
    const ht = halfTan(cx, cy, cl, nx, ny, nl);
    w[i] = cl === 0 ? 0 : (htPrev + ht) / cl;
    total += w[i];
    i = j; htPrev = ht;
  }
  if (onEdge >= 0) return w;
  if (!(total !== 0) || !Number.isFinite(total)) return null;
  for (let k = 0; k < m; k++) w[k] /= total;
  return w;
}
