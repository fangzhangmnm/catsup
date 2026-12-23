import type { IPt3 } from "./lattice.ts";
/** 点 p 到闭线段 [a, b] 的距离和 r 比。a = b 当一个点。 */
export declare function comparePointSegment(p: IPt3, a: IPt3, b: IPt3, r: number): -1 | 0 | 1;
/** 闭线段 [a1, a2] 到闭线段 [b1, b2] 的最近距离和 r 比。平行、共线、相交、退化成点的都算。 */
export declare function compareSegments(a1: IPt3, a2: IPt3, b1: IPt3, b2: IPt3, r: number): -1 | 0 | 1;
