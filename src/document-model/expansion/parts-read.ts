// src/document-model/expansion/parts-read.ts —— 部件的写法认不认得出（大刀第十刀第 1 节）。走法和「谁摆着谁」共用，不往出口上放。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十刀第 1 段）。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十九刀）：部件里那一格 of 改叫 asset（user 1.568）；存着旧字 of 的一项 = 认不出。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第二十刀第 3 段，统筹定）：身份是空字符串的一项 = 认不出（数本来就认不出），和命令点一个部件的要求（非空字符串）对齐。
// 一样东西的 property parts = { "items": 一张对着 guid 的清单 }：items = [{ guid, asset: { ref }, override?: {…}, …别的键 }]。
//   （2026-12-04 夜，Claude Fable 5.2；user 12-04：property 的值是字典——清单从 parts 的值本身搬进 parts 的字段 items。parts 这个块里别的键留在原处、不看。）
// 没有 parts 这个 property、parts 里没有 items = 没有部件；parts 不是字典、items 不是数组、或者有一项认不出 = 整张认不出（不认一半）。
// guid 重不重读的时候不查（那是一条规矩）。override 里每个键是一个 property 的名字，值和 asset 自己的那个 property 一个样子（字典），不带号。
import type { Guid } from "../asset-workpiece/index.ts";
import { version, type Version } from "../../backward-compatibility/index.ts";
import type { Json, JsonPath } from "../undo/index.ts";
/** 部件清单住的那个 property 的名字，和清单在它里面的那个字段。两个名字只写在这里。 */
export const PARTS = "parts", ITEMS = "items";
/** 部件清单在一样东西的 JSON 里的地址：写清单里的项（按 guid）都从这里起。 */
export const PARTS_AT: JsonPath = Object.freeze([PARTS, ITEMS]) as JsonPath;
/** property parts 的定义：名字 → 现在的号。 */
export const PARTS_DEFINITION: Readonly<Record<string, Version>> = Object.freeze({ [PARTS]: version(1, 0, 0) });

export interface PartItem { readonly guid: Guid; readonly asset: { readonly ref: Guid }; readonly override?: { readonly [name: string]: Json }; readonly [k: string]: Json | undefined }

export const isObj = (v: unknown): v is { readonly [k: string]: Json } => !!v && typeof v === "object" && !Array.isArray(v);
/** 一项认不认得出：字典、guid 是非空的字符串（和命令点一个部件的要求对齐，第二十刀）、asset 是恰好一个键 ref 而且值是字符串的字典、override 没写或者是字典。 */
export function readableItem(v: unknown): v is PartItem {
  if (!isObj(v) || typeof v.guid !== "string" || v.guid === "") return false;
  const asset = v.asset;
  if (!isObj(asset)) return false;
  const ks = Object.keys(asset);
  if (ks.length !== 1 || ks[0] !== "ref" || typeof asset.ref !== "string") return false;
  return v.override === undefined || isObj(v.override);
}
const EMPTY: readonly PartItem[] = Object.freeze([]);
const has = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);
/** 一份 JSON 的部件清单本身（parts 的 items）：没有 parts、parts 里没有 items = "none"；parts 不是字典、items 不是数组 = "unreadable"；不看里面的项。 */
export function partListIn(doc: { readonly [k: string]: Json } | undefined): readonly Json[] | "none" | "unreadable" {
  if (!doc || !has(doc, PARTS)) return "none";
  const P = doc[PARTS];
  if (!isObj(P)) return "unreadable";
  if (!has(P, ITEMS)) return "none";
  const L = P[ITEMS];
  return Array.isArray(L) ? L : "unreadable";
}
/** 一份 JSON 的 parts：没有这个 property、里面没有 items（或者没有这份 JSON）= 空的；认不出 = "unreadable"。交回的是活的。 */
export function partsIn(doc: { readonly [k: string]: Json } | undefined): readonly PartItem[] | "unreadable" {
  const L = partListIn(doc);
  if (L === "none") return EMPTY;
  if (L === "unreadable") return "unreadable";
  for (const it of L) if (!readableItem(it)) return "unreadable";
  return L as unknown as readonly PartItem[];
}

