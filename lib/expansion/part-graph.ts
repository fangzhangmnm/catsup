// lib/expansion/part-graph.ts —— 部件图：谁的部件摆着谁、各几次（大刀第十三刀（改）第 3 节；大刀第十六刀第 5.1 节；施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十三刀（改）第 2 段）；第十六刀改成一本账、问到才补（lib/derived）；第十七刀建的时候登记进工件的名单（edited 2026-11-24）。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十九刀）：部件里那一格 of 改叫 asset（user 1.568）——字段、参数名、注释跟着改。
// edited 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十二刀第 1 段）：上名单的五样——承重；拍照 = 每个读得出东西的主人摆着谁、各几次（成对的数组、照字符串排好）。
// 行 = 清单的一项：每个主人记着「每一项现在摆着谁 / 认不出」；补账照 partChanges 的分法——整张 = 这个主人的每一项重来；
//   说得出哪几项 = 只重来那几项（reader.find 取那一项；不在了 = 拿掉）。读法直接在图上，每个读先 fresh()。
//   往上交的差：边在每次补账里攒（发布之间有人问过图也不丢），发布时 fresh() 之后把攒下的交出去、清掉。
// 它认识：parts 那张对着 guid 的清单、部件的 asset、摆。不认识别的引用。
// 次数：认得出的项（readableItem）摆 asset 就记一次。一个主人有一项认不出（或者整张不是清单）= 它什么都不摆（和走法一样，不认一半）。
//   说不出是哪一项的（整张不是清单、有项没有身份、身份重了）= 不记每一项，碰到这个主人就整张重来。
// 坏了：照 lib/derived（补账抛 = 记 fault、从头重算；重算也抛 = 读就抛）。从头重算过 = 下一次发布交两个 null。
//   发布的口里不往外抛表的错；onSettled 的听的人抛了不算它坏：别的照叫，叫完把第一个往外抛（工件照它的规矩记成听的人的错）。
// 代价（指导意见）：没人问、没发布 = 不花；补一次 = 账上那几个主人：说得出哪几项的随那几项，整张的随那一张的长度；从头重算随整份文件。
import type { AssetChanges, AssetCursor, AssetReader, Guid, JsonTouched } from "../asset-workpiece/index.ts";
import type { Json, JsonId } from "../undo/index.ts";
import { Derived, PairCounts, type DerivedList } from "../derived/index.ts";
import { isObj, partChangesIn, partsIn, readableItem } from "./parts-read.ts";

export interface PlaceEdge { readonly owner: Guid; readonly asset: Guid }
export interface PartReads {
  /** owner 的部件直接摆着的东西（去过重，照 guid 排）。parts 认不出 = 空的。 */
  places(owner: Guid): readonly Guid[];
  /** 父亲：直接摆着 asset 的那些东西（去过重，照 guid 排）。 */
  placedBy(asset: Guid): readonly Guid[];
  /** owner 的部件摆 asset 几次。 */
  placeCount(owner: Guid, asset: Guid): number;
  /** 从 from 顺着「摆」走不走得到 to（from 自己不算；经过不在的东西的那一枝到此为止）。 */
  reaches(from: Guid, to: Guid): boolean;
}
/** 部件图听的源：工件就是一个。 */
export interface PartSource {
  readonly reader: AssetReader;
  cursor(): AssetCursor;
  /** 算出来的表的名单：图建的时候自己登记（大刀第十七刀第 1 节）。 */
  readonly derived: DerivedList;
  onChanges(fn: (c: AssetChanges) => void): () => void;
}
type Settled = (c: AssetChanges | null, edges: readonly PlaceEdge[] | null) => void;
type Row = ReadonlyMap<Guid, number> | undefined;

const KEY = "parts", BY = "guid";
const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const EMPTY: readonly never[] = Object.freeze([]);
/** 一项的身份是不是一个身份值（JSON 里的数一定是有限的，所以只看类型）。 */
const isId = (v: unknown): v is JsonId => typeof v === "string" || typeof v === "number";
/** 一个主人的 parts。items = 每一项（身份 → 摆着谁；null = 这一项认不出）；null = 说不出是哪一项（碰到就整张重来）。
 *  bad = 认不出的项数（整张不是清单 = 1）；bad > 0 = 这个主人什么都不摆。 */
interface Own { items: Map<JsonId, Guid | null> | null; bad: number }

function needPartSource(src: PartSource, who: string): void {
  if (!src || typeof src !== "object" || typeof src.cursor !== "function" || !src.derived || typeof src.derived.add !== "function" || typeof src.onChanges !== "function" || !src.reader || typeof src.reader.doc !== "function") throw new Error(`${who}: give it the AssetWorkpiece (reader, cursor, onChanges)`);
}

