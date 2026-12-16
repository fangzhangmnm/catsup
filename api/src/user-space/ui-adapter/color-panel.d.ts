import { type InteractionUiInterface } from "../interaction/ui-interface.ts";
import { type PartPath } from "../../controller/field-parts.ts";
import type { AdapterPart } from "./part.ts";
/** 点了一格颜色的色块：取色面板指着这一格（开着就换成指它，没开就开）。path = 值里的哪一部分（空 = 整个值）。
 *  follow = 不开：本来就指着这一格的话，改指它值里的这一部分（null = 那一格里现在没有点着的）。 */
export declare function pointColorPanel(host: {
    set(group: string, key: string, value: string | number | boolean): void;
}, f: {
    readonly group: string;
    readonly key: string;
}, path?: PartPath | null, follow?: boolean): void;
/** beside = 第一次打开时窗摆在谁的左边（右上角那一列）；人拖过之后照拖到的位置。 */
export declare function colorPanelPart(d: {
    readonly ui: InteractionUiInterface;
    readonly beside: HTMLElement;
}): AdapterPart;
