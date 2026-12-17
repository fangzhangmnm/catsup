import { type FloatingWindowGuest, type FloatingWindowHandle, type FloatingWindowSpec, type PanelPos } from "@internal/workbench-elements";
/** 浮窗标题栏上的页签条（零件库 tab-strip，带「»」）从这里转出：浮窗壳要的零件库的东西都经这一个文件（2026-12-14，下拉第一级的页签和浮窗标题栏共用这一份）。 */
export { createTabStrip } from "@internal/workbench-elements";
import { type WindowEntry } from "../../user-space/input-abstraction/index.ts";
export type { FloatingWindowHandle, PanelPos } from "@internal/workbench-elements";
/** 浮窗的上沿不高过它（CSS px，视口坐标）。 */
export declare const windowTopFloor: () => number;
/** 登记时的声明：弹窗开着时这扇窗留不留（不写 = 不留：先藏起、弹窗关了放回来）。 */
export interface WindowStance {
    readonly keepDuringDialog?: true; /** 窗自己的键（⑤）。 */
    readonly key?: NonNullable<WindowEntry["key"]>;
}
/** 一扇窗「要不要开着」：说几遍都一样。 */
export interface WindowSwitch {
    setWanted(open: boolean): void;
    wanted(): boolean;
}
/** 弹窗开了 / 关了（弹窗的适配器照 display.dialog 叫）。 */
export declare function holdForDialog(on: boolean): void;
/** 登记一扇浮窗（界面零件库的 registerFloatingWindow，同一个签名）。交回的 open / close / toggle / isOpen 说的是「要不要开着」，经上面那一条规矩才到库的开关。 */
export declare function registerFloatingWindow(el: HTMLElement, spec: FloatingWindowSpec, stance?: WindowStance): FloatingWindowHandle;
/** 别的库的窗（参考窗）：加入前后次序（按在它上面 = 到最前），并且把开关交给窗口系统拨——show = 怎么设那扇窗自己的开关；它的主人经交回的 setWanted 说要不要开着。
 *  位置、大小、钳制照旧归它自己。 */
export declare function joinWindowStack(el: HTMLElement, id: string, show: (on: boolean) => void, stance?: WindowStance): FloatingWindowGuest & WindowSwitch;
/** 一扇窗第一次打开摆在哪：想摆在 want，已经有开着的窗就挪开。self = 这扇窗自己的元素（不和自己比）。 */
export declare function firstSpot(want: PanelPos, size: {
    readonly w: number;
    readonly h: number;
}, self: HTMLElement): PanelPos;
