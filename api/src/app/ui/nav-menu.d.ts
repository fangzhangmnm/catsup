import { type IconGridBand } from "./icon-grid.ts";
import type { PopupMenuItem } from "./popup-menu.ts";
/** 一层：标题（路径上那一段的字；最外面那一层可以空着）+ 几栏格子或者几行文字。 */
export interface NavLevel {
    readonly title: string;
    readonly bands?: readonly IconGridBand[];
    readonly rows?: readonly PopupMenuItem<string>[];
}
export interface NavMenuHandle {
    readonly el: HTMLElement;
    dispose(): void;
}
export declare function mountNavMenu(host: HTMLElement, spec: {
    readonly root: NavLevel;
    onPick(id: string): void;
}): NavMenuHandle;
export declare function closeNavMenuPopup(): void;
/**
 * 贴着一个钮弹出一份多级菜单（最外面一层 = 几栏格子）。整页同时只开一个；同一个钮再点一次 = 收起。
 * 点了一格（没有下一层的）= onPick(那一格的 id)，然后收起；按在外面 = 收起（按在画布上的那一下只收它，不往下走）；Esc = 收起。
 */
export declare function toggleNavMenuPopup(opts: {
    readonly anchor: HTMLElement;
    readonly bands: readonly IconGridBand[]; /** 第一层还有几行文字（排在格子下面；顶栏的模式下拉、paint target 用，2026-12-12）。 */
    readonly rows?: readonly PopupMenuItem<string>[];
    onPick(id: string): void;
    /** above = 摆在钮的上面；below = 摆在钮的下面（顶栏的钮）；不给 = 摆在钮的旁边。 */ readonly place?: "above" | "below";
}): void;
