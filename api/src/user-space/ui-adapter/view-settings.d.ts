import { type InteractionUiInterface } from "../interaction/ui-interface.ts";
import type { AdapterPart } from "./part.ts";
/** beside = 第一次打开时窗摆在谁的左边（右上角那一列）。 */
export declare function viewSettingsPart(d: {
    readonly ui: InteractionUiInterface;
    readonly beside: HTMLElement;
}): AdapterPart;
