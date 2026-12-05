// src/derived-data/part-graph/place-book.ts —— 「一个主人的清单怎么读成每一项摆着谁」，只写这一份（大刀第二十二刀第 4 节；施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十二刀第 4 段）：从部件图里原样搬出来；部件图（PartGraph）和显示那一段（PlaceChanges）各建一本、各拿各的数据。
// edited 2026-11-27 by Claude Opus 5.5（Catsup小弟，大刀第五十四刀第 1 条）：PlaceChanges 删了（替它的是实例化物体的表自己的账），交边那一半跟着删；现在只有部件图建一本。
// edited 2026-11-29 by Claude Fable 5.2（上岸表第 93 件）：跟着部件图搬到 src/derived-data/part-graph/（做法和缓存住一起），内容没动。
// edited 2026-11-30 by Claude Fable 5.2（上岸表第 111 件）：第 106 件让 apply 交回「有没有部件摆着」翻转的那一段拿掉了。
// 只给部件图用，不从 index 交出去。
// 一本里有：谁摆着谁各几次（两头都能查）；每个主人记着「每一项现在摆着谁 / 认不出」。补账照 partChanges 的分法——整张 = 这个主人的每一项重来；
//   说得出哪几项 = 只重来那几项（reader.find 取那一项；不在了 = 拿掉）。
// 次数：认得出的项（readableItem）摆 asset 就记一次。一个主人有一项认不出（或者整张不是清单）= 它什么都不摆（和走法一样，不认一半）。
//   说不出是哪一项的（整张不是清单、有项没有身份、身份重了）= 不记每一项，碰到这个主人就整张重来。
// 代价（指导意见）：补一次 = 账上那几个主人：说得出哪几项的随那几项，整张的随那一张的长度；从头数随整份文件。
import type { AssetDoc, AssetReader, AssetTouched, Guid, JsonTouched } from "../../document-model/asset-workpiece/index.ts";
import type { Json, JsonId } from "../../document-model/undo/index.ts";
import { PairCounts } from "../pair-counts.ts";
import { PARTS_AT, isObj, partChangesIn, partListIn, partsIn, readableItem } from "../../document-model/expansion/parts-read.ts";

const BY = "guid";
export const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
export const EMPTY: readonly never[] = Object.freeze([]);
/** 一项的身份是不是一个身份值（JSON 里的数一定是有限的，所以只看类型）。 */
const isId = (v: unknown): v is JsonId => typeof v === "string" || typeof v === "number";
/** 一个主人的 parts。items = 每一项（身份 → 摆着谁；null = 这一项认不出）；null = 说不出是哪一项（碰到就整张重来）。
 *  bad = 认不出的项数（整张不是清单 = 1）；bad > 0 = 这个主人什么都不摆。 */
interface Own { items: Map<JsonId, Guid | null> | null; bad: number }

/** 照片：[[主人, [[被摆的, 次数], …]], …]，只列读得出东西的主人；两层都照字符串排好。 */
function photoOf(t: PairCounts<Guid, Guid>, bad: (g: Guid) => boolean): Json {
  const out: [Guid, [Guid, number][]][] = [];
  for (const [a, row] of t.rows()) if (!bad(a)) out.push([a, [...row].sort((x, y) => byStr(x[0], y[0]))]);
  return out.sort((x, y) => byStr(x[0], y[0]));
}

export class PlaceBook {
  readonly #t: PairCounts<Guid, Guid>;
  readonly #own = new Map<Guid, Own>();
  constructor(who: string) { this.#t = new PairCounts<Guid, Guid>(who); }

  /** owner 认不出东西（什么都不摆）。 */
  bad(g: Guid): boolean { const o = this.#own.get(g); return !!o && o.bad > 0; }
  /** owner 摆着谁各几次（认不出的主人也照记着，读的人自己看 bad）。 */
  from(owner: Guid): ReadonlyMap<Guid, number> | undefined { return this.#t.from(owner); }
  /** 谁摆着 asset 各几次。 */
  to(asset: Guid): ReadonlyMap<Guid, number> | undefined { return this.#t.to(asset); }
  photo(): Json { return photoOf(this.#t, (g) => this.bad(g)); }
  /** 照 reader 现在的样子从头数一份照片（不动这一本；认不出的主人整张不算）。 */
  static scratch(r: AssetReader, who: string): Json {
    const t = new PairCounts<Guid, Guid>(who);
    for (const g of r.guids()) {
      const ps = partsIn((r.find(g, []) as AssetDoc | undefined));
      if (ps !== "unreadable") for (const it of ps) t.bump(g, it.asset.ref, 1);
    }
    return photoOf(t, () => false);
  }

  /** 清掉、照 reader 现在的样子从头数（不交边）。 */
  rebuild(r: AssetReader): void {
    this.#t.clear(); this.#own.clear();
    for (const g of r.guids()) this.#count(g, (r.find(g, []) as AssetDoc | undefined));
  }
  /** 把账上的补进来（只看 JSON 那一栏；第二十三刀第 2 节）。 */
  apply(t: ReadonlyMap<Guid, AssetTouched>, r: AssetReader): void {
    const json = new Map<Guid, readonly JsonTouched[]>();
    for (const [g, x] of t) if (x.json.length) json.set(g, x.json);
    for (const [g, which] of partChangesIn(json).items) {
      const o = this.#own.get(g);
      if (which === "all" || !o || o.items === null || !this.#items(g, o, o.items, which, r)) this.#recount(g, r);
    }
  }

  /** 照这份 JSON 记下 g 的每一项（g 那一行此时是空的）。 */
  #count(g: Guid, doc: unknown): void {
    if (!isObj(doc)) return;
    const L = partListIn(doc);
    if (L === "none") return;
    if (L === "unreadable") { this.#own.set(g, { items: null, bad: 1 }); return; }
    let items: Map<JsonId, Guid | null> | null = new Map(), bad = 0;
    for (const it of L) {
      const ok = readableItem(it);
      if (ok) this.#t.bump(g, it.asset.ref, 1); else bad++;
      if (items) {
        const id = isObj(it) ? it[BY] : undefined;
        if (!isId(id) || items.has(id)) items = null; else items.set(id, ok ? it.asset.ref : null);
      }
    }
    this.#own.set(g, { items, bad });
  }
  /** g 整张重来。 */
  #recount(g: Guid, r: AssetReader): void {
    const old = [...(this.#t.from(g) ?? [])];
    for (const [b, n] of old) this.#t.bump(g, b, -n);
    this.#own.delete(g);
    this.#count(g, (r.find(g, []) as AssetDoc | undefined));
  }
  /** 只重来 ids 那几项。取到的一项身份对不上（说不出是哪一项）= false（叫的人整张重来）。 */
  #items(g: Guid, o: Own, items: Map<JsonId, Guid | null>, ids: ReadonlySet<Guid>, r: AssetReader): boolean {
    for (const id of ids) {
      const v = r.find(g, [...PARTS_AT, { by: BY, is: id }]);
      if (v !== undefined && (!isObj(v) || v[BY] !== id)) return false;
      const was = items.has(id) ? items.get(id)! : undefined;
      if (was !== undefined) { if (was === null) o.bad--; else this.#t.bump(g, was, -1); items.delete(id); }
      if (v !== undefined) {
        const now = readableItem(v) ? v.asset.ref : null;
        if (now === null) o.bad++; else this.#t.bump(g, now, 1);
        items.set(id, now);
      }
    }
    return true;
  }
}
