import type { Json } from "../../document-model/undo/index.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { CommandContext } from "./registry.ts";
/** 统筹的命令上转手的那一个参数。 */
export declare const ARRIVAL_OPTIONS: {
    readonly schema: {
        readonly kind: "json";
    };
    readonly optional: true;
    readonly doc: "For the commands that systems declare for faces arriving in another definition (they bring along what hangs on the faces: paint, modifiers): a dictionary keyed by the declaring module's prefix (paint, modifier); each value is handed as it is to that module's command as its options (see paint.faces_arrived, modifier.faces_arrived). A key that is not a declaring module = nothing is done (badArgs).";
};
/** arrival_options 是不是一个字典、键是不是都有人认领；不是 = 抛 CommandCanceled(badArgs)。统筹的命令在动手之前叫一次（查不过 = 一格没写）。 */
export declare function checkArrivalOptions(ctx: CommandContext, cmd: string, options: Json | undefined): void;
/** face 到了另一个定义：照声明逐家叫。faces 空、from 和 dest 是同一个 = 不叫。有一家没做 = 抛它说的那一句（外面那一条跟着整条不做）。 */
export declare function announceFacesArrived(ctx: CommandContext, arrived: {
    readonly from: Guid;
    readonly dest: Guid;
    readonly faces: readonly number[] | undefined;
    readonly moved: boolean;
}, options: Json | undefined): void;
