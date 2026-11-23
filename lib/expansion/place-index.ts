// lib/expansion/place-index.ts —— 谁摆着谁（大刀第十刀第 2 节；施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十刀第 2 段）。
// 从工件算出来的：不是真相，不进撤销、不进文件，随时能从头重算（rebuild）。坏了、不对了 = rebuild 一次，不为它加别的机制。
// 存法【统筹】：每个有部件的东西一张「部件的 guid → 它摆的是谁」，加一张反过来的「谁被谁摆着、几次」。
//   删部件、换摆的是谁时，旧的摆的是谁从第一张里查，不向读的面要旧值。
// 补（apply）：清单里一样东西的 json 有一处落在 parts 上——parts 本身或者更上面（整份）= 这样东西整张重读；
//   parts 里的某几项（那一项本身、它的 of、它的 override 这个键本身）= 只重读这几项（读不到 = 没了；读到认不出的 = 整张重读）；别的地方 = 不管。
//   override 这个键本身也重读那一项（施工单写的是「本身，或者它们的 of」）：override 被换成不是字典，整张就认不出了（第 1 节的认法），不重读就和 rebuild 对不上。
// 一张 parts 里部件的 guid 重了（规矩不许，打开文件时可能有）：第一张记先出现的那一项，后面重的那几项摆的是谁另记一份，places / 反过来那张都算它们；
//   这样东西再有逐项的写，整张重读（逐项的地址在 guid 重了的清单上走不通，JSON 那一层也不让逐项写）。
// 代价（指导意见）：apply 随清单里提到的部件数涨；整张重读随那一张的长度；reaches 随走到的东西数；places / placedBy 第一次问时排一次序，之后改了才重排。
// 大刀第十一刀第 1 节（2026-11-23，Claude Opus 5.5，Catsup小弟）：apply 交回这一次里变了的边——每一对（owner、of）「owner 的部件摆 of 几次」补齐前后不一样的。
//   算法：apply 里每一次 #bump 记到一张「这一对净变了几次」的表上，补完交回净数不是零的那几对。所有改次数的路（整张重读、逐项、guid 重了的那几项、
//   一样东西整个没了 = 整张重读读到空的、认不出）都经 #bump，所以不会漏；整张重读读回一模一样的 = 净数是零 = 不报。
import type { AssetChange, AssetChanges, AssetReader, Guid, JsonId, JsonTouched } from "../asset-workpiece/index.ts";
import { partsIn, readableItem } from "./parts-read.ts";

/** 一样东西的 json 上这一处写落在 parts 的哪儿：整张 / 这几项 / 不相干。 */
type Hit = "whole" | readonly JsonId[] | null;
function hitOf(t: JsonTouched): Hit {
  const at = t.at, ch = t.children;
  if (at.length === 0) {
    if (ch === null) return "whole";
    return ch.by === null && ch.ids.includes("parts") ? "whole" : null;
  }
  if (at[0] !== "parts") return null;
  if (at.length === 1) {
    if (ch === null || ch.by !== "guid") return "whole";
    const s = ch.sub;
    return s.length === 0 || s[0] === "of" || (s.length === 1 && s[0] === "override") ? ch.ids : null;
  }
  const step = at[1];
  if (typeof step === "string" || step.by !== "guid") return "whole";
  const X = [step.is];
  if (at.length === 2) {
    if (ch === null) return X;
    if (ch.by !== null) return "whole";
    return ch.ids.includes("of") || ch.ids.includes("override") || ch.ids.includes("guid") ? X : null;
  }
  if (at[2] === "of") return X;
  return at[2] === "override" && at.length === 3 && ch === null ? X : null;
}
/** 一样东西这一段里 parts 上变了什么：整张重读 / 重读这几项 / 没碰（同文件夹里的规矩也用它）。 */
export function partsHit(a: AssetChange): "whole" | ReadonlySet<JsonId> | null {
  let items: Set<JsonId> | null = null;
  for (const t of a.json) {
    const h = hitOf(t);
    if (h === "whole") return "whole";
    if (h) for (const id of h) (items ??= new Set()).add(id);
  }
  return items;
}

interface Owned { readonly map: Map<Guid, Guid>; extra: Guid[] | null; sorted: readonly Guid[] | null }
const EMPTY: readonly Guid[] = Object.freeze([]);
/** 一条变了的边：owner 的部件摆 of 的次数这一次动过。 */
export interface PlaceEdge { readonly owner: Guid; readonly of: Guid }
const NO_EDGES: readonly PlaceEdge[] = Object.freeze([]);

/** 谁摆着谁。从工件算出来的：不是真相，随时能从头重算。 */
export class PlaceIndex {
  /** 有部件的东西 → 它的部件摆着谁；parts 认不出 = "unreadable"；没有部件（含不在）= 不在这里。 */
  readonly #own = new Map<Guid, Owned | "unreadable">();
  /** 被摆的 → 谁摆着它、几次。 */
  readonly #rev = new Map<Guid, Map<Guid, number>>();
  readonly #revSorted = new Map<Guid, readonly Guid[]>();
  /** apply 进行中：owner → of → 净变了几次；不在 apply 里 = null（rebuild 不记）。 */
  #net: Map<Guid, Map<Guid, number>> | null = null;

