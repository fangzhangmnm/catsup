// lib/expansion/part-graph.ts —— 部件图：谁的部件摆着谁、各几次（大刀第十三刀（改）第 3 节；大刀第十四刀第 2.3 节；施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十三刀（改）第 2 段；按次数记、变了的边、走得到走不到从第 1 段的 lib/expansion/graph.ts 搬来重排）。
// edited 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十四刀第 2 段）：直接听工件。每次发布对清单里每个主人：partChanges 说 "all"
//   （或者它的 refs 里有落在 parts 上、却说不出是哪一项的那种）= 那一行照现在的清单重数、记号整张重查；否则照它的 refs 里
//   「exact，而且 at 正好是 ["parts", { by: "guid", is }, "of"]」的那几条加减，记号只重查 items 里那几项。now() 同样的做法叠在 unpublished() 上。
// 它认识：parts 那张对着 guid 的清单、部件的 of、摆。自己不留任何旧值（换摆的是谁时，旧的那一条从 refs 里的「少了」来）。
// 次数的记法：一项最上面的 of 是一个引用就记一次（认不认得出另打记号、读时滤掉：有记号的东西当它什么都不摆）。
//   记号：哪些东西的 parts 现在认不出（说得出是哪几项的记那几项的身份；说不出的记「整张」）。记号变了 = 它摆着的每一样都算「摆变了的边」。
// 坏了：照 lib/dependency/derived.ts 那一句（记 fault、从头重算、叫听的人两个 null；重算也坏 = 读就抛；订阅的口里不往外抛）。
//   onSettled 的听的人抛了不算它坏（表是对的）：别的照叫，叫完把第一个往外抛（工件照它的规矩记成听的人的错）。
// 代价（指导意见）：一次发布随那一次 of 那一种的 refs 条数，加上要重查的项（整张 = 那一张的长度）；now() 同样随这一步；从头来过随整份文件。
import type { AssetChanges, AssetReader, Guid } from "../asset-workpiece/index.ts";
import { refChanges, type RefChange, type RefRow } from "../dependency/refs.ts";
import type { JsonId } from "../undo/index.ts";
import { Derived, needSource, type GraphSource } from "../dependency/derived.ts";
import { isObj, partChanges, partsIn, readableItem } from "./parts-read.ts";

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

const KEY = "parts", BY = "guid";
const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const EMPTY: readonly never[] = Object.freeze([]);
/** 一项的身份是不是一个身份值（JSON 里的数一定是有限的，所以只看类型）。 */
const isId = (v: unknown): v is JsonId => typeof v === "string" || typeof v === "number";
type Rows = Map<Guid, Map<Guid, number>>;
const NO_REFS: RefRow = Object.freeze([]);
type Row = ReadonlyMap<Guid, number> | undefined;
/** parts 认不出的记号：true = 整张认不出、说不出是哪几项；一个集合 = 认不出的那几项的身份。没有记号（null）= 认得出。 */
type Mark = true | ReadonlySet<JsonId>;

