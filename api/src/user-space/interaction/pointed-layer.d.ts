import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { type PaintLayer, type PaintLayerNode } from "../../systems/paint/index.ts";
export interface PointedLayer {
    /** 这张画的图层树，最外面一级从最底下到最上面。 */
    readonly tree: readonly PaintLayerNode[];
    /** 这张画的图层（压平的，不含组），从最底下到最上面。 */
    readonly layers: readonly PaintLayer[];
    /** 点着的那一个：图层，或者图层组（有 children）。 */
    readonly layer: PaintLayerNode;
    /** 它外面的组，最外面的在前。 */
    readonly groups: readonly PaintLayerNode[];
}
/** 这个定义的这个语义的 image 里点着的图层（或者组）。guid 是 null 或者这张画里没有它 = 最上面的那个图层。没有画（没有 image、还收着）= null。 */
export declare function pointedLayer(reader: AssetReader, asset: Guid | null, semantic: string, guid: string | null): PointedLayer | null;
