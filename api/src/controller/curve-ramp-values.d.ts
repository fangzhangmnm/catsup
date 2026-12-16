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
}
export interface RampStopValue {
    readonly t: number;
    readonly color: string;
}
export interface RampValue {
    readonly stops: readonly RampStopValue[];
    readonly interp: string;
    readonly space: string;
}
/** 一串字 → 曲线；样子不对 = null。 */
export declare function readCurve(text: unknown): CurveValue | null;
/** 一串字 → 色带；样子不对 = null。 */
export declare function readRamp(text: unknown): RampValue | null;
export declare const writeCurve: (c: CurveValue) => string;
export declare const writeRamp: (r: RampValue) => string;
/** 不变的曲线：(0,0) 到 (1,1) 一条直线。 */
export declare const IDENTITY_CURVE: string;
/** 黑到白。 */
export declare const GRAY_RAMP: string;
