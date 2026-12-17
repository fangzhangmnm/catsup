import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { OptionValue } from "../../controller/tool-options.ts";
import { type SelectionWindowItem, type ToolClass, type ToolCtx } from "../../user-space/tools/tool.ts";
interface Ends {
    readonly edge: readonly number[];
    readonly face: readonly number[];
}
type Values = Readonly<Record<string, OptionValue>>;
/** 一项「桥接」（右键的、小页上的）：对选区做。两圈以上、或者外沿有分叉（点了说为什么做不了）才出。面和边可以混选：选着的面夹着的边不算，
 *  剩下面的外沿和另外选的边一起找圈（user 12-16）。atOpen = 弹出那一刻算数的选区；点的那一刻再现读。 */
export declare function bridgeItem(ctx: ToolCtx, g: Guid, atOpen: Ends, start?: Values): SelectionWindowItem | null;
export declare const BRIDGE_TOOL: ToolClass;
export {};
