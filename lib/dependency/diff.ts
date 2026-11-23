// lib/dependency/diff.ts —— 比对的人：记着上一次发布时每一处引用指着谁，每次发布比出「引用变了什么」（大刀第十三刀（改）第 1 节；施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十三刀（改）第 1 段；认引用、细到项、听的人出错怎么办这几段从第 1 段的 lib/expansion/graph.ts 搬来重排）。
// 它认识：一样东西、它最上面的键、一处引用（恰好一个键 ref、值是字符串的对象，任何深度；最上面头三个保留的键不算）、出现几次。
//   它不认识这些引用是什么意思。「某个最上面的键是一张对着 by 的清单」由懂的人在建它时告诉它（KeyedSlot），它只拿来把一处引用定位到项。
// 成一张清单（统筹 11-23 定，B）：登记过的键的值是数组，每一项是字典、有 by 这个字段、值是字符串或者有限的数。不要求互不相同：
//   同一个身份下可以有好几项，这几项里的引用 item 都是那个身份。不成 = 整个键照普通的值记（item 是 null）。成和不成来回变 = 这个键的引用先减后加。
// 旧记录【统筹；对规模敏感】：每样东西 → 每个最上面的键 → 普通的键：这一格里的引用（指着谁、是不是 direct），照出现的先后；
//   成清单的键：项的身份 → 那几项各自里的引用（field、指着谁、direct），照出现的先后。旧值只在这里留一份。
// 照一次发布比（清单里每样东西只看 json 那一栏）：整份 = 整条重读；落在普通的键上或者里面 = 这个键重读；
//   落在成清单的键的某几项里面 = 只重读这几项（读不到 = 这一项没了）；落在清单本身、认不出是哪一项、这个键现在有重的身份 = 这个键重读。
//   逐项补完再核一次：项数对不上（插进来的身份和已有的重了、某一项改了身份、某一项不再成项）= 这个键重读，逐项那一份不算数。
//   重读出来和旧记录不一样的地方就是这一次的差（按次数比，没变的不报）；旧记录换成新的。
// pending()：拿工件的 pending() 那份清单（这一步开头到现在），照同样的法子比，只算差、不换旧记录。
//   这一步里发过帧的：帧发布过的地方也一起重读（预演会回到记号再跑，「帧里加了、又被退掉」的东西这一步开头到现在没变，
//   但上一次发布有它）。现在和上一次发布不一样的地方，不是这一步开头以来变了，就是这一步里哪一帧发布过（施工记录有推一遍）。
//   帧碰过的地方攒到下一次不是帧的发布清掉；没清到（落定时没有东西可发布）只是下一步多读几处，答案不变。
// 坏了：它自己比到一半抛了 = 记在 broken 上、往外抛；之后 all() / pending() 都抛「先 rebuild()」，发布照旧到但不比；rebuild() 之后好。
//   坏了的时候不叫听的人——它没有东西可交（两个 null 的意思是「照 all() 重建」，坏着的 all() 交不出）。听的人读的时候自己看 broken。
// 代价（指导意见）：比一次随清单里提到的项数，加上被写过的普通键各自的大小；整张清单换随那一张的长度。不随全部东西。
//   一项变了读一次 doc（拿那一格的长度）、一次 find（拿那一项）。
import type { AssetChanges, AssetReader, Guid } from "../asset-workpiece/index.ts";
import type { Json, JsonId, JsonTouched } from "../undo/index.ts";

/** 「最上面的 key 这个键是一张对着 by 的清单」。懂的人在建它的时候告诉它；它自己不知道这张清单是什么意思。 */
export interface KeyedSlot { readonly key: string; readonly by: string }
/** 一处引用在哪。key = 这样东西最上面的哪个键。
 *  这个键是登记过的清单、而且现在成一张清单：item = 哪一项（的身份），field = 这一项最上面的哪个键，direct = 这个引用就是 field 那一格的值本身。
 *  不是：item、field 都是 null，direct = 这个引用就是 key 那一格的值本身。 */
export interface RefAt { readonly key: string; readonly item: JsonId | null; readonly field: string | null; readonly direct: boolean }
export interface RefDelta { readonly user: Guid; readonly at: RefAt; readonly target: Guid; readonly d: 1 | -1 }
export interface RefNow { readonly user: Guid; readonly at: RefAt; readonly target: Guid }
export type DiffSource = { readonly reader: AssetReader; onChanges(fn: (c: AssetChanges) => void): () => void; pending(): AssetChanges | null };
type DiffListener = (c: AssetChanges | null, deltas: readonly RefDelta[] | null) => void;

