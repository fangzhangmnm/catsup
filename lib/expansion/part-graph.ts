// lib/expansion/part-graph.ts —— 部件图：谁的部件摆着谁、各几次（大刀第十三刀（改）第 3 节；施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十三刀（改）第 2 段；按次数记、变了的边、走得到走不到从第 1 段的 lib/expansion/graph.ts 搬来重排）。
// 它认识：parts 那张对着 guid 的清单、部件的 of、摆。它只听比对的人交来的差里「某个部件的 of」那一种
//   （at.key 是 parts、at.item 不是 null、at.field 是 of、direct），别的不看；自己不留任何旧值（换摆的是谁时，旧的那一条从差里的「少了」来）。
// 认不出的 parts 照走法的认法（parts-read.ts：不是数组、或者有一项认不出 = 这样东西没有部件），不照比对的人的：
//   次数照差一直记着；另记一个记号「哪些东西的 parts 现在认不出」（说得出是哪几项认不出的，记那几项的身份；说不出的记「整张」）。
//   读的时候有记号的东西当它什么都不摆（正着是空的，反着把它滤掉）。认得出、认不出来回变只改记号，不重数。
//   记号怎么跟上：那一次发布里这样东西的 parts 被写过——只落在某几项里面 = 只查这几项；落在 parts 本身或整份 = 整张查一遍。
//   记号变了 = 它摆着的每一样都算「摆变了的边」。
// 两个时刻：settled = 上一次发布时的样子；now() = settled 叠上比对的人 pending() 里它收的那一种，
//   比对的人 pendingWrites() 里碰过 parts 的东西的记号现查。读法只经这两个口拿得到。
// 比对的人坏着：两个时刻的读法都抛。
// 自己坏了（11-23 4½ 第 2 条，Claude Opus 5.5）：补一次差、或者从头来过补到一半抛了 = 记在 broken 上、照旧往外抛，这一次不叫 onSettled 的听的人；
//   之后两个时刻的读法都抛，再来的差不往补了一半的表上叠、也不叫听的人（和比对的人坏着时一样）；听到两个 null、从头来过成功 = 清掉、照旧叫两个 null。
//   onSettled 的听的人抛了不算它坏（表是对的）。onSettled 的听的人抛了：别的照叫，叫完把第一个往外抛（比对的人记在它的 fault 上）。
// 代价（指导意见）：一次发布随那一次的差里 of 那一种的条数，加上 parts 被写过的东西（写在项里 = 那几项；写在整张 = 那一张的长度）；
//   now() 随这一步的差和这一步碰过 parts 的东西；从头来过随整份文件。
import type { AssetChanges, AssetReader, Guid } from "../asset-workpiece/index.ts";
import type { JsonId, JsonTouched } from "../undo/index.ts";
import type { KeyedSlot, RefDelta, RefDiffer } from "../dependency/index.ts";
import { isObj, partsIn, readableItem } from "./parts-read.ts";

/** 建 RefDiffer 时交给它的那一句：parts 是一张对着 guid 的清单。 */
export const PART_SLOT: KeyedSlot = Object.freeze({ key: "parts", by: "guid" });
export interface PlaceEdge { readonly owner: Guid; readonly of: Guid }
export interface PartReads {
  /** owner 的部件直接摆着的东西（去过重，照 guid 排）。parts 认不出 = 空的。 */
  places(owner: Guid): readonly Guid[];
  /** 父亲：直接摆着 of 的那些东西（去过重，照 guid 排）。 */
  placedBy(of: Guid): readonly Guid[];
  /** owner 的部件摆 of 几次。 */
  placeCount(owner: Guid, of: Guid): number;
  /** 从 from 顺着「摆」走不走得到 to（from 自己不算；经过不在的东西的那一枝到此为止）。 */
  reaches(from: Guid, to: Guid): boolean;
}
type Settled = (c: AssetChanges | null, edges: readonly PlaceEdge[] | null) => void;

