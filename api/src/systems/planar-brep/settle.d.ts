import type { Candidates, Edits, SettleContext, Target, Trace } from "./settle-types.ts";
/** 只写结构，起点是合法的表。失败抛 CommandCanceled，由外层命令一起撤回所有段。 */
export declare function settle(ctx: SettleContext, target: Target, edit: Edits, candidates?: Candidates): Trace;
