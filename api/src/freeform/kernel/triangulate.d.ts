import { type Pt } from "../../../lib/exact-math/vec3.ts";
type Tri = [number, number, number];
/**
 * 一个环（P 里前 m 个点，三个数一个点，米）沿单位法向 n 压平了切三角：环上的位置三个一组写进 out，交回三角形个数。
 * 绕向不保证（叫的人自己对着法向摆）。切不出来（压平之后面积是零之类）= 0。
 */
export declare function triangulateRing(P: ArrayLike<number>, m: number, n: ArrayLike<number>, out: Int32Array | number[]): number;
/**
 * Lawson 翻边：反复把「不是约束边、两侧三角形的并是严格凸四边形、不满足空圆准则」的对角线翻过来，直到没有可翻的。
 * q = 压平的点；tris = 下标三元组；constrained = 不许翻的边（键 = 小下标-大下标）。边按键排序扫 = 结果和输入的次序无关地确定。
 */
export declare function delaunayFlips(q: readonly Pt[], tris: readonly Tri[], constrained: ReadonlySet<string>): Tri[];
export {};
