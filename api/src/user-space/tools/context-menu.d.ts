import type { ContextBand, ContextFingerprint, ContextPopup, ContextTarget, SelectionWindowItem, ToolCtx } from "./tool.ts";
type Band = "edit" | "part" | "parent" | "modifier" | "select" | "layer";
/** fixed = 编辑的固定段；cell = 摆成格子（编辑里 = 推荐的候选，同时也进「更多编辑」）；more = 只在「更多 ›」里。 */
type Tier = "fixed" | "cell" | "more";
interface Row {
    readonly id: string;
    readonly band: Band;
    readonly tier: Tier;
    /** 共享图标库（assets/icons.svg）里的名字；库里没有的 = 虚线占位，等画。 */
    readonly icon?: string;
    /** 推荐：选区的指纹 → 排名（小的先）。没写 = 不推荐。 */
    readonly rec?: Partial<Record<ContextFingerprint, number>>;
    /** 带下一层的项：点开是同样的图标格子（不是文字菜单）。 */
    readonly grid?: true;
}
/** 中心表。先后 = 格子和「更多 ›」里的先后。id 和交项的那一家写的一样。 */
export declare const CONTEXT_TABLE: readonly Row[];
/** 不分引擎的那几项：删除（空处 = 有东西选着才交）；点在孩子上 = 进到它里面、藏起；空处 = 添加、退一层、全部显示、缩放到全部。 */
export declare function baseContextItems(ctx: ToolCtx, on: ContextTarget): SelectionWindowItem[];
/** 照中心表把各家交的项排成几栏。表里没有的 id = 放进「更多编辑」并在控制台说一声（新加一项忘了登记）。 */
export declare function layoutContextMenu(pop: ContextPopup): ContextBand[];
export {};