// ---- 大刀第十四刀第 2.2 节：部件这件事上「哪些主人变了」只认一次（edited 2026-11-23 by Claude Opus 5.5）----
type PStep = string | { readonly by: string; readonly is: string | number };
export interface PartChanges {
  readonly roster: ReadonlySet<Guid>;
  readonly placing: ReadonlySet<Guid>;
  readonly items: ReadonlyMap<Guid, ReadonlySet<Guid> | "all">;
}
type Touch = { readonly at: readonly PStep[]; readonly children: { readonly by: string | null; readonly ids: readonly (string | number)[]; readonly sub: readonly PStep[] } | null };
/** 一份清单里，部件这件事上哪些主人变了。只看每样东西 json 那一栏里落在 parts 上的写的位置，不读任何值。
 *  roster = 部件的名单可能重了号：整样东西、parts 本身、parts 的 items 本身被写；某一项的 guid 被写（大刀第十六刀第 5.3 节收窄：插、删、换一项不算，容器当场就拒了重的）。
 *  placing = 摆着谁、认不认得出可能变了：roster 里的，加上某一项的 asset（它本身或者里面）、某一项的 override 这个键本身。
 *  items = 要重查的项：主人 → 那几项的 guid；"all" = 整张（整样东西、parts 本身、items 本身、认不出是哪一项、不是按 guid 写到的项；某一项的 guid 被写也算整张）。
 *  别的位置（override 里面更深的、项里别的键、parts 这个块里 items 之外的键）= 不算。可以多报，不许漏。代价：随这份清单里写的位置的条数。
 *  路的样子：["parts", "items", { by: "guid", is }, …]（2026-12-04 夜起清单住 parts 的 items 里，比原来多一步）。 */
export function partChanges(c: { readonly assets: ReadonlyMap<Guid, { readonly json: readonly Touch[] }> }): PartChanges {
  return scan(jsonOf(c.assets));
}
/** 同 partChanges，吃一本账交出来的（东西 → 写过的地方；大刀第十六刀第 5.1 节，部件图补账用）。 */
export function partChangesIn(t: ReadonlyMap<Guid, readonly Touch[]>): PartChanges { return scan(t); }
function* jsonOf(m: ReadonlyMap<Guid, { readonly json: readonly Touch[] }>): Generator<readonly [Guid, readonly Touch[]]> { for (const [g, a] of m) yield [g, a.json]; }
function scan(entries: Iterable<readonly [Guid, readonly Touch[]]>): PartChanges {
  const roster = new Set<Guid>(), placing = new Set<Guid>(), items = new Map<Guid, Set<Guid> | "all">();
  for (const [g, json] of entries) {
    const all = () => { roster.add(g); placing.add(g); items.set(g, "all"); };
    const one = (id: Guid) => { const s = items.get(g); if (s === "all") return; if (s) s.add(id); else items.set(g, new Set([id])); };
    const path = (P: readonly PStep[]) => {
      if (P.length === 0) return all();
      if (P[0] !== PARTS) return;
      if (P.length === 1) return all();
      if (P[1] !== ITEMS) return;
      if (P.length === 2) return all();
      const s = P[2];
      if (typeof s !== "object" || s === null || s.by !== "guid" || typeof s.is !== "string") return all();
      if (P.length === 3) { placing.add(g); return one(s.is); }
      if (P[3] === "guid") return all();
      if (P[3] === "asset" || (P[3] === "override" && P.length === 4)) { placing.add(g); return one(s.is); }
    };
    // 大刀第十五刀第 4 节第 4 条：一条 touched 整批判一次。path 只看前四步和路的长短：id 落在第四步以后 = 整批一样，判一次；
    // 第一步不是 parts = 整批不算；id 落在前四步 = 用同一个缓冲逐个改那一格（不为每个 id 造路）。
    for (const t of json) {
      if (t.children === null) { path(t.at); continue; }
      const ch = t.children, k = t.at.length;
      if (!ch.ids.length || (k >= 1 && t.at[0] !== PARTS)) continue;
      const P: PStep[] = [...t.at, "", ...ch.sub];
      if (k >= 4) { P[k] = ch.by === null ? String(ch.ids[0]) : { by: ch.by, is: ch.ids[0] }; path(P); continue; }
      const slot: { by: string; is: string | number } | null = ch.by === null ? null : { by: ch.by, is: "" };
      if (slot) P[k] = slot;
      for (const id of ch.ids) { if (slot) slot.is = id; else P[k] = String(id); path(P); }
    }
  }
  return Object.freeze({ roster, placing, items });
}
