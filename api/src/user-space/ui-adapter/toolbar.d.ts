import type { InteractionUiInterface } from "../interaction/ui-interface.ts";
import type { AdapterPart } from "./part.ts";
export declare function toolbarPart(ui: InteractionUiInterface, el: HTMLElement, holdKey?: (key: "shift", down: boolean) => void): AdapterPart;
