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
/** 交回 stop（停的是「跟着」这件事；已经建着的反查不动）和 align（现在在哪一层变了时叫）。 */
export declare function followEditLayer(doc: EditLayerDoc, scene: Guid, layerPath: () => readonly string[]): {
    stop(): void;
    align(): void;
};
