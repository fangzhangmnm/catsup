import { type FloatingWindowGuest, type FloatingWindowHandle, type FloatingWindowSpec, type PanelPos } from "@internal/workbench-elements";
export type { FloatingWindowHandle, PanelPos } from "@internal/workbench-elements";
/** 浮窗的上沿不高过它（CSS px，视口坐标）。 */
export declare const windowTopFloor: () => number;
/** 登记一扇浮窗（界面零件库的 registerFloatingWindow，同一个签名）。 */
export declare function registerFloatingWindow(el: HTMLElement, spec: FloatingWindowSpec): FloatingWindowHandle;
/** 别的库的窗加入前后次序：按在它上面 = 到最前；它打开的时候叫 raise()。显隐、位置、钳制照旧归它自己。 */
export declare function joinWindowStack(el: HTMLElement, id: string, isOpen: () => boolean): FloatingWindowGuest;
/** 一扇窗第一次打开摆在哪：想摆在 want，已经有开着的窗就挪开。self = 这扇窗自己的元素（不和自己比）。 */
export declare function firstSpot(want: PanelPos, size: {
    readonly w: number;
    readonly h: number;
}, self: HTMLElement): PanelPos;