const RESERVED: ReadonlySet<string> = new Set(["_type", "_etag", "_timestamp"]);
const NONE: readonly never[] = Object.freeze([]);
const hasOwn = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const isDict = (v: unknown): v is { readonly [k: string]: Json } => !!v && typeof v === "object" && !Array.isArray(v);
const isId = (v: unknown): v is JsonId => typeof v === "string" || (typeof v === "number" && Number.isFinite(v));
type Doc = { readonly [k: string]: Json };

/** 一个值里的引用，照出现的先后交给 f；direct = 这个引用就是这个值本身。 */
function eachRef(v: unknown, top: boolean, f: (g: Guid, direct: boolean) => void): void {
  if (v === null || typeof v !== "object") return;
  if (Array.isArray(v)) { for (const e of v) eachRef(e, false, f); return; }
  const o = v as { readonly [k: string]: unknown }, ks = Object.keys(o);
  if (ks.length === 1 && ks[0] === "ref" && typeof o.ref === "string") { f(o.ref as Guid, top); return; }
  for (const k of ks) eachRef(o[k], false, f);
}

/** 普通的一格：[指着谁, direct] 两个一组摊平，照出现的先后。 */
type Cell = (Guid | boolean)[];
/** 一项：[field, 指着谁, direct] 三个一组摊平，照出现的先后。 */
type ItemRefs = (string | boolean)[];
/** 成清单的一格。items：身份 → 这个身份下各项的引用（平常只有一项）。size = 一共几项（= 那个数组的长度）。repeated = 有几个身份下不止一项。 */
interface ListCell { readonly by: string; readonly items: Map<JsonId, ItemRefs[]>; size: number; repeated: number }
type Slot = Cell | ListCell;
type Rec = Map<string, Slot>;
const isList = (s: Slot | undefined): s is ListCell => !!s && !Array.isArray(s);
const NO_REFS: ItemRefs = Object.freeze([]) as unknown as ItemRefs;

function readItem(it: Doc): ItemRefs {
  let out: ItemRefs | null = null;
  for (const f of Object.keys(it)) eachRef(it[f], true, (g, direct) => { (out ??= []).push(f, g, direct); });
  return out ?? NO_REFS;
}
/** 一个最上面的键现在的值读成一格；没有引用、也不成清单 = null。by = 这个键登记过的清单身份（没登记 = null）。 */
function readSlot(v: Json | undefined, by: string | null): Slot | null {
  if (v === undefined) return null;
  if (by !== null && Array.isArray(v) && v.every((it) => isDict(it) && hasOwn(it, by) && isId(it[by]))) {
    const items = new Map<JsonId, ItemRefs[]>();
    let repeated = 0;
    for (const it of v as Doc[]) {
      const id = it[by] as JsonId, x = readItem(it), was = items.get(id);
      if (!was) items.set(id, [x]);
      else { if (was.length === 1) repeated++; was.push(x); }
    }
    return { by, items, size: v.length, repeated };
  }
  let out: Cell | null = null;
  eachRef(v, true, (g, direct) => { (out ??= []).push(g, direct); });
  return out;
}

/** 一处引用的身份（比的时候用）。 */
const atKey = (item: JsonId | null, field: string | null, direct: boolean) =>
  `${item === null ? "-" : typeof item === "number" ? `n${item}` : `s${item}`}\u0001${field ?? "-"}\u0001${direct ? 1 : 0}`;

