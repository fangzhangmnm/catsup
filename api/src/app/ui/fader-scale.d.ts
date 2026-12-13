export interface FaderRange {
    readonly min: number;
    readonly max: number;
    readonly step: number;
}
export interface FaderScale {
    toPos(v: number): number;
    fromPos(p: number): number;
    /** 键盘 ↑ ↓ 一下走一档（dir = +1 / −1）。 */
    step(v: number, dir: 1 | -1): number;
}
/** 这个值所在那一段的步长（1-2-5）：[10^k, 2·10^k) 走 10^(k−1)，[2·10^k, 5·10^k) 走 2·10^(k−1)，[5·10^k, 10^(k+1)) 走 5·10^(k−1)。 */
export declare function bandStep(v: number): number;
export declare function faderScale(r: FaderRange): FaderScale;
