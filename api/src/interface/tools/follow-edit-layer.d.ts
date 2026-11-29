import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
export interface EditLayerDoc {
    readonly reader: AssetReader;
    readonly gestureOpen: boolean;
    thingsWithRowReferrers(): Guid[];
    releaseRowReferrers(guid: Guid): void;
    onChanges(fn: (c: {
        readonly why: string;
    }) => void): () => void;
}
/** 交回停下的函数（停的是「跟着」这件事；已经建着的反查不动）。 */
export declare function followEditLayer(doc: EditLayerDoc, scene: Guid): () => void;
