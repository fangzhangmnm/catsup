import { type PoolGeometry } from "../../contract/scene-source.ts";
export interface BevelColumns {
    readonly n0: Int8Array;
    readonly n1: Int8Array;
    readonly n2: Int8Array;
    readonly height: Float32Array;
    readonly thick: Float32Array;
}
/** 几何没交 ring、faceEdges、线的 faces 其中一样 = null（这份几何不倒角）。 */
export declare function bevelColumns(pg: PoolGeometry): BevelColumns | null;
