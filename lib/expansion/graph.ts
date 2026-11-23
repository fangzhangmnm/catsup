// lib/expansion/graph.ts —— 依赖图：部件图（谁摆着谁）加上「提到」，记在一处，只跟着发布走（大刀第十三刀第 1 节；施工单 ai-docs/20261121-big-knife-workorder.md「第十三刀」）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十三刀第 1 段）。
// 词（user 定的）：部件图 = 只有「谁摆着谁」的那一张；依赖图 = 部件图加上「提到」。
// 什么算引用：恰好一个键 ref、值是字符串的对象，任何深度；最上面头三个保留的键（_type、_etag、_timestamp）不算。
//   摆 = 部件的 of；这一项里别的地方的引用、parts 以外的引用 = 提到。parts 认不出 = 它没有部件，那一格里的引用全算提到。
// 只在一处被喂：attach 之后自己听发布，每次发布照那一次的清单补齐。没有公开的补齐的口。读法答的永远是「发布出去的样子」。
// 一步开着要这一刻的：now(c)。这一步碰过的东西当场重读，别的照图；不往图里写（没发过帧就取消时底层什么都不发布，补进去的就回不来）。
// 存法【统筹】：每样有引用的东西一条——parts（部件的 guid → 摆的是谁 + 这一项里别的引用，照出现的先后）、extra（guid 重了的那几项）、
//   cell（parts 认不出时那一格里的引用）、own（parts 以外的引用 → 几次）。旧值都从这一条里查，不向读的面要。
//   另有按次数的两张：正着（用的 → 被用的 → 摆几次、提到几次）、反着（被用的 → 用的 → 同一个对象）。
// 照一次发布补齐（清单里每样东西只看 json 那一栏）：整份 = 整条重读；parts 本身、或者认不出是哪一项 = parts 那一半重读；
//   parts 里某几项的里面（这一项本身、它的 of、override 里任何深度、别的键）= 只重读这几项（读不到 = 没了；读到认不出的一项、
//   项数对不上 = parts 那一半重读）；parts 以外 = own 重数；只有头三个保留的键 = 不管。
//   和 PlaceIndex 不一样的一处：落在一项里面的写，这一项都重读（要记 override 里的提到）。
// 代价（指导意见）：补齐随清单里提到的部件数，加上被写过 parts 以外的那几样各自除了 parts 之外的大小；parts 那一半重读随那一张的长度。
//   读法：places / placedBy / uses / usedBy 第一次问时排一次序（不空的才留），改了才重排；reaches / closure 随走到的东西数。
//   now(c)：随这一步碰过的东西各自整份的大小；反着问时多随图里那一格的长度。
import type { AssetChange, AssetChanges, AssetReader, Guid, JsonId } from "../asset-workpiece/index.ts";
import type { Json } from "../undo/index.ts";
import { partsIn, readableItem, type PartItem } from "./parts-read.ts";

/** 哪一种用法。place = 它的一个部件摆着那样东西；mention = 它的 JSON 里别的地方指着那样东西。 */
export type UseKind = "place" | "mention";
export interface Use { readonly guid: Guid; readonly kind: UseKind; readonly count: number }
/** 一条变了的边：owner 的部件摆 of 的次数这一次动过。 */
export interface PlaceEdge { readonly owner: Guid; readonly of: Guid }

/** 读法。依赖图自己（发布出去的样子）和 now(c) 交回的那个（这一刻）都是它。 */
export interface GraphReads {
  // —— 部件图：只有「摆」——
  /** owner 的部件直接摆着的东西（去过重，照 guid 排）。parts 认不出 = 空的。 */
  places(owner: Guid): readonly Guid[];
  /** 直接摆着 of 的那些东西（去过重，照 guid 排）。 */
  placedBy(of: Guid): readonly Guid[];
  /** 从 from 顺着「摆」走不走得到 to（from 自己不算；经过不在的东西的那一枝到此为止）。 */
  reaches(from: Guid, to: Guid): boolean;
  // —— 依赖图：摆 + 提到 ——
  /** 它直接用到的（照 guid 排；同一样东西摆在前、提到在后；次数是 0 的不列）。指着不在的东西也列着。 */
  uses(guid: Guid): readonly Use[];
  /** 直接在用它的（同样排法）。 */
  usedBy(guid: Guid): readonly Use[];
  /** 它用到的全部：一层一层走到底（两种都走），不含它自己，绕回来不死循环，不在的也列着（到它为止）。照 guid 排。 */
  closure(guid: Guid): readonly Guid[];
  /** 几样别的东西直接用着它（自己用自己不算）。 */
  userCount(guid: Guid): number;
}

