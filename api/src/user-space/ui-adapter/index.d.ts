import type { InteractionUiInterface } from "../interaction/ui-interface.ts";
import type { AdapterPart } from "./part.ts";
export type { AdapterPart } from "./part.ts";
/** 页面上的位置（index.html 的骨架里现成的元素）。 */
export interface UiAdapterPlaces {
    /** 左栏放工具的那一段。 */
    readonly toolbar: HTMLElement;
    readonly undo: HTMLButtonElement;
    readonly redo: HTMLButtonElement;
    /** 提示行：一句话、下面一排键帽。 */
    readonly hint: HTMLElement;
    readonly hintKeys: HTMLElement;
    /** 右上角那一列。 */
    readonly viewColumn: HTMLElement;
    /** 画布：右键弹出的位置是画布本地坐标。 */
    readonly canvas: HTMLElement;
    /** 左上：☰、保存（上岸表第 132 件接上了）、工作台下拉（新程序还没接，灰着）。 */
    readonly menu: HTMLButtonElement;
    readonly save: HTMLButtonElement;
    /** 左上：修改锁的牌子（锁着才露；里面那颗「接着改」是门。上岸表第 134 件）。 */
    readonly lock: HTMLElement;
    readonly modeSelect: HTMLButtonElement;
    /** 右下角：工具仪表盘一条，马后炮那一格叠在它上方（UX 表第 43 件）。 */
    readonly dashboard: HTMLElement;
    /** 左上 ☰ 下面：快捷按键面板（绘制工单第 19 刀，2026-12-12；原来是屏幕上的键那一行）。 */
    readonly quickPanel: HTMLElement;
    /** 左上顶栏下面：现在在哪一层的路径（老程序的面包屑那一格，2026-12-14 接上）。 */
    readonly crumbs: HTMLElement;
    /** 画布外面那一层：推子组的卡片挂在这里（左栏右边，styles.css .fader-bank）。 */
    readonly stage: HTMLElement;
}
/** 装好全部界面零件。交回的一排零件由壳挂到同步点上。
 *  每个零件的 close() 把它装的监听和添的元素收干净：关掉一份文档、照另一份再装一遍，页面上不留上一份的东西（上岸表第 131 件）。 */
export declare function mountUiAdapter(d: {
    readonly ui: InteractionUiInterface;
    readonly places: UiAdapterPlaces; /** 屏幕上的修饰键锁住、放开（☰ 下面的 Shift 钮，切换；壳接到输入模块）。不给 = 钮不露。 */
    readonly latchKey?: (key: "shift", on: boolean) => void;
    /** 顶栏的右键钮点了一下（交成右键音位；壳接到输入模块）。不给 = 钮不露。 */ readonly tapKey?: (key: "menu") => void;
}): readonly AdapterPart[];
