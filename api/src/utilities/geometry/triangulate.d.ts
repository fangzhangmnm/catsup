import { type Pt } from "../exact-math/vec3.ts";
type Tri = [number, number, number];
/**
 * 一个环（P 里前 m 个点，三个数一个点，米）沿单位法向 n 压平了切三角：环上的位置三个一组写进 out，交回三角形个数。
 * 绕向不保证（叫的人自己对着法向摆）。切不出来（压平之后面积是零之类）= 0。
 */
export declare function triangulateRing(P: ArrayLike<number>, m: number, n: ArrayLike<number>, out: Int32Array | number[]): number;
type Orientation = (a: number, b: number, c: number) => number;
/**
 * 按存着的平面投影、切外圈和洞。P 的前 m 个三元组和 plane 的三个三元组都是整数格。
 * holes 给 P 中各洞首的相对角下标（不乘 3）；planeOffset 指向 plane 中这张面的第一个数。
 * out 至少容纳 3 × (m + 2h − 2) 个下标。真桥两侧、缝的各次经过都有不同下标。
 * 切不全时回 0，不交部分覆盖。normal 随外圈的绕向，原始三维位置由调用者保留。
 */
export declare function planarFaceTriangles(P: ArrayLike<number>, m: number, holes: readonly number[], plane: ArrayLike<number>, planeOffset: number, out: Int32Array, normal: Float64Array): number;
/**
 * Lawson 翻边：反复把「不是约束边、两侧三角形的并是严格凸四边形、不满足空圆准则」的对角线翻过来，直到没有可翻的。
 * q = 压平的点；tris = 下标三元组；constrained = 不许翻的边（键 = 小下标-大下标）。边按键排序扫 = 结果和输入的次序无关地确定。
 */
export declare function delaunayFlips(q: readonly Pt[], tris: readonly Tri[], constrained: ReadonlySet<string>, orient?: Orientation): Tri[];
export {};
