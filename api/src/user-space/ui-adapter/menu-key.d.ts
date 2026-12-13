import type { AdapterPart } from "./part.ts";
/** after = 钮插在谁后面（左上那一排的工作台下拉）。 */
export declare function menuKeyPart(after: HTMLElement, tapKey?: (key: "menu") => void): AdapterPart;
