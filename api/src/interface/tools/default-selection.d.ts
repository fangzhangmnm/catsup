import type { ContextPopup, ToolCtx, ToolGesture, ToolKeys, PointerSample } from "./tool.ts";
export declare const DEFAULT_SELECTION_KEYS: ToolKeys;
/** 右键（user 11-30「以后右键就是上面是胶囊下面是上下文菜单」「选择相关的变成...放在胶囊里面」）：先看点在哪（ContextWhere），再照 CONTEXT_BY_WHERE 那一行弹。
 *  选择那一类全在胶囊里（− 连着的 一圈 一环 … +），下面的菜单留给别的事（命令上架 = UX 表第 5 件）。 */
export declare function defaultSelectionContext(ctx: ToolCtx, at: PointerSample): ContextPopup | null;
/** 一下按下归默认选择行为：交回这一下的手势；这一下什么都不起（进一层 / 退一层已经写了视图、三击在部件上、没有能读的场景）= null。 */
export declare function defaultSelectionGesture(ctx: ToolCtx, at: PointerSample): ToolGesture | null;
