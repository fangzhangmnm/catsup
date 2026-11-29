import type { Json } from "../../document-model/undo/index.ts";
import { DerivedData, type DerivedDataList } from "../base.ts";
declare const ALL = "all";
/** 文件库递进来的两个问法：这样东西和存档点一样吗；存档点上的和现在在的每样东西（不重）。 */
export interface UnsavedAssetsSource {
    same(guid: string): boolean;
    everyone(): Iterable<string>;
}
export declare class UnsavedAssets extends DerivedData<typeof ALL, Set<string>> {
    #private;
    constructor(list: DerivedDataList, src: UnsavedAssetsSource);
    /** 文件库叫：这几样可能和存档点不一样了 / 又一样了（发布之后、存档点挪了之后）。只记，不比。 */
    touched(guids: Iterable<string>): void;
    /** 现在和存档点不一样的东西（活的那一份：拿到就用，不留着）。 */
    now(): ReadonlySet<string>;
    protected compute(): Set<string>;
    protected patch(_key: typeof ALL, v: Set<string>): boolean;
    protected photo(v: Set<string>): Json;
}
export {};
