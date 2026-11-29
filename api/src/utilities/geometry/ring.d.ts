/** 一圈点（P 里前 m 个，三个数一个点）的法向：Newell 法向归一；不到三个点、面积是零 = [0, 0, 0]。 */
export declare function ringNormal(P: ArrayLike<number>, m: number): readonly [number, number, number];
/** 一圈点（P 里前 m 个，三个数一个点）切成三角形：环上的位置（相对第一个点）三个一组写进 out（out 至少 3 ×（m − 2）格），交回三角形个数。
 *  每个三角形的绕向 = 这一圈的绕向。不到三个点、面积是零、切不开 = 0。normal = 顺手把 ringNormal 那个数写进去（切不开时是 0 0 0）。 */
export declare function ringTriangles(P: ArrayLike<number>, m: number, out: Int32Array | number[], normal?: Float64Array): number;
