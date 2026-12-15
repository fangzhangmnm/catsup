import type { ListAction, ListDisplay } from "../ui-interface.ts";
import type { OptionValue } from "../../../controller/tool-options.ts";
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
    /** 一行的抽屉里的一格字段改了（行的 drawer 里的那一格，set(LIST_GROUP, key, 值) 进来；绘制工单第 33 刀）。没有字段的清单不写。 */
    set?(key: string, value: OptionValue): void;
    close(): void;
}
