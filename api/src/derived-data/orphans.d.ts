import type { Guid } from "../document-model/asset-workpiece/index.ts";
import type { DerivedDataInput, DerivedDataMark } from "./base.ts";
/** 一份几何「有没有部件摆着」翻转了：placed = false 是刚刚没有部件摆了，true 是又有了。次数从 2 变 1 这种不报。 */
export interface PlacementTurn {
    readonly asset: Guid;
    readonly placed: boolean;
}
/** 交「有没有部件摆着」翻转的输入；"all" = 说不出是哪几份（部件图整份从头算过），全部可能变了。 */
export type PlacementTurns = DerivedDataInput<readonly PlacementTurn[] | "all">;
/** 听 PlacementTurns 的翻法：刚刚没有部件摆了、而且留着 = 放掉；"all" = 留着的全部放掉（下一次问到重算，只会慢）。又有部件摆了 = 不用做什么（问到才算）。 */
export declare function releaseOrphans(turns: readonly PlacementTurn[] | "all", mark: DerivedDataMark<Guid>): void;
