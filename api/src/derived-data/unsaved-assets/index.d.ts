import type { Json } from "../../document-model/undo/index.ts";
import type { DerivedDataList } from "../base.ts";
import { UnkeyedDerivedData } from "../unkeyed.ts";
/** 检查点递进来的两个问法：这样东西和检查点一样吗；检查点上的和现在在的每样东西（不重）。 */
export interface UnsavedAssetsSource {
    same(guid: string): boolean;
    everyone(): Iterable<string>;
}
export declare class UnsavedAssets extends UnkeyedDerivedData<Set<string>, ReadonlySet<string>> {
    #private;
    constructor(list: DerivedDataList, src: UnsavedAssetsSource);
    /** 检查点叫：这几样可能和检查点不一样了 / 又一样了（发布之后、检查点挪了之后）。只记，不比。 */
    touched(guids: Iterable<string>): void;
    /** 现在和检查点不一样的东西（活的那一份：拿到就用，不留着）。 */
    now(): ReadonlySet<string>;
    protected build(): Set<string>;
    protected apply(v: Set<string>, guids: ReadonlySet<string>): void;
    protected photo(v: Set<string>): Json;
}
