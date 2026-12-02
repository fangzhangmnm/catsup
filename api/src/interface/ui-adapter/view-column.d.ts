import type { InteractionUiInterface } from "../interaction/ui-interface.ts";
import type { AdapterPart } from "./part.ts";
export declare function viewColumnPart(d: {
    readonly ui: InteractionUiInterface;
    readonly root: HTMLElement;
}): AdapterPart;