/** 按次数比的一张小账：一处 × 指着谁 → 净变了几次。 */
class Tally {
  readonly #m = new Map<string, { at: RefAt; target: Guid; n: number }>();
  readonly key: string;
  constructor(key: string) { this.key = key; }
  add(item: JsonId | null, field: string | null, direct: boolean, target: Guid, d: 1 | -1): void {
    const k = `${atKey(item, field, direct)}\u0001${target}`;
    let e = this.#m.get(k);
    if (!e) { e = { at: Object.freeze({ key: this.key, item, field, direct }), target, n: 0 }; this.#m.set(k, e); }
    e.n += d;
  }
  slot(s: Slot | null | undefined, d: 1 | -1): void {
    if (!s) return;
    if (!isList(s)) { for (let i = 0; i < s.length; i += 2) this.add(null, null, s[i + 1] as boolean, s[i] as Guid, d); return; }
    for (const [id, xs] of s.items) for (const x of xs) this.item(id, x, d);
  }
  item(id: JsonId, x: ItemRefs | undefined, d: 1 | -1): void {
    if (x) for (let i = 0; i < x.length; i += 3) this.add(id, x[i] as string, x[i + 2] as boolean, x[i + 1] as Guid, d);
  }
  /** 净差摊成一条一条（少了的在前），放进 out。 */
  emit(user: Guid, out: RefDelta[]): void {
    for (const sign of [-1, 1] as const) for (const e of this.#m.values()) {
      const n = e.n * sign;   // 和这一轮同号的才摊
      for (let i = 0; i < n; i++) out.push(Object.freeze({ user, at: e.at, target: e.target, d: sign }));
    }
  }
}

/** 一样东西这一次被写到了哪：整份 / 要重读的键 / 只重读几项的键。只写了保留的键 = null。 */
interface Touched { whole: boolean; keys: Set<string>; items: Map<string, Set<JsonId>> }
function touched(writes: Iterable<JsonTouched>, keyed: ReadonlyMap<string, string>): Touched | null {
  const t: Touched = { whole: false, keys: new Set(), items: new Map() };
  const item = (k: string, id: JsonId) => { let s = t.items.get(k); if (!s) t.items.set(k, (s = new Set())); s.add(id); };
  let any = false;
  for (const w of writes) {
    const at = w.at, ch = w.children;
    if (at.length === 0) {
      if (ch === null || ch.by !== null) { t.whole = true; return t; }
      for (const id of ch.ids) {
        if (typeof id !== "string") { t.whole = true; return t; }
        if (!RESERVED.has(id)) { t.keys.add(id); any = true; }
      }
      continue;
    }
    const k = at[0];
    if (typeof k !== "string") { t.whole = true; return t; }
    if (RESERVED.has(k)) continue;
    any = true;
    const by = keyed.get(k);
    if (by === undefined) { t.keys.add(k); continue; }
    if (at.length === 1) {
      if (ch !== null && ch.by === by) for (const id of ch.ids) item(k, id);
      else t.keys.add(k);
      continue;
    }
    const s = at[1];
    if (typeof s === "object" && s !== null && s.by === by) item(k, s.is);
    else t.keys.add(k);
  }
  return any ? t : null;
}

/** 比对的人。只在一处被喂：attach 之后自己听发布。 */
export class RefDiffer {
  readonly #keyed: ReadonlyMap<string, string>;
  readonly #rec = new Map<Guid, Rec>();
  #src: DiffSource | null = null;
  #off: (() => void) | null = null;
  readonly #fns: DiffListener[] = [];
  #fault: { readonly error: unknown } | null = null;
  #broken: { readonly error: unknown } | null = null;
  /** 上一次不是帧的发布之后，帧发布过的写：每样东西 → 那几段 json 写。 */
  readonly #frames = new Map<Guid, JsonTouched[]>();

  constructor(opts?: { readonly keyed?: readonly KeyedSlot[] }) {
    const m = new Map<string, string>();
    for (const s of opts?.keyed ?? []) {
      if (!s || typeof s.key !== "string" || !s.key || typeof s.by !== "string" || !s.by) throw new Error("RefDiffer: a keyed slot is { key, by }: non-empty strings");
      if (RESERVED.has(s.key)) throw new Error(`RefDiffer: ${s.key} is a reserved key`);
      if (m.has(s.key)) throw new Error(`RefDiffer: ${s.key} is registered twice`);
      m.set(s.key, s.by);
    }
    this.#keyed = m;
  }

