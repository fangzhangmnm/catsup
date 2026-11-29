import type { UiPart } from "./ui-sync.ts";
import type { ToolBase } from "../interface/tools/base.ts";
export interface AfterthoughtPanelDeps {
    /** 画这一块的地方（index.html 的 #afterStrip）。 */
    readonly root: HTMLElement;
    /** 装它的右下小窗（#vcb）。 */
    readonly panel: HTMLElement;
    readonly base: Pick<ToolBase, "state" | "cursor" | "changeAfterthought">;
}
export declare function afterthoughtPart(d: AfterthoughtPanelDeps): UiPart;
