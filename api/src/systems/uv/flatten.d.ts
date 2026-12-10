/** 一圈点（P 里前 m 个，三个数一个点，米）照一米 density 格摊平：[u0, v0, u1, v1, …]，照圈的先后。
 *  不到三个点、面积是零 = null（没有平面可以投）。 */
export declare function flattenRing(P: ArrayLike<number>, m: number, density: number): Float64Array | null;
/** 一圈点（米）围着的面积（平方米）。 */
export declare function ringArea(P: ArrayLike<number>, m: number): number;
/** 平面上的一个多边形 [x0, y0, x1, y1, …] 围着的面积（不带正负）。 */
export declare function polygonArea(poly: ArrayLike<number>): number;
