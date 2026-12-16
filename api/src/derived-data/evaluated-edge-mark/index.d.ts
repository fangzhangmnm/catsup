import type { AssetReader, DocumentChangeSubscription, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { DerivedDataList } from "../base.ts";
type Src = {
    readonly reader: AssetReader;
    subscribeChanges(want: {
        readonly json?: boolean;
        readonly tables?: boolean;
    }): DocumentChangeSubscription;
    readonly derived: DerivedDataList;
};
/** 这一列（边上的布尔）是 1 的存着的边。拿到就用，不留着。 */
export declare function evaluatedEdgeMark(doc: Src, asset: Guid, column: string): ReadonlySet<number>;
export {};
