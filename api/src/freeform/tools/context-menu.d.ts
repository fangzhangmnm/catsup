import type { ContextTarget, PointerSample, SelectionWindowItem, ToolCtx } from "../../user-space/tools/tool.ts";
import type { ShelfEntry } from "../../user-space/command-shelf.ts";
/** 交给上架清单的（菜单就是照这张表生成的）。 */
export declare const FREEFORM_MENU_SHELF: readonly ShelfEntry[];
/** 这一层是自由建模的几何、右键点在这一层自己的点、边、面上：下面的上下文菜单里加的那几行。别的情况 = 空。 */
export declare function freeformContextMenu(ctx: ToolCtx, at: PointerSample, on: ContextTarget): SelectionWindowItem[];
