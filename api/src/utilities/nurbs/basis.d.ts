/** A2.1 FindSpan：u 落在 [U[span], U[span + 1]) 里；u 在最右端（U[n + 1]）时交回 n。U 要不减。 */
export declare function findSpan(n: number, p: number, u: number, U: ArrayLike<number>): number;
/** A2.2 BasisFuns：N_{span − p, p}(u) … N_{span, p}(u) 写进 out（p + 1 格）。 */
export declare function basisFuns(span: number, u: number, p: number, U: ArrayLike<number>, out: Float64Array | number[]): void;
