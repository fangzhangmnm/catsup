import { type ParamMethod } from "./interpolate.ts";
export interface NurbsSurface {
    /** u 方向：每一行控制点的那条曲线的样子（次数、节点、开闭；它自己的 points 不用）。 */
    readonly u: {
        readonly degree: number;
        readonly knots: readonly number[];
        readonly closed: boolean;
    };
    readonly v: {
        readonly degree: number;
        readonly knots: readonly number[];
        readonly closed: boolean;
    };
    /** 控制点网，rows × cols × 3（第 j 行 = v 方向第 j 个，第 i 列 = u 方向第 i 个）。 */
    readonly points: readonly number[];
    readonly rows: number;
    readonly cols: number;
    /** 权重，rows × cols；不给 = 全是 1。 */
    readonly weights?: readonly number[];
}
/** 在 (u, v) 处取点（A3.5 / A4.3 的做法：先沿 v 方向把每一列控制点取成一个点，再沿 u 取。和直接双重求和一样，只是先后不同）。 */
export declare function surfacePoint(S: NurbsSurface, u: number, v: number): number[];
export interface SkinOptions {
    /** 截面自己是不是闭的（u 方向）。 */
    readonly closedU?: boolean;
    /** 最后一个截面要不要接回第一个（v 方向闭的）。 */
    readonly closedV?: boolean;
    /** 想要的次数（默认都是 3；点不够时降）。 */
    readonly degreeU?: number;
    readonly degreeV?: number;
    readonly method?: ParamMethod;
}
/**
 * 蒙皮 / 曲面整体插值（9.2.5、10.3）。sections[k] = 第 k 个截面的点（x y z 一组一组），每个截面点数一样。
 * 交回曲面，和两个方向的数据参数：S(uParams[i], vParams[k]) = sections[k] 的第 i 个点。
 */
export declare function skin(sections: readonly ArrayLike<number>[], o?: SkinOptions): {
    readonly surface: NurbsSurface;
    readonly uParams: readonly number[];
    readonly vParams: readonly number[];
};
