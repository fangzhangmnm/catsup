import type { MeshView } from "../kernel/edit-mesh.ts";
import { type V3 } from "./position-adjust/shared.ts";
/** 一圈边环（BMEdgeLoopStore）：点照先后；闭的 = 最后一个点和第一个点之间也有边。co、no 由下面的函数算，没算之前是 0。 */
export interface EdgeLoop {
    verts: number[];
    closed: boolean;
    co: V3;
    no: V3;
}
/** 从给的边里找边环（BM_mesh_edgeloops_find）。edges 照行号升序给（Blender 照网格里边的先后）。分叉的那一串整串不要；只有一个点的不要。 */
export declare function findEdgeLoops(A: MeshView, edges: readonly number[]): EdgeLoop[];
/** 中心（BM_edgeloop_calc_center）：每个点按它前后两条边（当成一圈，开的也接上首尾）的长度加权。 */
export declare function calcCenter(A: MeshView, L: EdgeLoop): void;
/** 法向，Newell（BM_edgeloop_calc_normal）；当成一圈。归一不了 = (0, 0, 1)、交回 false。 */
export declare function calcNormal(A: MeshView, L: EdgeLoop): boolean;
/** 对着一个方向算的法向（BM_edgeloop_calc_normal_aligned）：每条边 dir，加上 dir ×（align × dir）。 */
export declare function calcNormalAligned(A: MeshView, L: EdgeLoop, align: readonly number[]): boolean;
/** 翻过来（BM_edgeloop_flip）：法向取反、点倒过来。 */
export declare function flipLoop(L: EdgeLoop): void;
/** 抄一份（BM_edgeloop_copy）。 */
export declare const copyLoop: (L: EdgeLoop) => EdgeLoop;
/** 几圈排先后（BM_mesh_edgeloops_calc_order）：先取离所有中心的平均最远的那一圈，之后每次取离上一圈最近的。
 *  useNormals = 距离再乘上「两圈有多不对着」（成对桥接用）。要先算好中心（和 useNormals 时的法向）。交回新的先后。 */
export declare function calcOrder(loops: readonly EdgeLoop[], useNormals: boolean): EdgeLoop[];
/** 补点补到 target 个（BM_edgeloop_expand，split = false）：同一个点重复。先整串翻倍到超过一半，再照 BLI_FOREACH_SPARSE_RANGE 撒匀了补。 */
export declare function expandLoop(L: EdgeLoop, target: number): void;
/** 这一圈的边（BM_edgeloop_edges_get）：相邻两点之间那一行；闭的再加首尾那一条。同一个点重复的那一格跳过。 */
export declare function loopEdges(A: MeshView, L: EdgeLoop): number[];
