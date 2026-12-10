import type { DocumentChangeSubscription, AssetReader, AssetTouched, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { PairCounts } from "../pair-counts.ts";
import type { DerivedDataList } from "../base.ts";
import { UnkeyedDerivedData } from "../unkeyed.ts";
export interface RefCount {
    readonly guid: Guid;
    readonly count: number;
}
export interface DepReads {
    /** 它直接指着谁、各几次（照 guid 排）。指着不在的东西也列着。 */
    uses(guid: Guid): readonly RefCount[];
    /** 谁直接指着它、各几次（照 guid 排）。 */
    usedBy(guid: Guid): readonly RefCount[];
    /** 它用到的全部：一层一层走到底，不含它自己，绕回来不死循环，不在的也列着（到它为止）。照 guid 排。 */
    closure(guid: Guid): readonly Guid[];
    /** 几样别的东西直接指着它（自己指自己不算）。 */
    userCount(guid: Guid): number;
    /** 谁用归属的引用直接指着它、各几次（照 guid 排）。 */
    ownedBy(guid: Guid): readonly RefCount[];
    /** 它沿归属的引用一层一层走到的全部：不含它自己，绕回来不死循环，只列在的（不在的到它为止、不列）。照 guid 排。 */
    ownClosure(guid: Guid): readonly Guid[];
}
/** 依赖图读的源：工件就是一个（reader + 开一本账）。 */
export interface DepSource {
    readonly reader: AssetReader;
    /** 只要 JSON 那一栏（第二十三刀第 2 节）。 */
    subscribeChanges(want: {
        readonly json: true;
    }): DocumentChangeSubscription;
    /** 派生数据的名单：图建的时候自己登记（大刀第十七刀第 1 节）。 */
    readonly derived: DerivedDataList;
}
export declare function needDepSource(src: DepSource, who: string): void;
type Account = ReadonlyMap<Guid, AssetTouched>;
/** all = 两种写法的引用都记；own = 只记归属的引用。 */
interface Table {
    readonly all: PairCounts<Guid, Guid>;
    readonly own: PairCounts<Guid, Guid>;
}
/** 依赖图：一样派生数据（整份只有一份）。建的时候订阅文档模型的 JSON 那一栏，问到才数、才补。 */
export declare class DependencyGraph extends UnkeyedDerivedData<Table, Account> implements DepReads {
    #private;
    constructor(src: DepSource);
    protected build(): Table;
    protected apply(t: Table, account: Account): void;
    protected photo(t: Table): Json;
    uses(guid: Guid): readonly RefCount[];
    usedBy(guid: Guid): readonly RefCount[];
    ownedBy(guid: Guid): readonly RefCount[];
    ownClosure(guid: Guid): readonly Guid[];
    closure(guid: Guid): readonly Guid[];
    userCount(guid: Guid): number;
}
export {};