  /** 照现在的样子从头算一遍。打开文件之后叫一次；怀疑它不对时也叫它。 */
  rebuild(r: AssetReader): void {
    this.#own.clear(); this.#rev.clear(); this.#revSorted.clear();
    for (const g of r.guids()) this.#read(r, g);
  }
  /** 照一份清单补齐：清单里提到的地方重读一遍。同一份清单补两次和补一次一样（第二次交回空的）。
   *  交回这一次里变了的边：owner 的部件摆 of 的次数动过（多了、少了、从有到没有、从没有到有）。一对只出现一次，照 owner、of 排；
   *  什么都没变 = 空的。一样东西整个没了：它原来摆着的每一样各是一条。 */
  apply(r: AssetReader, c: AssetChanges): readonly PlaceEdge[] {
    const net = (this.#net = new Map());
    try {
      for (const [g, a] of c.assets) {
        const h = partsHit(a);
        if (h === null) continue;
        if (h === "whole") { this.#drop(g); this.#read(r, g); continue; }
        this.#items(r, g, h);
      }
    } finally { this.#net = null; }
    const out: PlaceEdge[] = [];
    for (const owner of [...net.keys()].sort()) {
      const m = net.get(owner)!;
      for (const of of [...m.keys()].sort()) if (m.get(of) !== 0) out.push(Object.freeze({ owner, of }));
    }
    return out.length ? Object.freeze(out) : NO_EDGES;
  }
  /** owner 的部件直接摆着的东西（去过重，照 GUID 排）。owner 的 parts 认不出 = 空的。 */
  places(owner: Guid): readonly Guid[] {
    const o = this.#own.get(owner);
    if (o === undefined || o === "unreadable") return EMPTY;
    if (o.sorted === null) {
      const s = new Set(o.map.values());
      if (o.extra) for (const x of o.extra) s.add(x);
      o.sorted = Object.freeze([...s].sort());
    }
    return o.sorted;
  }
  /** 直接摆着 of 的那些东西（去过重，照 GUID 排）。 */
  placedBy(of: Guid): readonly Guid[] {
    let s = this.#revSorted.get(of);
    if (s === undefined) {
      const m = this.#rev.get(of);
      if (!m) return EMPTY;
      s = Object.freeze([...m.keys()].sort());
      this.#revSorted.set(of, s);
    }
    return s;
  }
  /** 从 from 顺着「摆」走不走得到 to（一层一层；from 自己不算；经过不在的东西的那一枝到此为止）。 */
  reaches(from: Guid, to: Guid): boolean {
    const seen = new Set<Guid>(), stack: Guid[] = [];
    const push = (g: Guid) => {
      const o = this.#own.get(g);
      if (o === undefined || o === "unreadable") return;
      for (const x of o.map.values()) stack.push(x);
      if (o.extra) for (const x of o.extra) stack.push(x);
    };
    push(from);
    while (stack.length) {
      const g = stack.pop()!;
      if (g === to) return true;
      if (seen.has(g)) continue;
      seen.add(g); push(g);
    }
    return false;
  }

  // ---- 里面 ----
  #bump(of: Guid, owner: Guid, d: number): void {
    const net = this.#net;
    if (net) { let n = net.get(owner); if (!n) net.set(owner, (n = new Map())); n.set(of, (n.get(of) ?? 0) + d); }
    let m = this.#rev.get(of);
    if (!m) { if (d < 0) throw new Error(`PlaceIndex: ${of} placed by ${owner} went below zero`); this.#rev.set(of, (m = new Map())); }
    const n = (m.get(owner) ?? 0) + d;
    if (n < 0) throw new Error(`PlaceIndex: ${of} placed by ${owner} went below zero`);
    const had = m.has(owner);
    if (n === 0) m.delete(owner); else m.set(owner, n);
    if (had !== (n !== 0)) this.#revSorted.delete(of);
    if (m.size === 0) this.#rev.delete(of);
  }
  /** 把 owner 记的那一份全拿掉（旧的摆的是谁从自己这里查）。 */
  #drop(owner: Guid): void {
    const o = this.#own.get(owner);
    if (o === undefined) return;
    this.#own.delete(owner);
    if (o === "unreadable") return;
    for (const of of o.map.values()) this.#bump(of, owner, -1);
    if (o.extra) for (const of of o.extra) this.#bump(of, owner, -1);
  }
  /** 整张读 owner（之前那一份已经拿掉了）。 */
  #read(r: AssetReader, owner: Guid): void {
    const ps = partsIn(r.doc(owner));
    if (ps === "unreadable") { this.#own.set(owner, "unreadable"); return; }
    if (ps.length === 0) return;
    const o: Owned = { map: new Map(), extra: null, sorted: null };
    for (const it of ps) {
      const of = it.of.ref;
      if (o.map.has(it.guid)) (o.extra ??= []).push(of); else o.map.set(it.guid, of);
      this.#bump(of, owner, 1);
    }
    this.#own.set(owner, o);
  }
  /** 只重读 owner 的这几项；走不了逐项的（之前认不出 / 没有部件 / guid 重过 / 读到认不出的一项）= 整张重读。 */
  #items(r: AssetReader, owner: Guid, ids: ReadonlySet<JsonId>): void {
    const o = this.#own.get(owner);
    const whole = () => { this.#drop(owner); this.#read(r, owner); };
    if (o === undefined || o === "unreadable" || o.extra !== null) { whole(); return; }
    const got: [Guid, Guid | undefined][] = [];
    for (const id of ids) {
      if (typeof id !== "string") { whole(); return; }
      const v = r.find(owner, ["parts", { by: "guid", is: id }]);
      if (v === undefined) { got.push([id, undefined]); continue; }
      if (!readableItem(v)) { whole(); return; }
      got.push([id, v.of.ref]);
    }
    for (const [id, of] of got) {
      const old = o.map.get(id);
      if (old === of) continue;
      if (old !== undefined) { this.#bump(old, owner, -1); o.map.delete(id); }
      if (of !== undefined) { this.#bump(of, owner, 1); o.map.set(id, of); }
      o.sorted = null;
    }
    if (o.map.size === 0) this.#own.delete(owner);
  }
}
