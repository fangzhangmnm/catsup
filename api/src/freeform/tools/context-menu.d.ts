import type { ContextTarget, PointerSample, SelectionWindowItem, ToolCtx } from "../../user-space/tools/tool.ts";
import type { ShelfEntry } from "../../user-space/command-shelf.ts";
/** 交给上架清单的（菜单就是照这张表生成的）。 */
export declare const FREEFORM_MENU_SHELF: readonly ShelfEntry[];
/** 这一层是自由建模的几何、右键点在这一层自己的点、边、面上：交的那几项。排在哪一栏、什么选区下推荐，照 id 查中心表（src/user-space/tools/context-menu.ts，2026-12-02）。别的情况 = 空。 */
export declare function freeformContextMenu(ctx: ToolCtx, at: PointerSample, on: ContextTarget): SelectionWindowItem[];
/** 键表认出的动作里归自由建模的那几个（M = merge.menu → 合并那一组；J = mesh.connect → 连线那一项）：交回的项和右键菜单里的是同一份。
 *  这一层不是自由建模的几何、或者不是这几个动作 = null。 */
export declare function freeformKeyItems(ctx: ToolCtx, at: PointerSample, action: string): SelectionWindowItem[] | null;
