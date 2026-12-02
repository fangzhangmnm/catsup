import type { PickHit } from "../../systems/pick/index.ts";
import type { ContextTarget, SelectionWindowItem, ToolCtx } from "./tool.ts";
/** 不分引擎的那几份。element 交空（归这一层的引擎）。hit = 右键点中的（child 时用它的路径找是哪个孩子）。 */
export declare function baseContextMenu(ctx: ToolCtx, on: ContextTarget, hit: PickHit | null): SelectionWindowItem[];
