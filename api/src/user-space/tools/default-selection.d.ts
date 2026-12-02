import type { ContextPopup, ToolCtx, ToolGesture, ToolKeys, PointerSample } from "./tool.ts";
export declare const DEFAULT_SELECTION_KEYS: ToolKeys;
/** 右键：先看点在哪（ContextWhere），再照 CONTEXT_BY_WHERE 那一行交选择那一类的项和选区的指纹。排成哪几栏归中心表（context-menu.ts；2026-12-02 胶囊退役）。 */
export declare function defaultSelectionContext(ctx: ToolCtx, at: PointerSample): ContextPopup | null;
/** 一下按下归默认选择行为：交回这一下的手势；这一下什么都不起（进一层 / 退一层已经写了视图、三击在部件上、没有能读的场景）= null。 */
export declare function defaultSelectionGesture(ctx: ToolCtx, at: PointerSample): ToolGesture | null;
