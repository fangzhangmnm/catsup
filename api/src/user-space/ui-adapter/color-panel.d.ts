import { type InteractionUiInterface } from "../interaction/ui-interface.ts";
import type { AdapterPart } from "./part.ts";
/** 点了一格颜色的色块：取色面板指着这一格（开着就换成指它，没开就开）。 */
export declare function pointColorPanel(host: {
    set(group: string, key: string, value: string | number | boolean): void;
}, f: {
    readonly group: string;
    readonly key: string;
}): void;
/** beside = 第一次打开时窗摆在谁的左边（右上角那一列）；人拖过之后照拖到的位置。 */
export declare function colorPanelPart(d: {
    readonly ui: InteractionUiInterface;
    readonly beside: HTMLElement;
}): AdapterPart;
