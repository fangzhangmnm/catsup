import type { NurbsCurve } from "./curve.ts";
/** 取参数的办法：chord = 弦长，centripetal = 弦长开方（拐急弯时不易打结）。 */
export type ParamMethod = "chord" | "centripetal";
/** 一串点的参数（9.5 / 9.6 式）。开的：t_0 = 0 … t_last = 1；闭的：n 个，t_0 = 0，首尾那一段也算进总长，最后一个 < 1。总长是零 = null。 */
export declare function curveParams(P: ArrayLike<number>, closed: boolean, method?: ParamMethod): number[] | null;
/** 几串点（个数一样）的平均参数：每串各算一遍再平均，长度是零的那串不算；全是零 = 均匀。 */
export declare function averageParams(rows: readonly ArrayLike<number>[], closed: boolean, method?: ParamMethod): number[];
/** 开曲线的节点，求平均（9.8 式）：两头各 p + 1 个重复，中间 u_{j+p} = (t_j + … + t_{j+p−1}) / p。 */
export declare function averagedKnots(t: readonly number[], p: number): number[];
/** 闭曲线一圈里的节点（文件头）：奇数次 = 参数本身；偶数次 = 相邻参数的正中（第一个落在 [−1/2 段, 0) 里）。 */
export declare function periodicKnots(t: readonly number[], p: number): number[];
export interface InterpolateOptions {
    readonly closed?: boolean;
    /** 想要的次数（默认 3）；点不够时降到「点数 − 1」。 */
    readonly degree?: number;
    readonly method?: ParamMethod;
    /** 直接给参数（几条曲线共用同一组参数时用；放样、曲面插值）。不给 = 照 method 算。 */
    readonly params?: readonly number[];
    /** 直接给节点（同上）。不给 = 开的求平均、闭的照文件头。 */
    readonly knots?: readonly number[];
}
/** 实际用的次数：想要的，和点数 − 1 取小的，至少 1。 */
export declare const effectiveDegree: (count: number, degree?: number) => number;
/**
 * 整体插值（《The NURBS Book》9.2.1；闭的见文件头）。P = 点，x y z 一组一组（开的至少两个，闭的至少三个）。
 * 交回的曲线在 params[k] 处正好经过 P_k（最后几位除外）。点重合得没有长度 / 方程解不了 = 抛。
 */
export declare function interpolateCurve(P: ArrayLike<number>, o?: InterpolateOptions): NurbsCurve & {
    readonly params: readonly number[];
};
