import type { Call } from "../document-model/undo/index.ts";
import type { ToolBase } from "../interface/tools/base.ts";
import type { UiPart } from "./ui-sync.ts";
export interface ContextPopupDoc {
    runGesture(calls: readonly Call[], opts: {
        readonly label: string;
    }): unknown;
    lastComments(): readonly {
        readonly code: string;
    }[];
}
export declare function contextPopupPart(d: {
    readonly base: ToolBase;
    readonly doc: ContextPopupDoc;
    readonly canvas: HTMLElement;
    readonly say: (t: string) => void;
    readonly wrote: () => void;
    readonly action: (id: string) => void;
}): UiPart;
