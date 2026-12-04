import type { PopupMenuItem } from "./popup-menu.ts";
export interface IconGridCell {
    readonly id: string;
    readonly label: string;
    readonly icon?: string;
    readonly hint?: string;
    readonly recommended?: boolean;
    readonly look?: "solid" | "hollow";
    /** 灰着，写明为什么（进悬停提示）。灰着的格照样可以点。 */
    readonly disabled?: string;
    /** 只写字、不画图标（本来就没有图标的几选一；不是「图标缺了」的占位）。 */
    readonly text?: true;
    /** 有 = 点开弹出这几行。 */
    readonly children?: readonly PopupMenuItem<string>[];
    /** 有 = 点开在旁边再出一块同样的格子（「更多编辑」；user 12-02「更多编辑也应该是图形化菜单」）。 */
    readonly grid?: readonly IconGridCell[];
}
export interface IconGridBand {
    readonly title: string;
    readonly cells: readonly (IconGridCell | null)[];
    /** 这一栏排成一横排（不折成一行四格；工具仪表盘上只露图标的下拉用，2026-12-03 user「太宽了，能不能一横排icon」）。 */
    readonly row?: boolean;
}
export interface IconGridHandle {
    readonly el: HTMLElement;
    dispose(): void;
}
/** 一格里面的画法：图标（sprite 里没有 = 虚线框 + 名字的第一个字）+ 下面小字 + 右上角键。more = 小字后面跟一个「›」。 */
export declare function iconCellHtml(c: {
    readonly label: string;
    readonly icon?: string;
    readonly hint?: string;
    readonly text?: true;
}, more?: boolean): string;
/** 一格的悬停提示：名字（键；灰着的理由）。 */
export declare function iconCellTitle(c: {
    readonly label: string;
    readonly hint?: string;
    readonly disabled?: string;
}): string;
/** 名字放不下这一格：先缩字号（每次 0.5px，最小 8.5px），还放不下再收字距。要已经挂在页面上才量得出来。 */
export declare function fitIconCellLabel(cell: HTMLElement): void;
/** 把几栏格子画进 host：交回那一块元素。点了一格 = onCell(那一格)；带 children / grid 的格（点开下一层）也只是交回，下一层怎么出归调用的人（./nav-menu.ts：同一个窗里换一层、上面出路径）。 */
export declare function renderIconBands(host: HTMLElement, bands: readonly IconGridBand[], onCell: (c: IconGridCell) => void): HTMLElement;
