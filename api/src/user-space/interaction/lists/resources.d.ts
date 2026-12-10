import type { InteractionList } from "./list.ts";
export interface ResourcesDeps {
    /** 读不了的数据，一样一行。 */
    carried(): readonly {
        readonly id: string;
        readonly label: string;
        readonly note: string;
        readonly blocked: string | null;
        readonly cleared: boolean;
    }[];
    /** 清掉 / 放回一样。 */
    toggle(id: string): void;
}
export declare function openResourcesList(d: ResourcesDeps): InteractionList;