const KEY = PART_SLOT.key, BY = PART_SLOT.by;
const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const EMPTY: readonly never[] = Object.freeze([]);
/** 一项的身份是不是一个身份值（JSON 里的数一定是有限的，所以只看类型）。 */
const isId = (v: unknown): v is JsonId => typeof v === "string" || typeof v === "number";
type Rows = Map<Guid, Map<Guid, number>>;
type Row = ReadonlyMap<Guid, number> | undefined;
/** parts 认不出的记号：true = 整张认不出、说不出是哪几项；一个集合 = 认不出的那几项的身份。没有记号（null）= 认得出。 */
type Mark = true | ReadonlySet<JsonId>;

const ofDelta = (x: RefDelta) => x.at.key === KEY && x.at.item !== null && x.at.field === "of" && x.at.direct;

function bump(m: Rows, a: Guid, b: Guid, d: number): void {
  let row = m.get(a);
  if (!row) { if (d < 0) throw new Error(`PartGraph: ${a} places ${b} would go below zero (a bug in the part graph)`); m.set(a, (row = new Map())); }
  const n = (row.get(b) ?? 0) + d;
  if (n < 0) throw new Error(`PartGraph: ${a} places ${b} would go below zero (a bug in the part graph)`);
  if (n) row.set(b, n); else { row.delete(b); if (!row.size) m.delete(a); }
}

/** 整张查一遍（走法的认法）。 */
function markOf(doc: { readonly [k: string]: unknown } | undefined): Mark | null {
  if (!doc || !Object.prototype.hasOwnProperty.call(doc, KEY)) return null;
  const L = doc[KEY];
  if (!Array.isArray(L)) return true;
  let bad: Set<JsonId> | null = null;
  for (const it of L) {
    if (readableItem(it)) continue;
    if (!isObj(it) || !isId(it[BY])) return true;
    (bad ??= new Set()).add(it[BY] as JsonId);
  }
  return bad;
}
/** 这几段写碰没碰 parts：没碰 = null；只落在某几项里面 = 那几项的身份；落在 parts 本身或整份 = "whole"。 */
export function partsTouched(writes: Iterable<JsonTouched>): Set<JsonId> | "whole" | null {
  let ids: Set<JsonId> | null = null;
  for (const w of writes) {
    const at = w.at, ch = w.children;
    if (at.length === 0) {
      if (ch === null || ch.by !== null || ch.ids.includes(KEY)) return "whole";
      continue;
    }
    if (at[0] !== KEY) continue;
    if (at.length === 1) {
      if (ch === null || ch.by !== BY) return "whole";
      for (const id of ch.ids) (ids ??= new Set()).add(id);
      continue;
    }
    const s = at[1];
    if (typeof s !== "object" || s === null || s.by !== BY) return "whole";
    (ids ??= new Set()).add(s.is);
  }
  return ids;
}
/** 这样东西被写过 parts 之后的记号。old = 之前的记号。 */
function nextMark(r: AssetReader, g: Guid, t: Set<JsonId> | "whole", old: Mark | null): Mark | null {
  const doc = r.doc(g) as { readonly [k: string]: unknown } | undefined;
  if (t === "whole" || old === true || !doc || !Array.isArray(doc[KEY])) return markOf(doc);
  const bad = new Set(old ?? []);
  for (const id of t) {
    const v = r.find(g, [KEY, { by: BY, is: id }]);
    if (v === undefined) { bad.delete(id); continue; }
    if (!isObj(v) || v[BY] !== id) return markOf(doc);
    if (readableItem(v)) bad.delete(id); else bad.add(id);
  }
  return bad.size ? bad : null;
}

