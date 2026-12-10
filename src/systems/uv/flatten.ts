// src/systems/uv/flatten.ts —— 一张面怎么摊平：三维的一圈点 → 画布上的一个多边形（单位 = 格）。
// created 2026-12-09 by Claude Fable 5.2（绘制工单 ai-docs/20261209-paint-workorder.md 第 5 刀）。
// 住 UV 系统，不住小库：它定的是「面在画布上长什么样」（内核架构提案第一节）。这个文件自己只吃一圈点，不读表。
// 第一期最笨的摊法：
//   · 投到这张面自己的平面上（法向 = 这一圈的 Newell 法向），不拉伸、不切开：一格在面上到处一样大。
//   · 横的方向 = 这张面最长的那条边（一样长 = 圈上先碰到的那条）。矩形的面因此横平竖直，边长是整格数时四个角都落在整数上。
//   · 画布的原点在左上、u 往右、v 往下（image_mapping 1.0.0 的定义）。从面的外面（法向指着的那一侧）看，画不是镜着的：v = u × 法向。
//   · 摊出来的多边形的包围盒的左上角在 (0, 0)。
//   · 离整数不到 GRID_NOISE 格的坐标写成那个整数：1 米见方的面照一米 16 格摊，算出来的 16.000000000000004 写成 16。
//     这一步清的是小数的尾巴，不是取整到格点（那是 uv.snap，人明着叫的）。
import { hypot } from "../../utilities/exact-math/index.ts";
import { ringNormal } from "../../utilities/geometry/index.ts";

/** 离整数多近算是小数的尾巴（格）。十亿分之一格：比任何量得出来的东西都小。 */
const GRID_NOISE = 1e-9;

/** 一圈点（P 里前 m 个，三个数一个点，米）照一米 density 格摊平：[u0, v0, u1, v1, …]，照圈的先后。
 *  不到三个点、面积是零 = null（没有平面可以投）。 */
export function flattenRing(P: ArrayLike<number>, m: number, density: number): Float64Array | null {
  const n = ringNormal(P, m);
  if (n[0] === 0 && n[1] === 0 && n[2] === 0) return null;
  // 最长的那条边
  let ux = 0, uy = 0, uz = 0, best = -1;
  for (let i = 0; i < m; i++) {
    const a = 3 * i, b = 3 * ((i + 1) % m), x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], l = x * x + y * y + z * z;
    if (l > best) { best = l; ux = x; uy = y; uz = z; }
  }
  // 这条边投到面的平面上再归一（一圈点不完全共面时，边不一定躺在 Newell 法向的平面里）
  const d = ux * n[0] + uy * n[1] + uz * n[2];
  ux -= d * n[0]; uy -= d * n[1]; uz -= d * n[2];
  const ul = hypot(ux, uy, uz);
  if (!(ul > 0)) return null;
  ux /= ul; uy /= ul; uz /= ul;
  const vx = uy * n[2] - uz * n[1], vy = uz * n[0] - ux * n[2], vz = ux * n[1] - uy * n[0];   // v = u × 法向
  const out = new Float64Array(2 * m);
  let u0 = Infinity, v0 = Infinity;
  for (let i = 0; i < m; i++) {
    const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2];
    const u = (x * ux + y * uy + z * uz) * density, v = (x * vx + y * vy + z * vz) * density;
    out[2 * i] = u; out[2 * i + 1] = v;
    if (u < u0) u0 = u; if (v < v0) v0 = v;
  }
  for (let k = 0; k < 2 * m; k++) {
    const x = out[k] - (k & 1 ? v0 : u0), r = Math.round(x);
    out[k] = Math.abs(x - r) < GRID_NOISE ? r : x;
  }
  return out;
}

/** 一圈点（米）围着的面积（平方米）。 */
export function ringArea(P: ArrayLike<number>, m: number): number {
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < m; i++) {
    const a = 3 * i, b = 3 * ((i + 1) % m);
    nx += (P[a + 1] - P[b + 1]) * (P[a + 2] + P[b + 2]); ny += (P[a + 2] - P[b + 2]) * (P[a] + P[b]); nz += (P[a] - P[b]) * (P[a + 1] + P[b + 1]);
  }
  return hypot(nx, ny, nz) / 2;
}

/** 平面上的一个多边形 [x0, y0, x1, y1, …] 围着的面积（不带正负）。 */
export function polygonArea(poly: ArrayLike<number>): number {
  const m = poly.length >> 1;
  let s = 0;
  for (let i = 0; i < m; i++) { const j = (i + 1) % m; s += poly[2 * i] * poly[2 * j + 1] - poly[2 * j] * poly[2 * i + 1]; }
  return Math.abs(s) / 2;
}
