import type { InteractionUiInterface } from "../interaction/ui-interface.ts";
import type { AdapterPart } from "./part.ts";
export declare function canvasCursorPart(d: {
    readonly ui: InteractionUiInterface;
    readonly canvas: HTMLElement;
}): AdapterPart;
