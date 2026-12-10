import type { ListAction, ListDisplay } from "../ui-interface.ts";
export interface InteractionList {
    /** 窗开着没有。没开着 = 不排行、display() 交 null。 */
    readonly open: boolean;
    setOpen(on: boolean): void;
    /** 上游（文档、现在在哪一层）或者自己的状态从上次问过以后变过没有。 */
    changed(): boolean;
    /** 这一刻的清单（页签那一格由交互内核添）。没变过 = 交回同一个对象。 */
    display(): Omit<ListDisplay, "pages"> | null;
    /** 一行上的动作。 */
    act(a: ListAction): void;
    close(): void;
}
