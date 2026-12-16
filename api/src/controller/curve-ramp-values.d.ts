export interface CurveKeyValue {
    readonly t: number;
    readonly v: number;
    readonly inTan: number;
    readonly outTan: number;
    readonly inMode: string;
    readonly outMode: string;
    readonly broken: boolean;
    readonly inWeight?: number;
    readonly outWeight?: number;
}
export interface CurveValue {
    readonly keys: readonly CurveKeyValue[];
    readonly selected: number;
}
export interface RampStopValue {
    readonly t: number;
    readonly color: string;
}
export interface RampValue {
    readonly stops: readonly RampStopValue[];
    readonly interp: string;
    readonly space: string;
    readonly selected: number;
}
/** 一串字 → 曲线；样子不对 = null。 */
export declare function readCurve(text: unknown): CurveValue | null;
/** 一串字 → 色带；样子不对 = null。 */
export declare function readRamp(text: unknown): RampValue | null;
export declare const writeCurve: (c: CurveValue) => string;
export declare const writeRamp: (r: RampValue) => string;
/** 不变的曲线：(0,0) 到 (1,1) 一条直线。 */
export declare const IDENTITY_CURVE: string;
/** 黑到白；点着黑的那一头。 */
export declare const GRAY_RAMP: string;
export declare const stopColorKey: (rampKey: string) => string;
/** 是这样一个键 = 交回色带那一格的键；不是 = null。 */
export declare const rampKeyOfStopColor: (key: string) => string | null;
/** 点着的那个色标的颜色；一个都没点着 = null。 */
export declare const stopColorOf: (text: unknown) => string | null;
/** 换掉点着的那个色标的颜色；没点着、颜色不合法 = null。 */
export declare function withStopColor(text: unknown, color: unknown): string | null;
