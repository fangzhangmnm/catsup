import type { DocumentChangeSubscription, AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { PairCounts } from "../../document-model/derived/index.ts";
import { DerivedData, type DerivedDataList } from "../base.ts";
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
type Table = PairCounts<Guid, Guid>;
/** 整张图只有一份：这一个键。 */
declare const ALL = "all";
/** 留着的一份：那张表，和 #log 里已经补进它的笔数。 */
interface Kept {
    readonly t: Table;
    seen: number;
}
/** 依赖图：一样派生数据。建的时候订阅文档模型的 JSON 那一栏，问到才数、才补。 */
export declare class DependencyGraph extends DerivedData<typeof ALL, Kept> implements DepReads {
    #private;
    constructor(src: DepSource);
    protected compute(): Kept;
    protected patch(_key: typeof ALL, v: Kept): boolean;
    protected photo(v: Kept): Json;
    uses(guid: Guid): readonly RefCount[];
    usedBy(guid: Guid): readonly RefCount[];
    closure(guid: Guid): readonly Guid[];
    userCount(guid: Guid): number;
}
export {};
