import type { MeshView } from "./edit-mesh.ts";
/** 一张面的法向：一圈点的 Newell 法向归一（米的坐标里算）；不到三个角、面积是零 = [0, 0, 0]。不是活的面 = 抛（MeshView 那一头抛）。 */
export declare function faceNormal(view: MeshView, f: number): readonly [number, number, number];
/** 一张面的三角形：环上的位置（相对这张面的第一个角）三个一组写进 out（out 至少 3 ×（角数 − 2）格），交回三角形个数。
 *  每个三角形的绕向 = 这张面的绕向。面积是零、切不开 = 0。不是活的面 = 抛。normal（第六十一刀丙，名字暂定）= 顺手把 faceNormal 那个数写进去（同一次读进来的点，不再读第二遍）。 */
export declare function faceTriangles(view: MeshView, f: number, out: Int32Array | number[], normal?: Float64Array): number;
