import { type PopupMenuItem } from "./popup-menu.ts";
export interface IconGridCell {
    readonly id: string;
    readonly label: string;
    readonly icon?: string;
    readonly hint?: string;
    readonly recommended?: boolean;
    /** 有 = 点开弹出这几行。 */
    readonly children?: readonly PopupMenuItem<string>[];
    /** 有 = 点开在旁边再出一块同样的格子（「更多编辑」；user 12-02「更多编辑也应该是图形化菜单」）。 */
    readonly grid?: readonly IconGridCell[];
}
export interface IconGridBand {
    readonly title: string;
    readonly cells: readonly (IconGridCell | null)[];
}
export interface IconGridHandle {
    readonly el: HTMLElement;
    dispose(): void;
}
export declare function mountIconGrid(host: HTMLElement, spec: {
    readonly bands: readonly IconGridBand[];
    onPick(id: string): void;
}): IconGridHandle;
