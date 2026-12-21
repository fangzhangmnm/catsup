// src/utilities/place-on-canvas/index.ts —— 一张面在画布上有没有位置：唯一的一处读法。
// created 2026-12-10 by Claude Fable 5.2（绘制工单 ai-docs/20261209-paint-workorder.md 第 8 刀；user 12-10：「需要好好处理，但是没有面积这个是我特批的，瑞士奶酪」「没有位置里面你的做法可以」）。
// 小库：只认识一列两个一组的数（u, v；单位 = 格）和一圈行号。不认识元婴、面、UV 的意思、像素、谁在问；什么都不 import。
//
// 定义（写死；UV 系统、派生数据「每一格归谁」、交给显示的三角形和线都问这里，别处不许另写一份判法、另立一个门槛）：
//   一圈角「没有位置」= 下面任何一条成立：
//     · 这一圈不到三个角；
//     · 有一个角的 u 或者 v 不是有限的数（数据契约第二节：NaN = 没有位置）；
//     · 这一圈在画布上围着的面积（不带正负）不到 NO_AREA 格的平方（角挤在一个点、一条线上；算出来不是有限的数也算）。
//   别的 = 有位置。
// 两层都兜着（瑞士奶酪）：第一层 = 元婴加列时照这一列声明的 default_value 填（UV 列写的是 null，一加出来就是 NaN）；
//   第二层 = 这里的面积那一条（NaN 没写上的文件、全是 0 的列、被操作挤扁的面，照样读成没有位置）。

/** 画布上围着的面积不到这么多（格的平方）= 没有面积。十亿分之一：比任何画得上去的东西都小。 */
export const NO_AREA = 1e-9;

/** 一圈角在画布上有没有位置。
 *  uv = 角上的那一列（照角的行号排，两个一组）；这一圈的角的行号 = corners[start] … corners[start + count − 1]，照圈的先后。 */
export function ringHasPlace(uv: ArrayLike<number>, corners: ArrayLike<number>, start: number, count: number): boolean {
  const twice = ringTwiceArea(uv, corners, start, count);
  return Math.abs(twice) / 2 >= NO_AREA;
}

/** 保留绕向，供多圈的面积相加。任一无效角返回 NaN。 */
export function ringTwiceArea(uv: ArrayLike<number>, corners: ArrayLike<number>, start: number, count: number): number {
  if (count < 3) return NaN;
  let twice = 0;
  for (let i = 0, j = count - 1; i < count; j = i++) {
    const a = 2 * corners[start + j], b = 2 * corners[start + i];
    const bu = uv[b], bv = uv[b + 1];
    if (!Number.isFinite(bu) || !Number.isFinite(bv)) return NaN;
    twice += uv[a] * bv - bu * uv[a + 1];
  }
  return Number.isFinite(twice) ? twice : NaN;
}
