import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
export interface EditLayerDoc {
    readonly reader: AssetReader;
    readonly gestureOpen: boolean;
    enterEditTime(guid: Guid): string | null;
    leaveEditTime(guid: Guid): void;
    editTimeThings(): Guid[];
    onChanges(fn: (c: {
        readonly why: string;
    }) => void): () => void;
}
/** 交回停下的函数（停下不出编辑态：停的是「跟着」这件事）。 */
export declare function followEditLayer(doc: EditLayerDoc, scene: Guid): () => void;
