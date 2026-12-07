import { type InteractionUiInterface } from "../interaction/ui-interface.ts";
import type { AdapterPart } from "./part.ts";
/** before = 钮插在谁前面（左上那一排）。 */
export declare function hierarchyPart(d: {
    readonly ui: InteractionUiInterface;
    readonly before: HTMLElement;
}): AdapterPart;
