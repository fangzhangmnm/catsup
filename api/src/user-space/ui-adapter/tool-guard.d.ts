import type { InteractionUiInterface } from "../interaction/ui-interface.ts";
import type { AdapterPart } from "./part.ts";
/** parent = 画布外面那一层（横幅挂在里面，上面居中；styles.css .tool-guard）。 */
export declare function toolGuardPart(ui: InteractionUiInterface, parent: HTMLElement): AdapterPart;
