import { type Version } from "../../backward-compatibility/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
/** property 的名字。 */
export declare const MODIFIERS = "modifiers";
/** 清单在值里的哪个键。 */
export declare const MODIFIER_ITEMS = "items";
/** 条目里的键。 */
export declare const ITEM: Readonly<{
    readonly guid: "guid";
    readonly type: "type";
    readonly scope: "scope";
    readonly enabled: "enabled";
    readonly version: "_version";
    readonly params: "params";
}>;
/** modifiers 这个 property 的定义现在的号（条目的四格系统的键和清单的样子；每种修改器的参数的号不在这里）。 */
export declare const MODIFIERS_VERSION: Version;
type Dict = {
    readonly [k: string]: Json;
};
/** 读出来的一个条目。 */
export interface ModifierItem {
    readonly guid: string;
    readonly type: string;
    readonly scope: string;
    readonly enabled: boolean;
    /** 这一种修改器的参数的号。 */
    readonly version: Version;
    readonly params: Dict;
}
/** 清单里的一格：读得懂 = 条目；读不懂（少了系统的那几格、样子不对）= 原因。读不懂的带着、不算，别的照算。 */
export type ModifierSlot = {
    readonly item: ModifierItem;
} | {
    readonly unreadable: string;
    readonly guid: string | null;
};
/** 一个 property 的值 → 清单里的一格一格，照先后。没写这个 property = 空；整个值的样子不对 = "unreadable"。 */
export declare function readModifiers(value: Json | undefined): readonly ModifierSlot[] | "unreadable";
export {};