function placesOf(row: Row, bad: boolean): readonly Guid[] { return !row || !row.size || bad ? EMPTY : Object.freeze([...row.keys()].sort(byStr)); }
function reachesBy(places: (g: Guid) => readonly Guid[], from: Guid, to: Guid): boolean {
  const seen = new Set<Guid>(), stack: Guid[] = [...places(from)];
  while (stack.length) {
    const g = stack.pop()!;
    if (g === to) return true;
    if (seen.has(g)) continue;
    seen.add(g);
    for (const x of places(g)) stack.push(x);
  }
  return false;
}

/** 照片：[[主人, [[被摆的, 次数], …]], …]，只列读得出东西的主人（bad = 这个主人什么都不摆，和读法一样）；两层都照字符串排好。 */
function photoOf(t: PairCounts<Guid, Guid>, bad: (g: Guid) => boolean): Json {
  const out: [Guid, [Guid, number][]][] = [];
  for (const [a, row] of t.rows()) if (!bad(a)) out.push([a, [...row].sort((x, y) => byStr(x[0], y[0]))]);
  return out.sort((x, y) => byStr(x[0], y[0]));
}

/** 部件图。只在一处被喂：建的时候自己开一本工件的账、听工件的发布。 */
export class PartGraph implements PartReads {
  readonly #src: PartSource;
  readonly #cur: AssetCursor;
  readonly #t = new PairCounts<Guid, Guid>("PartGraph");
  readonly #own = new Map<Guid, Own>();
  readonly #fns: Settled[] = [];
  /** 上一次发布以来「摆」变了的边（一对只记一次）。 */
  readonly #edges = new Map<string, PlaceEdge>();
  #rebuilt = false;
  readonly #d: Derived<ReadonlyMap<Guid, readonly JsonTouched[]>>;