  /** 接上一份工件：把现在的样子读成旧记录，并且自己去听它的发布。只许接一次；没接之前别的都抛。接完叫一遍 onDiff 的人（两个 null）。 */
  attach(src: DiffSource): void {
    if (this.#src) throw new Error("RefDiffer: attach only once");
    if (!src || typeof src !== "object" || !src.reader || typeof src.reader.doc !== "function" || typeof src.onChanges !== "function" || typeof src.pending !== "function") throw new Error("RefDiffer: attach to { reader, onChanges, pending }");
    this.#src = src;
    this.#off = src.onChanges((c) => this.#published(c));
    this.#readAll();
    this.#tell(null, null);
  }
  dispose(): void { this.#off?.(); this.#off = null; }
  /** 从头读一遍（load 进来东西之后、怀疑它不对时、它坏了之后）。读完叫一遍 onDiff 的人（两个 null）。 */
  rebuild(): void {
    this.#need();
    this.#readAll();
    this.#tell(null, null);
  }
  /** 每次发布比完之后叫，照登记的先后。两个都是 null = 从头来过，听的人自己照 all() 重建。交回退订的函数。 */
  onDiff(fn: DiffListener): () => void {
    if (typeof fn !== "function") throw new Error("RefDiffer.onDiff: fn is a function");
    const box: DiffListener = (c, d) => fn(c, d);
    this.#fns.push(box);
    return () => { const i = this.#fns.indexOf(box); if (i >= 0) this.#fns.splice(i, 1); };
  }
  /** 接上了没有（听的人建的时候看：接上了就马上照 all() 建）。 */
  get attached(): boolean { return this.#src !== null; }
  /** 旧记录里的每一处引用（= 上一次发布时的样子）。 */
  all(): Iterable<RefNow> { this.#good(); return this.#each(); }
  *#each(): Iterable<RefNow> {
    for (const [user, rec] of this.#rec) for (const [key, s] of rec) {
      if (!isList(s)) { for (let i = 0; i < s.length; i += 2) yield Object.freeze({ user, at: Object.freeze({ key, item: null, field: null, direct: s[i + 1] as boolean }), target: s[i] as Guid }); continue; }
      for (const [id, xs] of s.items) for (const x of xs) for (let i = 0; i < x.length; i += 3)
        yield Object.freeze({ user, at: Object.freeze({ key, item: id, field: x[i] as string, direct: x[i + 2] as boolean }), target: x[i + 1] as Guid });
    }
  }
  /** 这一刻和上一次发布之间，引用差了什么。现比，不存，不动旧记录。没有一步开着 = 空的。 */
  pending(): readonly RefDelta[] {
    const r = this.#good(), ws = this.#window();
    if (!ws.size) return NONE;
    const out: RefDelta[] = [];
    for (const [g, xs] of ws) this.#diff(r, g, xs, false, out);
    return out.length ? Object.freeze(out) : NONE;
  }
  /** 这一刻和上一次发布之间可能写过的地方（这一步开头以来的，加上这一步里帧发布过的）：每样东西 → 那几段 json 写。
   *  只会多不会少；没有一步开着 = 空的。给听的人在 pending() 之外还要现查别的东西时用（它不知道这些写是什么意思）。 */
  pendingWrites(): ReadonlyMap<Guid, readonly JsonTouched[]> { this.#good(); return this.#window(); }
  /** 接着的那份工件读的面。 */
  get reader(): AssetReader { return this.#need(); }
  /** 听的人抛过的第一个错（没抛过 = null）。 */
  get fault(): { readonly error: unknown } | null { return this.#fault; }
  clearFault(): void { this.#fault = null; }
  /** 它自己比到一半抛了 = 坏了（没坏 = null）。rebuild() 之后好。 */
  get broken(): { readonly error: unknown } | null { return this.#broken; }

  // ---- 里面 ----
  #window(): Map<Guid, JsonTouched[]> {
    const c = this.#src!.pending(), ws = new Map<Guid, JsonTouched[]>();
    if (!c) return ws;
    for (const [g, xs] of this.#frames) ws.set(g, [...xs]);
    for (const [g, a] of c.assets) { if (!a.json.length) continue; const xs = ws.get(g); if (xs) xs.push(...a.json); else ws.set(g, [...a.json]); }
    return ws;
  }
  #need(): AssetReader {
    if (!this.#src) throw new Error("RefDiffer: not attached yet (attach it to a workpiece first)");
    return this.#src.reader;
  }
  #good(): AssetReader {
    const r = this.#need();
    if (this.#broken) throw new Error(`RefDiffer is broken (call rebuild() first): ${String((this.#broken.error as Error)?.message ?? this.#broken.error)}`);
    return r;
  }
  #readAll(): void {
    const r = this.#need();
    this.#rec.clear(); this.#frames.clear();
    try {
      for (const g of r.guids()) { const rec = this.#readAsset(r.doc(g) as Doc | undefined); if (rec) this.#rec.set(g, rec); }
    } catch (e) { this.#rec.clear(); this.#broken = { error: e }; throw e; }
    this.#broken = null;
  }
  #readAsset(doc: Doc | undefined): Rec | null {
    if (!doc) return null;
    let rec: Rec | null = null;
    for (const k of Object.keys(doc)) {
      if (RESERVED.has(k)) continue;
      const s = readSlot(doc[k], this.#keyed.get(k) ?? null);
      if (s) (rec ??= new Map()).set(k, s);
    }
    return rec;
  }
  #published(c: AssetChanges): void {
    if (this.#broken) return;
    const r = this.#need(), out: RefDelta[] = [];
    try { for (const [g, a] of c.assets) this.#diff(r, g, a.json, true, out); }
    catch (e) { this.#broken = { error: e }; throw e; }
    if (c.why !== "frame") this.#frames.clear();
    else for (const [g, a] of c.assets) if (a.json.length) { const xs = this.#frames.get(g); if (xs) xs.push(...a.json); else this.#frames.set(g, [...a.json]); }
    this.#tell(c, out.length ? Object.freeze(out) : NONE);
  }
  #tell(c: AssetChanges | null, d: readonly RefDelta[] | null): void {
    for (const fn of [...this.#fns]) {
      try { fn(c, d); } catch (e) { this.#fault ??= { error: e }; }
    }
  }
  /** 一样东西照它这一次被写到的地方比；apply = 把旧记录换成新的。 */
  #diff(r: AssetReader, g: Guid, writes: Iterable<JsonTouched>, apply: boolean, out: RefDelta[]): void {
    const t = touched(writes, this.#keyed);
    if (!t) return;
    const doc = r.doc(g) as Doc | undefined, old = this.#rec.get(g);
    if (t.whole) {
      const next = this.#readAsset(doc);
      for (const k of new Set([...(old?.keys() ?? []), ...(next?.keys() ?? [])])) {
        const tl = new Tally(k);
        tl.slot(old?.get(k), -1); tl.slot(next?.get(k), 1);
        tl.emit(g, out);
      }
      if (apply) { if (next) this.#rec.set(g, next); else this.#rec.delete(g); }
      return;
    }
    let rec = old;
    const put = (k: string, s: Slot | null) => {
      if (!apply) return;
      if (s) { if (!rec) this.#rec.set(g, (rec = new Map())); rec.set(k, s); }
      else rec?.delete(k);
    };
    const whole = (k: string) => {
      const s = readSlot(doc?.[k], this.#keyed.get(k) ?? null), tl = new Tally(k);
      tl.slot(rec?.get(k), -1); tl.slot(s, 1); tl.emit(g, out);
      put(k, s);
    };
    for (const k of t.keys) whole(k);
    for (const [k, ids] of t.items) {
      if (t.keys.has(k)) continue;
      const s = rec?.get(k);
      if (!isList(s) || s.repeated > 0 || !this.#items(r, g, k, s, ids, doc, apply, out)) whole(k);
    }
    if (apply && rec && rec.size === 0) this.#rec.delete(g);
  }
  /** 只重读这几项；走不了逐项的（那一格不再是数组、读到的一项不成项、补完项数对不上）交回 false，什么都没报、没动。 */
  #items(r: AssetReader, g: Guid, k: string, s: ListCell, ids: ReadonlySet<JsonId>, doc: Doc | undefined, apply: boolean, out: RefDelta[]): boolean {
    const L = doc?.[k];
    if (!Array.isArray(L)) return false;
    const got: [JsonId, ItemRefs | null][] = [];
    let size = s.size;
    for (const id of ids) {
      const v = r.find(g, [k, { by: s.by, is: id }]);
      let x: ItemRefs | null = null;
      if (v !== undefined) {
        if (!isDict(v) || v[s.by] !== id) return false;
        x = readItem(v);
      }
      size += (x ? 1 : 0) - (s.items.get(id)?.length ?? 0);
      got.push([id, x]);
    }
    if (size !== L.length) return false;
    const tl = new Tally(k);
    for (const [id, x] of got) { tl.item(id, s.items.get(id)?.[0], -1); tl.item(id, x ?? undefined, 1); }
    tl.emit(g, out);
    if (apply) {
      for (const [id, x] of got) { if (x) s.items.set(id, [x]); else s.items.delete(id); }
      s.size = size;
    }
    return true;
  }
}
