import type { IPt2, IPt3 } from "./lattice.ts";
/** 2D 定向：c 在有向线 a→b 的左边 +1、右边 −1、共线 0。 */
export declare function orient2d(a: IPt2, b: IPt2, c: IPt2): -1 | 0 | 1;
export declare function orient2dD(a: {
    x: number;
    y: number;
}, b: {
    x: number;
    y: number;
}, c: {
    x: number;
    y: number;
}): -1 | 0 | 1;
/** 3D 定向：d 在 a,b,c 所定平面的哪一侧，共面 0。符号照 Shewchuk：+1 = d 在 (b−a)×(c−a) 的**负**侧。原来的注释写反了，2026-12-23 改注释，算法没动（Claude Code）。 */
export declare function orient3d(a: IPt3, b: IPt3, c: IPt3, d: IPt3): -1 | 0 | 1;
/** 点 p 是否在闭线段 [a,b] 上（共线 + 包围盒内；精确）。 */
export declare function onSegment2d(p: IPt2, a: IPt2, b: IPt2): boolean;
/** 两线段关系（精确，闭线段）。proper = 内部真交；touch = 一端落在对方上（含端点重合）；overlap = 共线且重叠（含只共一个端点的情形归 touch）；none = 不交。 */
export type SegRelation = "none" | "proper" | "touch" | "overlap";
export declare function segSeg2d(p1: IPt2, p2: IPt2, q1: IPt2, q2: IPt2): SegRelation;
/**
 * 真交 / 触交的交点（有理数，精确）：p1 + t·(p2−p1)，t = num/den（den > 0 规范化）。只对 segSeg2d ∈ {proper, touch} 且不共线的情形有定义；共线重叠没有单一交点。
 * 返回 BigInt 分子分母（den = cross(p2−p1, q2−q1)）。
 */
export interface Rational {
    num: bigint;
    den: bigint;
}
export declare function intersectParam(p1: IPt2, p2: IPt2, q1: IPt2, q2: IPt2): Rational | null;
/** 有理数比较（两个 den 都 > 0，不用约分）：a < b 是 −1。沿一条边排切点用它。 */
export declare const cmpRational: (a: Rational, b: Rational) => -1 | 0 | 1;
export declare function floorDiv(a: bigint, b: bigint): bigint;
