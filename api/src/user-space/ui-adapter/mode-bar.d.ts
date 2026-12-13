import type { InteractionUiInterface } from "../interaction/ui-interface.ts";
import type { AdapterPart } from "./part.ts";
/** modeSelect = 顶栏现成的模式下拉。交回的 paintTarget = 新摆的那颗钮（右键钮排在它后面）。 */
export declare function modeBarPart(ui: InteractionUiInterface, modeSelect: HTMLButtonElement): AdapterPart & {
    readonly paintTarget: HTMLButtonElement;
};
