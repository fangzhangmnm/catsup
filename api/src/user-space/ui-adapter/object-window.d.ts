import { type InteractionUiInterface } from "../interaction/ui-interface.ts";
import type { AdapterPart } from "./part.ts";
/** before = 钮插在谁前面（左上那一排）；beside = 第一次打开时窗摆在谁的左边（右上角那一列：层级窗口在左、这扇窗在右，两扇不叠在一起；人拖过之后照拖到的位置）。 */
export declare function objectWindowPart(d: {
    readonly ui: InteractionUiInterface;
    readonly before: HTMLElement;
    readonly beside: HTMLElement;
}): AdapterPart;
