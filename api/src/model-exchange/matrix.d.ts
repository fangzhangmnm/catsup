/** 12 个数，行优先：`[m00 m01 m02 tx, m10 m11 m12 ty, m20 m21 m22 tz]`。 */
export type Matrix34 = readonly number[];
export declare const IDENTITY: Matrix34;
/** 先做 b 再做 a。 */
export declare function multiply(a: Matrix34, b: Matrix34): number[];
export declare function determinant(m: Matrix34): number;
/** 法向跟着走的那个 3×3（余子式矩阵 = 逆的转置 × 行列式，行优先九个数）；行列式是负的时候已经把符号翻回来，变出来的法向仍朝外。 */
export declare function normalMatrix(m: Matrix34): number[];
export interface Trs {
    readonly translation: readonly number[]; /** 3×3，行优先，行列式 +1。 */
    readonly rotation: readonly number[];
    readonly scale: readonly number[];
}
/** 拆成平移、旋转、缩放。左右手翻了 = X 的缩放是负的。有斜切、有一根轴缩成零 = null。 */
export declare function decompose(m: Matrix34): Trs | null;
export declare function compose(translation: readonly number[], r: readonly number[], s: readonly number[]): number[];
/** 旋转 → 四元数 x y z w。 */
export declare function quaternionOf(r: readonly number[]): [number, number, number, number];
/** 旋转 → 绕哪根轴转多少度（0 到 180）。 */
export declare function axisAngleOf(r: readonly number[]): {
    readonly axis: readonly [number, number, number];
    readonly degrees: number;
};
export declare function rotationOfQuaternion(q: readonly number[]): number[];
/** 旋转 → 先绕 X、再绕 Y、再绕 Z 的三个角（度）。 */
export declare function eulerXyzOf(r: readonly number[]): [number, number, number];
/** 三个角（度）→ 旋转。order = 先绕哪根、再绕哪根、最后绕哪根。 */
export declare function rotationOfEuler(deg: readonly number[], order?: string): number[];
