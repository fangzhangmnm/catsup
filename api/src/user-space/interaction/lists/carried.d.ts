import type { InteractionList } from "./list.ts";
export interface CarriedDeps {
    rows(): readonly {
        readonly id: string;
        readonly label: string;
        readonly note: string;
        readonly blocked: string | null;
        readonly cleared: boolean;
    }[];
    toggle(id: string): void;
}
export declare function openCarriedList(d: CarriedDeps): InteractionList;