/** 一条 ref 是不是「某一项最上面的 of」：exact，at 正好是 ["parts", { by: "guid", is }, "of"]。 */
const isOfRef = (x: RefChange) => x.exact && x.at.length === 3 && x.at[0] === KEY && x.at[2] === "of" && typeof x.at[1] === "object" && x.at[1] !== null && x.at[1].by === BY;
/** 落在 parts 上、却说不出是哪一项的 ref（parts 本身被整个写、清单不是按 guid 走到的）= 这个主人要整行重数。 */
const vagueParts = (x: RefChange) => x.at.length >= 1 && x.at[0] === KEY && (x.at.length < 2 || typeof x.at[1] !== "object" || x.at[1] === null || x.at[1].by !== BY);
/** 一样东西现在的 parts 里每一项最上面的 of 指着谁（是引用就记，认不认得出不管）。 */
function ofRow(doc: { readonly [k: string]: unknown } | undefined): Map<Guid, number> {
  const m = new Map<Guid, number>();
  const L = doc && Object.prototype.hasOwnProperty.call(doc, KEY) ? doc[KEY] : undefined;
  if (Array.isArray(L)) for (const it of L) {
    if (!isObj(it)) continue;
    const of = it.of;
    if (!isObj(of)) continue;
    const ks = Object.keys(of);
    if (ks.length === 1 && ks[0] === "ref" && typeof of.ref === "string") m.set(of.ref, (m.get(of.ref) ?? 0) + 1);
  }
  return m;
}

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
/** 这样东西被写过 parts 之后的记号。old = 之前的记号。 */
function nextMark(r: AssetReader, g: Guid, t: ReadonlySet<JsonId> | "all", old: Mark | null): Mark | null {
  const doc = r.doc(g) as { readonly [k: string]: unknown } | undefined;
  if (t === "all" || old === true || !doc || !Array.isArray(doc[KEY])) return markOf(doc);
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

/** 部件图。只在一处被喂：建的时候自己去听工件。 */
export class PartGraph {
  readonly #src: GraphSource;
  readonly #fwd: Rows = new Map();
  readonly #rev: Rows = new Map();
  readonly #marks = new Map<Guid, Mark>();
  readonly #fns: Settled[] = [];
  readonly #d = new Derived("PartGraph");
  /** 做完的：上一次发布时的样子。 */
  readonly settled: PartReads;

  /** 建的时候照现在的样子从头数一遍，之后听工件的每次发布。 */
  constructor(src: GraphSource) {
    needSource(src, "PartGraph");
    this.#src = src;
    this.settled = Object.freeze(new Reads((g) => this.#fwd.get(g), (g) => this.#rev.get(g), (g) => this.#marks.has(g), () => this.#d.ok()));
    this.#d.recompute(() => this.#rebuild());
    src.onChanges((c) => {
      let e: readonly PlaceEdge[] = [];
      const again = this.#d.update(() => { e = this.#apply(c); }, () => this.#rebuild());
      if (again) this.#tell(null, null); else this.#tell(c, e);
    });
  }

  /** 补差出过的第一个错（null = 没出过）。出错之后这张表已经从头重算过、听的人听到过两个 null。 */
  get fault(): { readonly error: unknown } | null { return this.#d.fault; }
  /** 从头来过（load 进来东西之后叫），叫一遍听的人两个 null。重数抛了 = 读就抛，原样往外抛（不叫听的人）。 */
  rebuild(): void { this.#d.recompute(() => this.#rebuild()); this.#tell(null, null); }

  /** 这一刻：做完的，叠上这一步到现在的 refs 里 of 那一种；这一步碰过的项的记号现查。不改表。用完就扔。 */
  now(): PartReads {
    this.#d.ok();
    const u = this.#src.unpublished();
    if (!u) return this.settled;
    const f: Rows = new Map(), rv: Rows = new Map(), r = this.#src.reader;
    const add = (m: Rows, a: Guid, b: Guid, n: number) => { let row = m.get(a); if (!row) m.set(a, (row = new Map())); row.set(b, (row.get(b) ?? 0) + n); };
    const pc = partChanges(u), marks = new Map<Guid, boolean>();
    const rc = refChanges(u, r);
    for (const g of u.assets.keys()) {
      const t = pc.items.get(g), xs = rc.get(g) ?? NO_REFS;
      if (t === "all" || xs === "recount" || xs.some(vagueParts)) {
        const next = ofRow(r.doc(g) as { readonly [k: string]: unknown } | undefined), old = this.#fwd.get(g);
        for (const [b, n] of next) { add(f, g, b, n); add(rv, b, g, n); }
        if (old) for (const [b, n] of old) { add(f, g, b, -n); add(rv, b, g, -n); }
        marks.set(g, markOf(r.doc(g) as { readonly [k: string]: unknown } | undefined) !== null);
        continue;
      }
      for (const x of xs) if (isOfRef(x)) { add(f, g, x.target, x.d); add(rv, x.target, g, x.d); }
      if (t) marks.set(g, nextMark(r, g, t, this.#marks.get(g) ?? null) !== null);
    }
    if (!f.size && !marks.size) return this.settled;
    const cf = new Map<Guid, Row>(), cr = new Map<Guid, Row>();
    const row = (cache: Map<Guid, Row>, base: Rows, dd: Rows, g: Guid) => { if (!cache.has(g)) cache.set(g, overlay(base.get(g), dd.get(g), g)); return cache.get(g); };
    return Object.freeze(new Reads((g) => row(cf, this.#fwd, f, g), (g) => row(cr, this.#rev, rv, g), (g) => marks.get(g) ?? this.#marks.has(g), () => this.#d.ok()));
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
  #rebuild(): void {
    this.#fwd.clear(); this.#rev.clear(); this.#marks.clear();
    const r = this.#src.reader;
    for (const g of r.guids()) {
      const doc = r.doc(g) as { readonly [k: string]: unknown } | undefined;
      for (const [b, n] of ofRow(doc)) { bump(this.#fwd, g, b, n); bump(this.#rev, b, g, n); }
      const m = markOf(doc); if (m) this.#marks.set(g, m);
    }
  }
  #apply(c: AssetChanges): readonly PlaceEdge[] {
    const seen = new Set<string>(), edges: PlaceEdge[] = [];
    const edge = (owner: Guid, of: Guid) => { const k = `${owner}\u0001${of}`; if (!seen.has(k)) { seen.add(k); edges.push(Object.freeze({ owner, of })); } };
    const r = this.#src.reader, pc = partChanges(c), rc = refChanges(c, r);
    for (const g of c.assets.keys()) {
      const t = pc.items.get(g), old = this.#marks.get(g) ?? null, xs = rc.get(g) ?? NO_REFS;
      let next: Mark | null;
      if (t === "all" || xs === "recount" || xs.some(vagueParts)) {
        const doc = r.doc(g) as { readonly [k: string]: unknown } | undefined, now = ofRow(doc), was = this.#fwd.get(g);
        if (was) for (const [b, n] of [...was]) { bump(this.#fwd, g, b, -n); bump(this.#rev, b, g, -n); if (now.get(b) !== n) edge(g, b); }
        for (const [b, n] of now) { bump(this.#fwd, g, b, n); bump(this.#rev, b, g, n); if (!was || was.get(b) !== n) edge(g, b); }
        next = markOf(doc);
      } else {
        for (const x of xs) if (isOfRef(x)) { bump(this.#fwd, g, x.target, x.d); bump(this.#rev, x.target, g, x.d); edge(g, x.target); }
        if (!t) continue;
        next = nextMark(r, g, t, old);
      }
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
