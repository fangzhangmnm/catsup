import type { ApiCall } from "../../systems/api/index.ts";
import type { CommandComment } from "../../document-model/undo/index.ts";
import type { DialogDoc } from "./dialog.ts";
export interface FieldDragDeps {
    readonly doc: DialogDoc & {
        lastComments(): readonly CommandComment[];
    };
    say(text: string): void;
    refuse(text: string): void;
}
export interface FieldStepSaid {
    readonly done?: string;
    readonly unchanged?: string;
    readonly refused?: string;
}
export interface FieldDrag {
    /** 有一格正拖着、手势开着。 */
    readonly open: boolean;
    /** 一下 set：go = 照老路走到那一家。 */
    set(group: string, key: string, changing: boolean, go: () => void): void;
    /** 那一家在 go 里交了一串调用。null = 这一下不归这里（没有拖着），照旧跑成一步；不然 = 跑成了没有。 */
    step(calls: readonly ApiCall[], label: string, said?: FieldStepSaid): boolean | null;
    /** 没等到松手就落定。没有拖着 = 什么都不做。 */
    settle(): void;
    /** 取消：像没拖过。 */
    cancel(): void;
    /** 页面上有新的一下按下：拖着的落定，不再等上一次的松手。 */
    pressed(): void;
}
export declare function openFieldDrag(d: FieldDragDeps): FieldDrag;