const KEEP_OUT: ReadonlySet<string> = new Set(["_type", "_etag", "_timestamp"]);
const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const EMPTY: readonly never[] = Object.freeze([]);
const NO_EDGES: readonly PlaceEdge[] = Object.freeze([]);
const hasOwn = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** 一份 JSON 值里的引用，照出现的先后交给 f。 */
function eachRef(v: unknown, f: (g: Guid) => void): void {
  if (v === null || typeof v !== "object") return;
  if (Array.isArray(v)) { for (const e of v) eachRef(e, f); return; }
  const o = v as { readonly [k: string]: unknown }, ks = Object.keys(o);
  if (ks.length === 1 && ks[0] === "ref" && typeof o.ref === "string") { f(o.ref); return; }
  for (const k of ks) eachRef(o[k], f);
}
const inc = (m: Map<Guid, number>, g: Guid) => { m.set(g, (m.get(g) ?? 0) + 1); };

/** 一项：摆的是谁，和这一项里除了 of 之外的引用（照出现的先后，可以重复）。 */
interface ItemRefs { readonly of: Guid; readonly mentions: readonly Guid[] }
function itemRefs(it: PartItem): ItemRefs {
  const mentions: Guid[] = [];
  for (const k of Object.keys(it)) if (k !== "of") eachRef(it[k], (g) => mentions.push(g));
  return { of: it.of.ref, mentions };
}
const sameItem = (a: ItemRefs, b: ItemRefs): boolean => {
  if (a.of !== b.of || a.mentions.length !== b.mentions.length) return false;
  for (let i = 0; i < a.mentions.length; i++) if (a.mentions[i] !== b.mentions[i]) return false;
  return true;
};

/** parts 那一半：部件（可以是空的）/ guid 重了的那几项 / 认不出时那一格里的引用。三个都是 null = 没有 parts 这个键。 */
interface PartsHalf { parts: Map<Guid, ItemRefs> | null; extra: ItemRefs[] | null; cell: Map<Guid, number> | null }
interface Entry extends PartsHalf { own: Map<Guid, number> }
type Doc = { readonly [k: string]: Json };

function readParts(doc: Doc | undefined): PartsHalf {
  if (!doc || !hasOwn(doc, "parts")) return { parts: null, extra: null, cell: null };
  const ps = partsIn(doc);
  if (ps === "unreadable") { const cell = new Map<Guid, number>(); eachRef(doc.parts, (g) => inc(cell, g)); return { parts: null, extra: null, cell }; }
  const parts = new Map<Guid, ItemRefs>();
  let extra: ItemRefs[] | null = null;
  for (const it of ps) { const x = itemRefs(it); if (parts.has(it.guid)) (extra ??= []).push(x); else parts.set(it.guid, x); }
  return { parts, extra, cell: null };
}
function readOwn(doc: Doc | undefined): Map<Guid, number> {
  const m = new Map<Guid, number>();
  if (doc) for (const k of Object.keys(doc)) if (k !== "parts" && !KEEP_OUT.has(k)) eachRef(doc[k], (g) => inc(m, g));
  return m;
}
const emptyEntry = (e: Entry): boolean => !e.parts?.size && !e.extra && !e.cell?.size && !e.own.size;

/** 一对（用的、被用的）：摆几次、提到几次。正着、反着两张表里是同一个对象。 */
interface Pair { p: number; m: number }
type Row = ReadonlyMap<Guid, Pair>;

/** 一条整份读成「被用的 → 几次」（now 用：这一刻的那几样不进图）。 */
function aggregate(doc: Doc | undefined): Row | undefined {
  if (!doc) return undefined;
  const h = readParts(doc), own = readOwn(doc), out = new Map<Guid, Pair>();
  const at = (g: Guid): Pair => { let pr = out.get(g); if (!pr) out.set(g, (pr = { p: 0, m: 0 })); return pr; };
  const item = (x: ItemRefs) => { at(x.of).p++; for (const g of x.mentions) at(g).m++; };
  if (h.parts) for (const x of h.parts.values()) item(x);
  if (h.extra) for (const x of h.extra) item(x);
  if (h.cell) for (const [g, n] of h.cell) at(g).m += n;
  for (const [g, n] of own) at(g).m += n;
  return out.size ? out : undefined;
}

