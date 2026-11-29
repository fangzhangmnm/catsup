import type { DocumentChangeSubscription, AssetReader, Guid } from "../asset-workpiece/index.ts";
import type { Json } from "../undo/index.ts";
import { type DerivedList } from "../derived/index.ts";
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
    /** 算出来的表的名单：图建的时候自己登记（大刀第十七刀第 1 节）。 */
    readonly derived: DerivedList;
}
export declare function needDepSource(src: DepSource, who: string): void;
/** 依赖图。建的时候在工件上开一本账、从头数一遍；之后每个读先把账上的补进来。 */
export declare class DependencyGraph implements DepReads {
    #private;
    constructor(src: DepSource);
    /** 补账时出过的第一个错（null = 没出过）。出错之后这张表已经从头重算过。 */
    get fault(): {
        readonly error: unknown;
    } | null;
    /** 从头数（load 进来东西之后叫；load 不记账）。抛了 = 读就抛，直到下一次数成。 */
    rebuild(): void;
    /** 不承重：规矩和写之前都不问它（第二十二刀第 1 节）。 */
    get loadBearing(): boolean;
    get discard(): "never";
    /** 拍照：先补账，交这张表现在的样子。 */
    snapshot(): Json;
    /** 照工件现在的样子从头数一份（不动这张表）。 */
    scratch(): Json;
    uses(guid: Guid): readonly RefCount[];
    usedBy(guid: Guid): readonly RefCount[];
    closure(guid: Guid): readonly Guid[];
    userCount(guid: Guid): number;
}
