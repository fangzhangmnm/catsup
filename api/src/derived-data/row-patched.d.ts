import type { AssetReader, DocumentChangeSubscription, Guid } from "../document-model/asset-workpiece/index.ts";
import { DerivedData, type DerivedDataList } from "./base.ts";
export type RowPatchedSource = {
    readonly reader: AssetReader;
    subscribeChanges(want: {
        readonly tables: true;
        readonly rows: true;
    }): DocumentChangeSubscription;
    readonly derived: DerivedDataList;
};
/** 每张看着的表里要重看的行：升序、不重。 */
export type RowsToRevisit<Domain extends string> = Readonly<Record<Domain, Int32Array>>;
export declare abstract class RowPatchedDerivedData<V, Domain extends string> extends DerivedData<Guid, V> {
    #private;
    protected readonly reader: AssetReader;
    /** watched = 表名 → 列名。 */
    protected constructor(name: string, src: RowPatchedSource, watched: Readonly<Record<Domain, readonly string[]>>);
    /** 照现在的表重看这些行，原地补 value。补完要和从头算的一样；抛 = 整份重建。 */
    protected abstract patchRows(value: V, rows: RowsToRevisit<Domain>): void;
    protected patch(g: Guid, value: V): boolean;
}
