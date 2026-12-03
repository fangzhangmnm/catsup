// src/utilities/nurbs/basis.ts —— B 样条的基函数：找参数落在哪一段、这一段上不为零的那 p + 1 个基函数的值。
// created 2026-12-03 by Claude Opus 5.5（user 12-03「nurbs可以做成小库，到时候硬表面也可以用」）。
// 照 Piegl & Tiller《The NURBS Book》第二版：A2.1 FindSpan、A2.2 BasisFuns。记号照书：节点向量 U = {u_0 … u_m}，次数 p，控制点 n + 1 个（m = n + p + 1）。

/** A2.1 FindSpan：u 落在 [U[span], U[span + 1]) 里；u 在最右端（U[n + 1]）时交回 n。U 要不减。 */
export function findSpan(n: number, p: number, u: number, U: ArrayLike<number>): number {
  if (u >= U[n + 1]) return n;
  if (u <= U[p]) return p;
  let low = p, high = n + 1, mid = (low + high) >> 1;
  while (u < U[mid] || u >= U[mid + 1]) {
    if (u < U[mid]) high = mid; else low = mid;
    mid = (low + high) >> 1;
  }
  return mid;
}

/** A2.2 BasisFuns：N_{span − p, p}(u) … N_{span, p}(u) 写进 out（p + 1 格）。 */
export function basisFuns(span: number, u: number, p: number, U: ArrayLike<number>, out: Float64Array | number[]): void {
  const left = new Float64Array(p + 1), right = new Float64Array(p + 1);
  out[0] = 1;
  for (let j = 1; j <= p; j++) {
    left[j] = u - U[span + 1 - j];
    right[j] = U[span + j] - u;
    let saved = 0;
    for (let r = 0; r < j; r++) {
      const den = right[r + 1] + left[j - r];
      const temp = den === 0 ? 0 : out[r] / den;
      out[r] = saved + right[r + 1] * temp;
      saved = left[j - r] * temp;
    }
    out[j] = saved;
  }
}
