// src/systems/modifiers/property.ts —— modifiers 这个 property：名字、定义的号、值长什么样、怎么读成一个一个条目。
// created 2026-12-07 by Claude Fable 5.2（修改器工单第 2 刀）。
// 值（user 12-06：「如果property是一个dict的话，那么修改器里面放的就是一个list of dicts. 对顺序敏感，可以重复」）：
//   "modifiers": { "items": [ { "guid": "…", "type": "mirror", "scope": "attributes", "enabled": true, "_version": "1.0.0", "params": { "axis": "x" } }, … ] }
//   · 清单放 items（和 parts 同一个写法）；有先后；同一种可以放两个。
//   · 每个条目一个 guid（家规：文件里条目的身份用 GUID，不用序号）。
//   · scope、enabled、params 里的每一格都明写，没有「没写 = 默认」（家规硬规则 #9）。
//   · _version = 这一种修改器的参数的号，归那一种修改器自己管（内部的号用下划线）。
// 元婴只知道 modifiers 是一个 property（真相，进文件、进撤销），不知道它的意思。它的意思是修改器系统定的，所以定义（名字 → 号）写在这里，随登记单交给文档的口。
import { parseVersion, version, type Version } from "../../backward-compatibility/index.ts";
import type { Json } from "../../document-model/undo/index.ts";

/** property 的名字。 */
export const MODIFIERS = "modifiers";
/** 清单在值里的哪个键。 */
export const MODIFIER_ITEMS = "items";
/** 条目里的键。 */
export const ITEM = Object.freeze({ guid: "guid", type: "type", scope: "scope", enabled: "enabled", version: "_version", params: "params" } as const);
/** modifiers 这个 property 的定义现在的号（条目的四格系统的键和清单的样子；每种修改器的参数的号不在这里）。 */
export const MODIFIERS_VERSION: Version = version(1, 0, 0);

type Dict = { readonly [k: string]: Json };
const isDict = (v: unknown): v is Dict => !!v && typeof v === "object" && !Array.isArray(v);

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
export type ModifierSlot = { readonly item: ModifierItem } | { readonly unreadable: string; readonly guid: string | null };

/** 一个 property 的值 → 清单里的一格一格，照先后。没写这个 property = 空；整个值的样子不对 = "unreadable"。 */
export function readModifiers(value: Json | undefined): readonly ModifierSlot[] | "unreadable" {
  if (value === undefined) return [];
  if (!isDict(value) || !Array.isArray(value[MODIFIER_ITEMS])) return "unreadable";
  return (value[MODIFIER_ITEMS] as readonly Json[]).map((raw): ModifierSlot => {
    if (!isDict(raw)) return { unreadable: "the item is not a dictionary", guid: null };
    const guid = typeof raw[ITEM.guid] === "string" ? (raw[ITEM.guid] as string) : null;
    if (guid === null) return { unreadable: "the item has no guid", guid };
    if (typeof raw[ITEM.type] !== "string" || !raw[ITEM.type]) return { unreadable: "the item has no type", guid };
    if (typeof raw[ITEM.scope] !== "string") return { unreadable: "the item has no scope", guid };
    if (typeof raw[ITEM.enabled] !== "boolean") return { unreadable: "the item has no enabled", guid };
    const v = parseVersion(raw[ITEM.version]);
    if (!v) return { unreadable: "the item has no _version", guid };
    if (!isDict(raw[ITEM.params])) return { unreadable: "the item has no params", guid };
    return { item: { guid, type: raw[ITEM.type] as string, scope: raw[ITEM.scope] as string, enabled: raw[ITEM.enabled] as boolean, version: v, params: raw[ITEM.params] as Dict } };
  });
}