/** 一个时刻的读法。 */
class Reads implements PartReads {
  readonly #fwd: (g: Guid) => Row;
  readonly #rev: (g: Guid) => Row;
  readonly #bad: (g: Guid) => boolean;
  readonly #ok: () => void;
  constructor(fwd: (g: Guid) => Row, rev: (g: Guid) => Row, bad: (g: Guid) => boolean, ok: () => void) { this.#fwd = fwd; this.#rev = rev; this.#bad = bad; this.#ok = ok; }
  places(owner: Guid): readonly Guid[] { this.#ok(); return this.#places(owner); }
  placedBy(of: Guid): readonly Guid[] {
    this.#ok();
    const m = this.#rev(of);
    if (!m) return EMPTY;
    const out: Guid[] = [];
    for (const a of m.keys()) if (!this.#bad(a)) out.push(a);
    return out.length ? Object.freeze(out.sort(byStr)) : EMPTY;
  }
  placeCount(owner: Guid, of: Guid): number { this.#ok(); return this.#bad(owner) ? 0 : this.#fwd(owner)?.get(of) ?? 0; }
  reaches(from: Guid, to: Guid): boolean {
    this.#ok();
    const seen = new Set<Guid>(), stack: Guid[] = [...this.#places(from)];
    while (stack.length) {
      const g = stack.pop()!;
      if (g === to) return true;
      if (seen.has(g)) continue;
      seen.add(g);
      for (const x of this.#places(g)) stack.push(x);
    }
    return false;
  }
  #places(owner: Guid): readonly Guid[] {
    const m = this.#fwd(owner);
    if (!m || !m.size || this.#bad(owner)) return EMPTY;
    return Object.freeze([...m.keys()].sort(byStr));
  }
}
function overlay(base: Row, d: Row, a: Guid): Row {
  if (!d) return base;
  const m = new Map(base ?? []);
  for (const [b, n] of d) {
    const v = (m.get(b) ?? 0) + n;
    if (v < 0) throw new Error(`PartGraph.now(): ${a} places ${b} comes out below zero (a bug in the part graph)`);
    if (v) m.set(b, v); else m.delete(b);
  }
  return m.size ? m : undefined;
}

/** 部件图。只在一处被喂：建的时候自己去听比对的人。 */
export class PartGraph {
  readonly #differ: RefDiffer;
  readonly #fwd: Rows = new Map();
  readonly #rev: Rows = new Map();
  readonly #marks = new Map<Guid, Mark>();
  readonly #fns: Settled[] = [];
  /** 做完的：上一次发布时的样子。 */
  readonly settled: PartReads;
  #broken: { readonly error: unknown } | null = null;

  /** 自己去听比对的人（建比对的人时要交 PART_SLOT）。比对的人接上工件之前、之后建都行。 */
  constructor(differ: RefDiffer) {
    if (!differ || typeof differ.onDiff !== "function") throw new Error("PartGraph: give it a RefDiffer");
    this.#differ = differ;
    this.settled = Object.freeze(new Reads((g) => this.#fwd.get(g), (g) => this.#rev.get(g), (g) => this.#marks.has(g), () => this.#ok()));
    differ.onDiff((c, ds) => {
      if (c === null || ds === null) { this.#guard(() => this.#rebuild()); this.#broken = null; this.#tell(null, null); }
      else if (!this.#broken) { let e: readonly PlaceEdge[] = []; this.#guard(() => { e = this.#apply(c, ds); }); this.#tell(c, e); }
    });
    if (differ.attached && !differ.broken) this.#rebuild();
  }

  /** 这张图自己补差补到一半抛了的那一个（null = 好的）。坏着时两个时刻的读法都抛；比对的人 rebuild() 之后好。 */
  get broken(): { readonly error: unknown } | null { return this.#broken; }

  /** 这一刻：做完的，叠上比对的人 pending() 里某个部件的 of 那一种；这一步碰过 parts 的东西的记号现查。不改表。用完就扔。 */
  now(): PartReads {
    this.#ok();
    const d = this.#differ, ds = d.pending(), ws = d.pendingWrites();
    const f: Rows = new Map(), rv: Rows = new Map();
    const add = (m: Rows, a: Guid, b: Guid, n: number) => { let row = m.get(a); if (!row) m.set(a, (row = new Map())); row.set(b, (row.get(b) ?? 0) + n); };
    for (const x of ds) if (ofDelta(x)) { add(f, x.user, x.target, x.d); add(rv, x.target, x.user, x.d); }
    const marks = new Map<Guid, boolean>(), r = d.reader;
    for (const [g, xs] of ws) {
      const t = partsTouched(xs);
      if (t) marks.set(g, nextMark(r, g, t, this.#marks.get(g) ?? null) !== null);
    }
    if (!f.size && !marks.size) return this.settled;
    const cf = new Map<Guid, Row>(), cr = new Map<Guid, Row>();
    const row = (cache: Map<Guid, Row>, base: Rows, dd: Rows, g: Guid) => { if (!cache.has(g)) cache.set(g, overlay(base.get(g), dd.get(g), g)); return cache.get(g); };
    return Object.freeze(new Reads((g) => row(cf, this.#fwd, f, g), (g) => row(cr, this.#rev, rv, g), (g) => marks.get(g) ?? this.#marks.has(g), () => this.#ok()));
  }

  /** 每次发布补完之后叫。c = 那一次的清单；edges = 那一次里「摆」变了的边（一对只出现一次，可以多报不许漏）。两个 null = 从头来过。交回退订的函数。 */
  onSettled(fn: Settled): () => void {
    if (typeof fn !== "function") throw new Error("PartGraph.onSettled: fn is a function");
    const box: Settled = (c, e) => fn(c, e);
    this.#fns.push(box);
    return () => { const i = this.#fns.indexOf(box); if (i >= 0) this.#fns.splice(i, 1); };
  }

  /** 不接工件，照现在的样子算一份（规矩的「从头查」用）。 */
  static scan(reader: AssetReader): PartReads {
    const f: Rows = new Map(), rv: Rows = new Map();
    for (const g of reader.guids()) {
      const ps = partsIn(reader.doc(g));
      if (ps === "unreadable") continue;
      for (const it of ps) { bump(f, g, it.of.ref, 1); bump(rv, it.of.ref, g, 1); }
    }
    return Object.freeze(new Reads((g) => f.get(g), (g) => rv.get(g), () => false, () => {}));
  }

  // ---- 里面 ----
  #ok(): void {
    const b = this.#differ.broken;
    if (b) throw new Error(`PartGraph: the RefDiffer is broken (call rebuild() on it first): ${String((b.error as Error)?.message ?? b.error)}`);
    const m = this.#broken;
    if (m) throw new Error(`PartGraph is broken (call rebuild() on the RefDiffer first): ${String((m.error as Error)?.message ?? m.error)}`);
  }
  #guard(f: () => void): void {
    try { f(); } catch (e) { this.#broken = Object.freeze({ error: e }); throw e; }
  }
  #rebuild(): void {
    this.#fwd.clear(); this.#rev.clear(); this.#marks.clear();
    const d = this.#differ, r = d.reader;
    for (const x of d.all()) if (x.at.key === KEY && x.at.item !== null && x.at.field === "of" && x.at.direct) { bump(this.#fwd, x.user, x.target, 1); bump(this.#rev, x.target, x.user, 1); }
    for (const g of r.guids()) { const m = markOf(r.doc(g) as { readonly [k: string]: unknown } | undefined); if (m) this.#marks.set(g, m); }
  }
  #apply(c: AssetChanges, ds: readonly RefDelta[]): readonly PlaceEdge[] {
    const seen = new Set<string>(), edges: PlaceEdge[] = [];
    const edge = (owner: Guid, of: Guid) => { const k = `${owner}\u0001${of}`; if (!seen.has(k)) { seen.add(k); edges.push(Object.freeze({ owner, of })); } };
    for (const x of ds) if (ofDelta(x)) { bump(this.#fwd, x.user, x.target, x.d); bump(this.#rev, x.target, x.user, x.d); edge(x.user, x.target); }
    const r = this.#differ.reader;
    for (const [g, a] of c.assets) {
      const t = partsTouched(a.json);
      if (!t) continue;
      const old = this.#marks.get(g) ?? null, next = nextMark(r, g, t, old);
      if (next) this.#marks.set(g, next); else this.#marks.delete(g);
      if ((old === null) !== (next === null)) { const row = this.#fwd.get(g); if (row) for (const of of row.keys()) edge(g, of); }
    }
    return Object.freeze(edges);
  }
  #tell(c: AssetChanges | null, e: readonly PlaceEdge[] | null): void {
    let first: { error: unknown } | null = null;
    for (const fn of [...this.#fns]) { try { fn(c, e); } catch (x) { first ??= { error: x }; } }
    if (first) throw first.error;
  }
}
