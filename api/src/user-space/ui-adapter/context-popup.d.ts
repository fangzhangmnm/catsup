import { type InteractionUiInterface } from "../interaction/ui-interface.ts";
import type { AdapterPart } from "./part.ts";
export declare function contextPopupPart(d: {
    readonly ui: InteractionUiInterface;
    readonly canvas: HTMLElement;
}): AdapterPart;
/** 跟着选区的小页（UX 表第 74 件）：display.page 有 = 一张几个钮的小页钉在选区旁边；点一个钮 = act(那一项的 id)。 */
export declare function selectionPagePart(d: {
    readonly ui: InteractionUiInterface;
    readonly canvas: HTMLElement;
}): AdapterPart;
