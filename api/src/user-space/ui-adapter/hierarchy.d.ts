import { type InteractionUiInterface } from "../interaction/ui-interface.ts";
import type { AdapterPart } from "./part.ts";
/** 大纲窗里 row 那一行的钉子（右键弹出来的窗钉在它上面）：窗整页只有一扇，所以不分哪一张清单；窗还没建 = null。 */
export declare function listRowAnchor(row: string): HTMLElement | null;
/** before = 钮插在谁前面（左上那一排）。 */
export declare function hierarchyPart(d: {
    readonly ui: InteractionUiInterface;
    readonly before: HTMLElement;
}): AdapterPart;