function placeKeys(m: Row | undefined): readonly Guid[] {
  if (!m) return EMPTY;
  const out: Guid[] = [];
  for (const [g, pr] of m) if (pr.p) out.push(g);
  return out.length ? Object.freeze(out.sort(byStr)) : EMPTY;
}
function usesOf(m: Row | undefined): readonly Use[] {
  if (!m || !m.size) return EMPTY;
  const out: Use[] = [];
  for (const g of [...m.keys()].sort(byStr)) {
    const pr = m.get(g)!;
    if (pr.p) out.push(Object.freeze({ guid: g, kind: "place" as const, count: pr.p }));
    if (pr.m) out.push(Object.freeze({ guid: g, kind: "mention" as const, count: pr.m }));
  }
  return Object.freeze(out);
}

/** 七个读法，照两个口（正着的一格、反着的一格）答。now 和 scan 交出去的就是它。 */
class Reads implements GraphReads {
  readonly #f: (g: Guid) => Row | undefined;
  readonly #b: (g: Guid) => Row | undefined;
  constructor(f: (g: Guid) => Row | undefined, b: (g: Guid) => Row | undefined) { this.#f = f; this.#b = b; }
  places(owner: Guid): readonly Guid[] { return placeKeys(this.#f(owner)); }
  placedBy(of: Guid): readonly Guid[] { return placeKeys(this.#b(of)); }
  reaches(from: Guid, to: Guid): boolean { return reaches(this.#f, from, to); }
  uses(guid: Guid): readonly Use[] { return usesOf(this.#f(guid)); }
  usedBy(guid: Guid): readonly Use[] { return usesOf(this.#b(guid)); }
  closure(guid: Guid): readonly Guid[] { return closure(this.#f, guid); }
  userCount(guid: Guid): number { return userCount(this.#b(guid), guid); }
}
function reaches(f: (g: Guid) => Row | undefined, from: Guid, to: Guid): boolean {
  const seen = new Set<Guid>(), stack: Guid[] = [];
  const push = (g: Guid) => { const m = f(g); if (m) for (const [x, pr] of m) if (pr.p) stack.push(x); };
  push(from);
  while (stack.length) {
    const g = stack.pop()!;
    if (g === to) return true;
    if (seen.has(g)) continue;
    seen.add(g); push(g);
  }
  return false;
}
function closure(f: (g: Guid) => Row | undefined, guid: Guid): readonly Guid[] {
  const seen = new Set<Guid>([guid]), out: Guid[] = [], stack: Guid[] = [guid];
  while (stack.length) {
    const m = f(stack.pop()!);
    if (m) for (const x of m.keys()) if (!seen.has(x)) { seen.add(x); out.push(x); stack.push(x); }
  }
  return out.length ? Object.freeze(out.sort(byStr)) : EMPTY;
}
const userCount = (m: Row | undefined, self: Guid): number => (m ? m.size - (m.has(self) ? 1 : 0) : 0);

/** 账本本身：每样东西一条 + 正着、反着两张按次数的表 + 读法的排序缓存。 */
class Tally {
  readonly entries = new Map<Guid, Entry>();
  readonly fwd = new Map<Guid, Map<Guid, Pair>>();
  readonly rev = new Map<Guid, Map<Guid, Pair>>();
  readonly usesC = new Map<Guid, readonly Use[]>();
  readonly usedByC = new Map<Guid, readonly Use[]>();
  readonly placesC = new Map<Guid, readonly Guid[]>();
  readonly placedByC = new Map<Guid, readonly Guid[]>();
  /** 补齐进行中：owner → of → 「摆」净变了几次；不在补齐里 = null（从头算不记）。 */
  net: Map<Guid, Map<Guid, number>> | null = null;

  recount(r: AssetReader): void {
    this.entries.clear(); this.fwd.clear(); this.rev.clear();
    this.usesC.clear(); this.usedByC.clear(); this.placesC.clear(); this.placedByC.clear();
    for (const g of r.guids()) {
      const doc = r.doc(g), e: Entry = { ...readParts(doc), own: readOwn(doc) };
      this.#addHalf(g, e, 1); this.#addCounts(g, e.own, 1);
      if (!emptyEntry(e)) this.entries.set(g, e);
    }
  }
  /** 照一次发布里一样东西的变动补齐（见文件头那张表）。 */
  apply(r: AssetReader, g: Guid, a: AssetChange): void {
    let whole = false, partsWhole = false, own = false, items: Set<JsonId> | null = null;
    for (const t of a.json) {
      const at = t.at, ch = t.children;
      if (at.length === 0) {
        if (ch === null || ch.by !== null) { whole = true; break; }
        for (const id of ch.ids) { if (id === "parts") partsWhole = true; else if (typeof id !== "string" || !KEEP_OUT.has(id)) own = true; }
        continue;
      }
      const k = at[0];
      if (k !== "parts") { if (typeof k !== "string" || !KEEP_OUT.has(k)) own = true; continue; }
      if (at.length === 1) {
        if (ch !== null && ch.by === "guid") for (const id of ch.ids) (items ??= new Set()).add(id);
        else partsWhole = true;
        continue;
      }
      const s = at[1];
      if (typeof s === "string" || s.by !== "guid") partsWhole = true;
      else (items ??= new Set()).add(s.is);
    }
    const doc = r.doc(g);
    if (whole) { this.#setParts(g, doc); this.#setOwn(g, doc); return; }
    if (partsWhole) this.#setParts(g, doc);
    else if (items) this.#setItems(r, g, doc, items);
    if (own) this.#setOwn(g, doc);
  }
  /** 补齐完交回这一次里「摆」的次数动过的那几对，照 owner、of 排。 */
  takeEdges(): readonly PlaceEdge[] {
    const net = this.net;
    this.net = null;
    if (!net) return NO_EDGES;
    const out: PlaceEdge[] = [];
    for (const owner of [...net.keys()].sort(byStr)) {
      const m = net.get(owner)!;
      for (const of of [...m.keys()].sort(byStr)) if (m.get(of) !== 0) out.push(Object.freeze({ owner, of }));
    }
    return out.length ? Object.freeze(out) : NO_EDGES;
  }

  // ---- 改一条 ----
  #entry(g: Guid): Entry { return this.entries.get(g) ?? { parts: null, extra: null, cell: null, own: new Map() }; }
  #keep(g: Guid, e: Entry): void { if (emptyEntry(e)) this.entries.delete(g); else this.entries.set(g, e); }
  /** parts 那一半整个重读。 */
  #setParts(g: Guid, doc: Doc | undefined): void {
    const e = this.#entry(g), h = readParts(doc);
    this.#addHalf(g, e, -1); this.#addHalf(g, h, 1);
    e.parts = h.parts; e.extra = h.extra; e.cell = h.cell;
    this.#keep(g, e);
  }
  /** own 重数。 */
  #setOwn(g: Guid, doc: Doc | undefined): void {
    const e = this.#entry(g), own = readOwn(doc);
    this.#addCounts(g, e.own, -1); this.#addCounts(g, own, 1);
    e.own = own;
    this.#keep(g, e);
  }
  /** 只重读这几项；走不了逐项的（原来没有部件 / 认不出 / guid 重过 / 读到认不出的一项 / 补完项数对不上）= parts 那一半重读。 */
  #setItems(r: AssetReader, g: Guid, doc: Doc | undefined, ids: ReadonlySet<JsonId>): void {
    const e = this.entries.get(g), L = doc?.parts;
    if (!e || !e.parts || e.extra || !Array.isArray(L)) { this.#setParts(g, doc); return; }
    const got: [Guid, ItemRefs | undefined][] = [];
    for (const id of ids) {
      if (typeof id !== "string") { this.#setParts(g, doc); return; }
      const v = r.find(g, ["parts", { by: "guid", is: id }]);
      if (v === undefined) { got.push([id, undefined]); continue; }
      if (!readableItem(v)) { this.#setParts(g, doc); return; }
      got.push([id, itemRefs(v)]);
    }
    const P = e.parts;
    for (const [id, x] of got) {
      const old = P.get(id);
      if (old && x && sameItem(old, x)) continue;
      if (old) { this.#addItem(g, old, -1); P.delete(id); }
      if (x) { this.#addItem(g, x, 1); P.set(id, x); }
    }
    if (P.size !== L.length) { this.#setParts(g, doc); return; }
    this.#keep(g, e);
  }
  #addHalf(g: Guid, h: PartsHalf, s: 1 | -1): void {
    if (h.parts) for (const x of h.parts.values()) this.#addItem(g, x, s);
    if (h.extra) for (const x of h.extra) this.#addItem(g, x, s);
    if (h.cell) this.#addCounts(g, h.cell, s);
  }
  #addItem(g: Guid, x: ItemRefs, s: 1 | -1): void {
    this.#bump(g, x.of, true, s);
    for (const m of x.mentions) this.#bump(g, m, false, s);
  }
  #addCounts(g: Guid, m: ReadonlyMap<Guid, number>, s: 1 | -1): void { for (const [u, n] of m) this.#bump(g, u, false, s * n); }
  #bump(user: Guid, used: Guid, place: boolean, d: number): void {
    if (d === 0) return;
    let fm = this.fwd.get(user), pr = fm?.get(used);
    if (!pr) {
      if (d < 0) throw new Error(`DependencyGraph: ${user} ${place ? "places" : "mentions"} ${used} went below zero (a bug in the dependency graph)`);
      pr = { p: 0, m: 0 };
      if (!fm) this.fwd.set(user, (fm = new Map()));
      fm.set(used, pr);
      let rm = this.rev.get(used);
      if (!rm) this.rev.set(used, (rm = new Map()));
      rm.set(user, pr);
    }
    if (place) pr.p += d; else pr.m += d;
    if (pr.p < 0 || pr.m < 0) throw new Error(`DependencyGraph: ${user} ${place ? "places" : "mentions"} ${used} went below zero (a bug in the dependency graph)`);
    if (place && this.net) {
      let n = this.net.get(user);
      if (!n) this.net.set(user, (n = new Map()));
      n.set(used, (n.get(used) ?? 0) + d);
    }
    if (pr.p === 0 && pr.m === 0) {
      fm!.delete(used); if (!fm!.size) this.fwd.delete(user);
      const rm = this.rev.get(used)!;
      rm.delete(user); if (!rm.size) this.rev.delete(used);
    }
    this.usesC.delete(user); this.usedByC.delete(used);
    if (place) { this.placesC.delete(user); this.placedByC.delete(used); }
  }
}

type Source = { readonly reader: AssetReader; onChanges(fn: (c: AssetChanges) => void): () => void };
type Applied = (c: AssetChanges | null, edges: readonly PlaceEdge[] | null) => void;

/** 依赖图。只在一处被喂：attach 之后自己听发布。读法答「发布出去的样子」；要这一刻的用 now(c)。 */
export class DependencyGraph implements GraphReads {
  readonly #t = new Tally();
  #src: Source | null = null;
  #off: (() => void) | null = null;
  readonly #fns: Applied[] = [];
  #fault: { readonly error: unknown } | null = null;

  /** 接上一份工件：从头算一遍，并且自己去听它的发布。只许接一次；没接之前读 = 抛。接上算完叫一遍 onApplied 的人（两个参数都是 null）。 */
  attach(src: Source): void {
    if (this.#src) throw new Error("DependencyGraph: attach only once");
    if (!src || typeof src !== "object" || !src.reader || typeof src.reader.doc !== "function" || typeof src.onChanges !== "function") throw new Error("DependencyGraph: attach to { reader, onChanges }");
    this.#src = src;
    this.#t.recount(src.reader);
    this.#off = src.onChanges((c) => this.#published(c));
    this.#tell(null, null);
  }
  /** 不再听（读法照旧答最后一次发布的样子）。 */
  dispose(): void { this.#off?.(); this.#off = null; }
  /** 从头算一遍（load 进来东西之后、怀疑它不对时）。算完叫一遍 onApplied 的人（两个参数都是 null）。 */
  rebuild(): void { this.#t.recount(this.#need()); this.#tell(null, null); }
  /** 每次补齐之后叫，照登记的先后。c = 那一次发布的清单；edges = 那一次里「摆」变了的边（一对只出现一次，可以多报不许漏）。
   *  两个都是 null = 从头算过，听的人自己全部重来。它里面抛了 = 接住、记在 fault 上，别人照叫。交回退订的函数。 */
  onApplied(fn: Applied): () => void {
    if (typeof fn !== "function") throw new Error("DependencyGraph.onApplied: fn is a function");
    const box: Applied = (c, e) => fn(c, e);
    this.#fns.push(box);
    return () => { const i = this.#fns.indexOf(box); if (i >= 0) this.#fns.splice(i, 1); };
  }
  /** 听的人抛过的第一个错（没抛过 = null）。图自己照常。 */
  get fault(): { readonly error: unknown } | null { return this.#fault; }
  clearFault(): void { this.#fault = null; }
  /** 这一刻的读法。c = 这一步到现在变了什么（落定前交给规矩的那一份）。这一步碰过的东西当场重读，别的照图。
   *  不改图。用完就扔；c 之后又有人写了，这一个作废（不查）。 */
  now(c: AssetChanges): GraphReads {
    const r = this.#need(), t = this.#t;
    if (!c || typeof c !== "object" || !(c.assets instanceof Map)) throw new Error("DependencyGraph.now: give it the changes of this step");
    const T = new Set<Guid>();
    for (const [g, a] of c.assets) if (a.json.length) T.add(g);
    const live = new Map<Guid, Row | undefined>();
    const mine = (g: Guid): Row | undefined => { if (!live.has(g)) live.set(g, aggregate(r.doc(g))); return live.get(g); };
    let back: Map<Guid, Map<Guid, Pair>> | null = null;
    const f = (g: Guid): Row | undefined => (T.has(g) ? mine(g) : t.fwd.get(g));
    const b = (g: Guid): Row | undefined => {
      if (!back) {
        back = new Map();
        for (const u of T) { const m = mine(u); if (m) for (const [x, pr] of m) { let bm = back.get(x); if (!bm) back.set(x, (bm = new Map())); bm.set(u, pr); } }
      }
      const base = t.rev.get(g), add = back.get(g);
      const out = new Map<Guid, Pair>();
      if (base) for (const [u, pr] of base) if (!T.has(u)) out.set(u, pr);
      if (add) for (const [u, pr] of add) out.set(u, pr);
      return out.size ? out : undefined;
    };
    return new Reads(f, b);
  }
  /** 不接工件、只照现在的样子算一份读法（规矩的「从头查」用）。 */
  static scan(reader: AssetReader): GraphReads {
    if (!reader || typeof reader.doc !== "function") throw new Error("DependencyGraph.scan: give it an AssetReader");
    const t = new Tally();
    t.recount(reader);
    return new Reads((g) => t.fwd.get(g), (g) => t.rev.get(g));
  }

  // ---- 七个读法：发布出去的样子 ----
  places(owner: Guid): readonly Guid[] { this.#need(); return cached(this.#t.placesC, owner, () => placeKeys(this.#t.fwd.get(owner))); }
  placedBy(of: Guid): readonly Guid[] { this.#need(); return cached(this.#t.placedByC, of, () => placeKeys(this.#t.rev.get(of))); }
  reaches(from: Guid, to: Guid): boolean { this.#need(); return reaches((g) => this.#t.fwd.get(g), from, to); }
  uses(guid: Guid): readonly Use[] { this.#need(); return cached(this.#t.usesC, guid, () => usesOf(this.#t.fwd.get(guid))); }
  usedBy(guid: Guid): readonly Use[] { this.#need(); return cached(this.#t.usedByC, guid, () => usesOf(this.#t.rev.get(guid))); }
  closure(guid: Guid): readonly Guid[] { this.#need(); return closure((g) => this.#t.fwd.get(g), guid); }
  userCount(guid: Guid): number { this.#need(); return userCount(this.#t.rev.get(guid), guid); }

  // ---- 里面 ----
  #need(): AssetReader {
    if (!this.#src) throw new Error("DependencyGraph: not attached yet (attach it to a workpiece first)");
    return this.#src.reader;
  }
  #published(c: AssetChanges): void {
    const t = this.#t, r = this.#src!.reader;
    t.net = new Map();
    let edges: readonly PlaceEdge[];
    try { for (const [g, a] of c.assets) t.apply(r, g, a); }
    finally { edges = t.takeEdges(); }
    this.#tell(c, edges);
  }
  #tell(c: AssetChanges | null, edges: readonly PlaceEdge[] | null): void {
    for (const fn of [...this.#fns]) {
      try { fn(c, edges); } catch (e) { this.#fault ??= { error: e }; }
    }
  }
}
/** 排好的答案只留不空的（不空才可能再被问；空的现算也便宜）。 */
function cached<T>(m: Map<Guid, readonly T[]>, g: Guid, make: () => readonly T[]): readonly T[] {
  let v = m.get(g);
  if (v === undefined) { v = make(); if (v.length) m.set(g, v); }
  return v;
}
