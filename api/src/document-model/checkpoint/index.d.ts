import type { AssetWorkpiece, Guid } from "../asset-workpiece/index.ts";
/** 一样和检查点不一样的东西。type：多了、改了 = 现在的类型；没了 = 检查点上的类型。 */
export interface CheckpointDifference {
    readonly guid: Guid;
    readonly how: "added" | "changed" | "removed";
    readonly type: string;
}
/** 钉出来的一份（等回话）。冻住的。 */
export interface CheckpointPin {
    /** 和检查点不一样的东西：was = 检查点上的类型（那时没有 = null），now = 现在的类型（现在没有 = null）。照 GUID 排。 */
    readonly changed: readonly {
        readonly guid: Guid;
        readonly was: string | null;
        readonly now: string | null;
    }[];
    /** 没有不一样、只动过不算改过的地方、现在还在的东西，和它的类型。照 GUID 排。 */
    readonly touched: readonly {
        readonly guid: Guid;
        readonly type: string;
    }[];
}
export declare class Checkpoint {
    #private;
    /** 建的这一刻就是第一个检查点（工件里现在有什么，检查点上就是什么）。一份文档一个；文档的口建。 */
    constructor(aw: AssetWorkpiece);
    get dirty(): boolean;
    get pending(): CheckpointPin | null;
    differences(): readonly CheckpointDifference[];
    pin(): CheckpointPin;
    confirm(pin: CheckpointPin): void;
    discard(pin: CheckpointPin): void;
}
