/** 画布上围着的面积不到这么多（格的平方）= 没有面积。十亿分之一：比任何画得上去的东西都小。 */
export declare const NO_AREA = 1e-9;
/** 一圈角在画布上有没有位置。
 *  uv = 角上的那一列（照角的行号排，两个一组）；这一圈的角的行号 = corners[start] … corners[start + count − 1]，照圈的先后。 */
export declare function ringHasPlace(uv: ArrayLike<number>, corners: ArrayLike<number>, start: number, count: number): boolean;
/** 保留绕向，供多圈的面积相加。任一无效角返回 NaN。 */
export declare function ringTwiceArea(uv: ArrayLike<number>, corners: ArrayLike<number>, start: number, count: number): number;
