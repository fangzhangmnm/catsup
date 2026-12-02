import type { ContextTarget, SelectionWindowItem, ToolCtx } from "./tool.ts";
/** 不分引擎的那几份。element 交空（归这一层的引擎）。 */
export declare function baseContextMenu(ctx: ToolCtx, on: ContextTarget): SelectionWindowItem[];
