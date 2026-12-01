import { type InteractionUiInterface } from "../interface/interaction/ui-interface.ts";
import type { UiPart } from "./ui-sync.ts";
export declare function contextPopupPart(d: {
    readonly ui: InteractionUiInterface;
    readonly canvas: HTMLElement;
}): UiPart;
