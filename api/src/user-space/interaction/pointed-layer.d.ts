import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { type PaintLayer } from "../../systems/paint/index.ts";
export interface PointedLayer {
    /** 这张画的图层，从最底下到最上面。 */
    readonly layers: readonly PaintLayer[];
    /** 点着的那一个在 layers 里第几个。 */
    readonly index: number;
    readonly layer: PaintLayer;
}
/** 这个定义的这个语义的 image 里点着的图层。guid 是 null 或者这张画里没有这个图层 = 最上面的那一个。没有画（没有 image、还收着）= null。 */
export declare function pointedLayer(reader: AssetReader, asset: Guid | null, semantic: string, guid: string | null): PointedLayer | null;
