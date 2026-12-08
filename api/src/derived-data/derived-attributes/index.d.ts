import type { AssetReader, AssetTouched, DocumentChangeSubscription, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { type AttributeTables } from "../../utilities/attribute-tables/index.ts";
import { DerivedData, type DerivedDataInput, type DerivedDataList } from "../base.ts";
/** 一个定义的那一份。 */
export interface DerivedAttributesOf {
    /** 回得到存着的那一份：从头数，每一步给的来历都是「行原样不动」或者「每一行照着一个」的最长那一段的结果。 */
    readonly traceable: AttributeTables;
    /** 最后那一份：清单走完的结果。和 traceable 是同一个对象 = 没有「有新造的行」的步骤。 */
    readonly final: AttributeTables;
    /** 这一份表的这种图元每一行的来历：存着的哪一行（回不到 = −1）。null = 行原样不动（行号就是存着的行号）。 */
    origin(which: "traceable" | "final", domain: string): Int32Array | null;
}
type Src = {
    readonly reader: AssetReader;
    subscribeChanges(want: {
        readonly json?: boolean;
        readonly tables?: boolean;
    }): DocumentChangeSubscription;
    readonly derived: DerivedDataList;
};
/** 一份文档上的 derived attributes = 一样派生数据（名单上叫 DerivedAttributes）。一个定义一份。
 *  听谁 = 文档模型的表；怎么派生 = 这一刀：原样递过去。 */
export declare class DerivedAttributes extends DerivedData<Guid, DerivedAttributesOf> {
    #private;
    /** 账：交出去的表哪里写过（见文件头）。别的派生数据 listen(它, …)，拿到的是一样东西一个 AssetTouched。 */
    readonly tablesTouched: DerivedDataInput<ReadonlyMap<Guid, AssetTouched>>;
    constructor(src: Src);
    protected compute(g: Guid): DerivedAttributesOf;
    protected photo(v: DerivedAttributesOf): Json;
}
export {};
