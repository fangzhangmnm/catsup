// src/utilities/texel-range/index.ts —— 一个三角形占着哪些 texel、三角形里一点取哪个 texel：唯一的一处算法（整数夹）。
// created 2026-12-16 by Claude Opus 5.5（texel 的映射第 1 刀；定义 = ai-docs/20261216-render-correctness-and-precision.md 第四节甲、丙，user 12-16 批）。
// 小库：只认识一列两个一组的数（u, v；单位 = texel）和三个行号。不认识元婴、面、图、画布多大、谁在问；什么都不 import。
//
// 定义（写死；只用 floor、ceil 和比较，没有容差的数）：
//   texel (x, y) = 满足 x ≤ u < x+1、y ≤ v < y+1 的点（左闭右开；原点左上，u 往右、v 往下）。
//   三角形占的范围：X0 = floor(三个角里最小的 u)，X1 = max(X0, ceil(最大的 u) − 1)；Y0、Y1 照 v 同样算。照文件里的 64 位小数算。
//   三角形里一点 (u, v) 取的 texel：x = clamp(floor(u), X0, X1)，y = clamp(floor(v), Y0, Y1)。
//   所以点正好压在三角形最右、最下那条整数线上时，取的是里面那一格。按三角形夹、不按整张面夹（L 形的面中间那条边，按整张面夹不到）。
// 谁用：
//   · 交给显示的三角形和线（src/derived-data/display-geometry/from-mesh.ts）算好每个三角形的四个整数，随几何交给渲染引擎；
//     引擎自己不算范围，只在 face-base.ts 的 faceTexel() 里照上面第三句夹（GLSL 叫不到这里，那一句是它的另一种写法，改一头要改另一头）。
//   · 绘制系统（src/systems/paint/reads.ts 的 texelInTriangle）：像素笔、吸管。

/** 三角形的三个角（行号 c0、c1、c2）在 uv 这一列上占的 texel 的范围，含两头：out[at] … out[at + 3] = X0、Y0、X1、Y1。
 *  uv = 两个一组的数，照行号排。有角的值不是有限的数 = 交回 false，out 不写。 */
export function triangleTexelRange(uv: ArrayLike<number>, c0: number, c1: number, c2: number, out: { [i: number]: number }, at = 0): boolean {
  const u0 = uv[2 * c0], u1 = uv[2 * c1], u2 = uv[2 * c2], v0 = uv[2 * c0 + 1], v1 = uv[2 * c1 + 1], v2 = uv[2 * c2 + 1];
  if (!Number.isFinite(u0) || !Number.isFinite(u1) || !Number.isFinite(u2) || !Number.isFinite(v0) || !Number.isFinite(v1) || !Number.isFinite(v2)) return false;
  const x0 = Math.floor(Math.min(u0, u1, u2)), y0 = Math.floor(Math.min(v0, v1, v2));
  out[at] = x0; out[at + 1] = y0;
  out[at + 2] = Math.max(x0, Math.ceil(Math.max(u0, u1, u2)) - 1); out[at + 3] = Math.max(y0, Math.ceil(Math.max(v0, v1, v2)) - 1);
  return true;
}

/** 三角形里的一点 (u, v) 取哪个 texel；range = 这个三角形的范围（triangleTexelRange 写的四个数，从 at 起）。 */
export function texelInRange(u: number, v: number, range: ArrayLike<number>, at = 0): [number, number] {
  return [Math.min(range[at + 2], Math.max(range[at], Math.floor(u))), Math.min(range[at + 3], Math.max(range[at + 1], Math.floor(v)))];
}
