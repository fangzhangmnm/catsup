import type { InteractionUiInterface } from "../interaction/ui-interface.ts";
import type { AdapterPart } from "./part.ts";
import { type ViewNavigation } from "./view-column.ts";
export type { AdapterPart } from "./part.ts";
export type { ViewNavigation } from "./view-column.ts";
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
    /** 左上：☰、保存、工作台下拉（新程序还没接，灰着）。 */
    readonly menu: HTMLButtonElement;
    readonly save: HTMLButtonElement;
    readonly modeSelect: HTMLButtonElement;
}
/** 装好全部界面零件。交回的一排零件由壳挂到同步点上。 */
export declare function mountUiAdapter(d: {
    readonly ui: InteractionUiInterface;
    readonly nav: ViewNavigation;
    readonly places: UiAdapterPlaces;
}): readonly AdapterPart[];
