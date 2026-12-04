/** 一条 NURBS 曲线。点都是三维（米或者叫的人自己的单位）。 */
export interface NurbsCurve {
    readonly degree: number;
    /** 开的：完整的节点向量（长度 = 控制点数 + degree + 1）。闭的：一圈里的 n 个节点（见文件头）。 */
    readonly knots: readonly number[];
    /** 控制点，x y z 一组一组。 */
    readonly points: readonly number[];
    /** 权重（每个控制点一个）；不给 = 全是 1（非有理）。 */
    readonly weights?: readonly number[];
    readonly closed: boolean;
}
/** 闭曲线展开成不夹端的样条（文件头那一段）。 */
export declare function unrollClosed(c: NurbsCurve): {
    knots: number[];
    points: number[];
    weights: number[] | undefined;
};
/** 在 u 处取点（A3.1 / A4.1）。开的：u 夹到定义域里。闭的：u 折进 [κ_0, κ_0 + 1)。 */
export declare function curvePoint(c: NurbsCurve, u: number, out?: number[]): number[];
