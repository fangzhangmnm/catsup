import type { EditMesh, MeshView } from "../kernel/edit-mesh.ts";
import { type SubdivideFalloff, type SubdivideResult } from "./subdivide-edges.ts";
export interface LoopCutOptions {
    /** 切几个环（≥ 1）。Blender number_cuts。 */
    readonly cuts?: number;
    /** 平滑（Blender smoothness，默认 0）。 */
    readonly smooth?: number;
    /** 平滑的衰减（Blender falloff，默认 inverse_square）。 */
    readonly falloff?: SubdivideFalloff;
    /** 切完沿边滑多少（−1 到 1，0 = 不滑；Blender 边滑的 factor）。 */
    readonly factor?: number;
}
export interface LoopCutResult extends SubdivideResult {
    /** 走出来的那一圈边（切之前的行，照走的先后）。 */
    readonly ring: readonly number[];
    /** 起头那条边只有线、没有面（Blender is_edge_wire）。 */
    readonly wire: boolean;
    /** 起头那条边旁边没有一张四边形（Blender is_single：只切这一条边）。 */
    readonly single: boolean;
}
/** 边环（BMW_EDGERING）：从 start 出发，隔着四边形一直走到对边，两头都走到头（闭合的环走一整圈）。交回边，照走的先后。 */
export declare function edgeRing(A: MeshView, start: number): number[];
/** 每条环上的边哪一头算「A 边」：相邻两条在同一张四边形里相对，A 头和 A 头之间有一条边；起头那条边的 A 头 = 它写的第一个点。 */
export declare function ringSides(A: MeshView, ring: readonly number[], start: number): Map<number, number>;
/** 环切（ringsel_finish + 边滑）。start 不是活的边 = 抛。 */
export declare function loopCut(A: EditMesh, start: number, o?: LoopCutOptions): LoopCutResult;
