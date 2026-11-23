// lib/expansion/parts-read.ts —— 部件的写法认不认得出（大刀第十刀第 1 节）。走法和「谁摆着谁」共用，不往出口上放。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十刀第 1 段）。
// 一样东西的 JSON 最上面的 parts 键 = 一张对着 guid 的清单：[{ guid, of: { ref }, override?: {…}, …别的键 }]。
// 没有 parts 这个键 = 没有部件；不是数组、或者有一项认不出 = 整张认不出（不认一半）。guid 重不重读的时候不查（那是一条规矩）。
import type { Guid } from "../asset-workpiece/index.ts";
import type { Json } from "../undo/index.ts";

export interface PartItem { readonly guid: Guid; readonly of: { readonly ref: Guid }; readonly override?: { readonly [name: string]: Json }; readonly [k: string]: Json | undefined }

export const isObj = (v: unknown): v is { readonly [k: string]: Json } => !!v && typeof v === "object" && !Array.isArray(v);
/** 一项认不认得出：字典、guid 是字符串、of 是恰好一个键 ref 而且值是字符串的字典、override 没写或者是字典。 */
export function readableItem(v: unknown): v is PartItem {
  if (!isObj(v) || typeof v.guid !== "string") return false;
  const of = v.of;
  if (!isObj(of)) return false;
  const ks = Object.keys(of);
  if (ks.length !== 1 || ks[0] !== "ref" || typeof of.ref !== "string") return false;
  return v.override === undefined || isObj(v.override);
}
const EMPTY: readonly PartItem[] = Object.freeze([]);
/** 一份 JSON 的 parts：没有这个键（或者没有这份 JSON）= 空的；认不出 = "unreadable"。交回的是活的。 */
export function partsIn(doc: { readonly [k: string]: Json } | undefined): readonly PartItem[] | "unreadable" {
  if (!doc || !Object.prototype.hasOwnProperty.call(doc, "parts")) return EMPTY;
  const L = doc.parts;
  if (!Array.isArray(L)) return "unreadable";
  for (const it of L) if (!readableItem(it)) return "unreadable";
  return L as unknown as readonly PartItem[];
}
