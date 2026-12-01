import type { ContextPopup, PointerSample, SelectionWindowItem, ToolCtx } from "../../interface/tools/tool.ts";
import type { ShelfEntry } from "../../interface/command-shelf.ts";
/** 交给上架清单的（菜单就是照这张表生成的）。 */
export declare const FREEFORM_MENU_SHELF: readonly ShelfEntry[];
/** 这一层是自由建模的几何、右键点在选区或图元上（不是空处）：下面的上下文菜单里加的那几行。别的情况 = 空。 */
export declare function freeformContextMenu(ctx: ToolCtx, at: PointerSample, where: ContextPopup["where"]): SelectionWindowItem[];
