import type { Call } from "../../document-model/undo/index.ts";
type Dom = "point" | "edge" | "face";
/** 选相似：每种图元能比的（type = 命令那一头的名字）。 */
export declare const SIMILAR_MENU: Readonly<Record<Dom, readonly {
    readonly type: string;
    readonly label: string;
}[]>>;
export declare const DOM_LABEL: Readonly<Record<Dom, string>>;
export declare const similarCall: (guid: string, type: string) => Call;
export {};
