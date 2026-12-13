import type { InteractionUiInterface } from "../interaction/ui-interface.ts";
import type { AdapterPart } from "./part.ts";
export declare function quickPanelPart(ui: InteractionUiInterface, el: HTMLElement, latchKey?: (key: "shift", on: boolean) => void): AdapterPart;
