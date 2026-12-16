/** 三角形的三个角（行号 c0、c1、c2）在 uv 这一列上占的 texel 的范围，含两头：out[at] … out[at + 3] = X0、Y0、X1、Y1。
 *  uv = 两个一组的数，照行号排。有角的值不是有限的数 = 交回 false，out 不写。 */
export declare function triangleTexelRange(uv: ArrayLike<number>, c0: number, c1: number, c2: number, out: {
    [i: number]: number;
}, at?: number): boolean;
/** 三角形里的一点 (u, v) 取哪个 texel；range = 这个三角形的范围（triangleTexelRange 写的四个数，从 at 起）。 */
export declare function texelInRange(u: number, v: number, range: ArrayLike<number>, at?: number): [number, number];