  /** 建的时候照现在的样子从头数一遍，之后问到才把账上的补进来。 */
  constructor(src: PartSource) {
    needPartSource(src, "PartGraph");
    this.#src = src;
    this.#cur = src.cursor();
    this.#d = new Derived("PartGraph", () => this.#cur.take(), (t) => this.#apply(t), () => this.#rebuild());
    this.#d.rebuild();
    src.derived.add("PartGraph", this);
    this.#rebuilt = false;
    src.onChanges((c) => this.#published(c));
  }

  /** 补账出过的第一个错（null = 没出过）。 */
  get fault(): { readonly error: unknown } | null { return this.#d.fault; }
  /** 从头来过（load 进来东西之后叫），叫一遍听的人两个 null。重数抛了 = 读就抛，原样往外抛（不叫听的人）。 */
  rebuild(): void { this.#d.rebuild(); this.#rebuilt = false; this.#edges.clear(); this.#tell(null, null); }

  /** 承重：摆不出圈那条规矩要问它（第二十二刀第 1 节）。 */
  get loadBearing(): boolean { return true; }
  /** 拍照：先补账，交这张表现在的样子。 */
  snapshot(): Json { this.#d.fresh(); return photoOf(this.#t, (g) => this.#bad(g)); }
  /** 照工件现在的样子从头数一份（不动这张表；认不出的主人整张不算，和读法一样）。 */
  scratch(): Json {
    const t = new PairCounts<Guid, Guid>("PartGraph.scratch"), r = this.#src.reader;
    for (const g of r.guids()) {
      const ps = partsIn(r.doc(g));
      if (ps !== "unreadable") for (const it of ps) t.bump(g, it.asset.ref, 1);
    }
    return photoOf(t, () => false);
  }

  places(owner: Guid): readonly Guid[] { this.#d.fresh(); return this.#places(owner); }
  placedBy(asset: Guid): readonly Guid[] {
    this.#d.fresh();
    const m = this.#t.to(asset);
    if (!m) return EMPTY;
    const out: Guid[] = [];
    for (const a of m.keys()) if (!this.#bad(a)) out.push(a);
    return out.length ? Object.freeze(out.sort(byStr)) : EMPTY;
  }
  placeCount(owner: Guid, asset: Guid): number { this.#d.fresh(); return this.#bad(owner) ? 0 : this.#t.from(owner)?.get(asset) ?? 0; }
  reaches(from: Guid, to: Guid): boolean { this.#d.fresh(); return reachesBy((g) => this.#places(g), from, to); }

  /** 每次发布之后叫。c = 那一次的清单；edges = 上一次发布到这一次「摆」变了的边（一对只出现一次，可以多报不许漏）。两个 null = 从头来过。交回退订的函数。 */
  onSettled(fn: Settled): () => void {
    if (typeof fn !== "function") throw new Error("PartGraph.onSettled: fn is a function");
    const box: Settled = (c, e) => fn(c, e);
    this.#fns.push(box);
    return () => { const i = this.#fns.indexOf(box); if (i >= 0) this.#fns.splice(i, 1); };
  }

  /** 不接工件，照现在的样子算一份（对拍和规矩的「从头查」用）。 */
  static scan(reader: AssetReader): PartReads {
    const t = new PairCounts<Guid, Guid>("PartGraph.scan");
    for (const g of reader.guids()) {
      const ps = partsIn(reader.doc(g));
      if (ps === "unreadable") continue;
      for (const it of ps) t.bump(g, it.asset.ref, 1);
    }
    const places = (g: Guid) => placesOf(t.from(g), false);
    return Object.freeze({
      places,
      placedBy: (asset: Guid) => { const m = t.to(asset); return m ? Object.freeze([...m.keys()].sort(byStr)) : EMPTY; },
      placeCount: (owner: Guid, asset: Guid) => t.from(owner)?.get(asset) ?? 0,
      reaches: (from: Guid, to: Guid) => reachesBy(places, from, to),
    });
  }

  // ---- 里面 ----
  #bad(g: Guid): boolean { const o = this.#own.get(g); return !!o && o.bad > 0; }
  #places(owner: Guid): readonly Guid[] { return placesOf(this.#t.from(owner), this.#bad(owner)); }
  #edge(owner: Guid, asset: Guid): void { const k = `${owner}\u0001${asset}`; if (!this.#edges.has(k)) this.#edges.set(k, Object.freeze({ owner, asset })); }
  #published(c: AssetChanges): void {
    try { this.#d.fresh(); } catch { this.#rebuilt = false; this.#edges.clear(); this.#tell(null, null); return; }   // 重算也坏：读就抛；发布的口里不往外抛
    if (this.#rebuilt) { this.#rebuilt = false; this.#edges.clear(); this.#tell(null, null); return; }
    const e = Object.freeze([...this.#edges.values()]);
    this.#edges.clear();
    this.#tell(c, e);
  }
  #rebuild(): void {
    this.#t.clear(); this.#own.clear(); this.#edges.clear(); this.#rebuilt = true;
    const r = this.#src.reader;
    for (const g of r.guids()) this.#count(g, r.doc(g));
  }
  /** 照这份 JSON 记下 g 的每一项（g 那一行此时是空的）。 */
  #count(g: Guid, doc: unknown): void {
    if (!isObj(doc) || !Object.prototype.hasOwnProperty.call(doc, KEY)) return;
    const L = doc[KEY];
    if (!Array.isArray(L)) { this.#own.set(g, { items: null, bad: 1 }); return; }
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
  #apply(t: ReadonlyMap<Guid, readonly JsonTouched[]>): void {
    const r = this.#src.reader;
    for (const [g, which] of partChangesIn(t).items) {
      const wasBad = this.#bad(g), o = this.#own.get(g);
      if (which === "all" || !o || o.items === null || !this.#items(g, o, o.items, which, r)) this.#recount(g, r);
      if (wasBad !== this.#bad(g)) { const row = this.#t.from(g); if (row) for (const b of row.keys()) this.#edge(g, b); }
    }
  }
  /** g 整张重来。 */
  #recount(g: Guid, r: AssetReader): void {
    const was = this.#t.from(g), old = new Map(was ?? []);
    for (const [b, n] of old) this.#t.bump(g, b, -n);
    this.#own.delete(g);
    this.#count(g, r.doc(g));
    const now = this.#t.from(g);
    for (const [b, n] of old) if (now?.get(b) !== n) this.#edge(g, b);
    if (now) for (const [b, n] of now) if (old.get(b) !== n) this.#edge(g, b);
  }
  /** 只重来 ids 那几项。取到的一项身份对不上（说不出是哪一项）= false（叫的人整张重来）。 */
  #items(g: Guid, o: Own, items: Map<JsonId, Guid | null>, ids: ReadonlySet<Guid>, r: AssetReader): boolean {
    for (const id of ids) {
      const v = r.find(g, [KEY, { by: BY, is: id }]);
      if (v !== undefined && (!isObj(v) || v[BY] !== id)) return false;
      const was = items.has(id) ? items.get(id)! : undefined;
      if (was !== undefined) { if (was === null) o.bad--; else this.#t.bump(g, was, -1); items.delete(id); }
      let now: Guid | null | undefined;
      if (v !== undefined) {
        now = readableItem(v) ? v.asset.ref : null;
        if (now === null) o.bad++; else this.#t.bump(g, now, 1);
        items.set(id, now);
      }
      if (was !== now) { if (was) this.#edge(g, was); if (now) this.#edge(g, now); }
    }
    return true;
  }
  #tell(c: AssetChanges | null, e: readonly PlaceEdge[] | null): void {
    let first: { error: unknown } | null = null;
    for (const fn of [...this.#fns]) { try { fn(c, e); } catch (x) { first ??= { error: x }; } }
    if (first) throw first.error;
  }
}
