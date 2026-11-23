// lib/asset-workpiece/refs.ts —— JSON 里的引用：认、数、改指（大刀第四刀第 5 节「依赖图」「repoint」）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第四刀）；第七刀第 3 节接当场的订阅（edited 2026-11-22 by Claude Opus 5.5）；第八刀第 5 节 clear / recount（edited 2026-11-23 by Claude Opus 5.5）。不 import 任何东西。
// 引用 = 恰好只有一个键 ref、值是字符串的对象（{ "ref": "<GUID>" }），任何深度；头三个保留的键不算。
// 依赖图靠 JsonStore 的 onWrite 维护：每一下写（当场叫，树正好是这一下刚做完的样子），旧值里的引用减、新值里的引用加，
//   所以一下写只随写进、换下来的那一块涨。
//   容器是那本大字典（null）= 整份数，头三个保留的键不算；容器是这样东西最上面那个字典 = 保留的键不算，别的照数；容器是清单 = 照数；
//   容器是别的字典：写的不是 ref、它现在也没有 ref 这个键 = 只数这一格（绝大多数走这里）；
//   不然看这个字典写之前（= 现在的样子把这一格换回 before）、写之后各是不是引用：都不是 = 只数这一格；有一头是 = 整个字典按写之前减、按写之后加。
//   「最上面那个字典」自己记（照 node === null 那一下的 after），不去问 JsonStore。

export const RESERVED: ReadonlySet<string> = new Set(["_type", "_etag", "_timestamp"]);
type V = unknown;

export function isRef(v: V): v is { readonly ref: string } {
  if (v === null || typeof v !== "object" || Array.isArray(v)) return false;
  const ks = Object.keys(v);
  return ks.length === 1 && ks[0] === "ref" && typeof (v as { ref: unknown }).ref === "string";
}
const bump = (d: Map<string, number>, k: string, n: number) => { const x = (d.get(k) ?? 0) + n; if (x) d.set(k, x); else d.delete(k); };
const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const isObj = (v: V): v is object => v !== null && typeof v === "object";
/** 不是数组的字典是不是引用（只有一个键 ref、值是字符串）：是 = 交回指着谁，不是 = null。不取全部的键（不造数组）。 */
function refOf(v: object): string | null {
  let n = 0, r: V;
  for (const k in v) { if (!own(v, k)) continue; if (++n > 1 || k !== "ref") return null; r = (v as { ref: V }).ref; }
  return n === 1 && typeof r === "string" ? r : null;
}
/** 一个字典有几个自己的键（不造数组）。 */
function keyCount(v: object): number { let n = 0; for (const k in v) if (own(v, k)) n++; return n; }
export interface RefCount { readonly guid: string; readonly count: number }

// ---- 第十四刀第 1.3 节：引用的差（「什么算一个引用」只在这一层说）----
type Step = string | { readonly by: string; readonly is: string | number };
type Path = readonly Step[];
/** 一处引用的增减：这样东西的 JSON 里，at 这条路上指着 target 的引用多了一个（d = 1）或者少了一个（d = -1）。
 *  at = 从这份 JSON 的根起、走得到的那一段路（字典的键一路往里；清单的项要这一段里是按身份写到它的才走得进）。
 *  exact = at 正好就是这个引用所在的那一格。false = 引用在 at 里面更深的地方，中间隔着走不过去的
 *  （没有身份的数组；被整个放进来、拿掉、换掉的清单）。 */
export interface RefChange { readonly at: Path; readonly exact: boolean; readonly target: string; readonly d: 1 | -1 }
/** 一份 JSON 里的每一个引用（头三个保留的键不算）。 */
export function eachRefIn(doc: V, f: (target: string) => void): void {
  if (typeof f !== "function") throw new Error("eachRefIn: f is a function");
  const walk = (v: V): void => {
    if (!isObj(v)) return;
    if (Array.isArray(v)) { for (const x of v) walk(x); return; }
    const r = refOf(v);
    if (r !== null) { f(r); return; }
    for (const k in v) if (own(v, k)) walk((v as Record<string, V>)[k]);
  };
  if (!isObj(doc)) return;
  if (Array.isArray(doc)) { walk(doc); return; }
  for (const k in doc) if (own(doc, k) && !RESERVED.has(k)) walk((doc as Record<string, V>)[k]);
}
/** 底层交来的「这一处从什么变成了什么」→ 引用的差（同一处同一个指向一加一减抵掉）。doc = 这样东西现在的 JSON（没有 = undefined）。
 *  一个引用是「恰好一个键 ref、值是字符串」的字典，所以写在它里面一个键（加、删、换 ref）会让它本身变成或者不再是引用：
 *  这种只看那一处的上一层（再上去不受影响）。代价：随报来的处数和整个放进来、拿掉、换掉的值的大小。 */
export function refChangesOf(diff: (visit: (at: Path, before: V, after: V) => void) => void, doc: V): readonly RefChange[] {
  const net = new Map<string, { at: Path; exact: boolean; target: string; n: number }>();
  const add = (at: Path, exact: boolean, target: string, d: number) => {
    const k = `${exact ? 1 : 0}${target}\u0000${JSON.stringify(at)}`, e = net.get(k);
    if (e) e.n += d; else net.set(k, { at, exact, target, n: d });
  };
  const inVal = (path: Step[], v: V, d: number, exact: boolean, top: boolean): void => {
    if (!isObj(v)) return;
    if (Array.isArray(v)) { for (const x of v) inVal(path, x, d, false, false); return; }
    const r = refOf(v);
    if (r !== null) { add(Object.freeze(path.slice()), exact, r, d); return; }
    for (const k in v) {
      if (!own(v, k) || (top && RESERVED.has(k))) continue;
      if (exact) { path.push(k); inVal(path, (v as Record<string, V>)[k], d, true, false); path.pop(); }
      else inVal(path, (v as Record<string, V>)[k], d, false, false);
    }
  };
  /** 上一层可能变成 / 不再是引用的：上一层的路 → 这一层报来的键 → 前后。 */
  const ups = new Map<string, { at: Path; keys: Map<string, { before: V; after: V }> }>();
  diff((at, before, after) => {
    if (at.length && typeof at[0] === "string" && RESERVED.has(at[0])) return;
    if (before !== undefined) inVal(at.slice(), before, -1, true, at.length === 0);
    if (after !== undefined) inVal(at.slice(), after, 1, true, at.length === 0);
    const last = at[at.length - 1];
    if (at.length >= 2 && typeof last === "string" && (last === "ref" || before === undefined || after === undefined)) {
      const up = at.slice(0, -1), k = JSON.stringify(up);
      let u = ups.get(k);
      if (!u) { u = { at: Object.freeze(up), keys: new Map() }; ups.set(k, u); }
      u.keys.set(last, { before, after });
    }
  });
  for (const u of ups.values()) {
    let p: V = doc;
    for (const s of u.at) {
      if (typeof s === "string") p = isObj(p) && !Array.isArray(p) && own(p, s) ? (p as Record<string, V>)[s] : undefined;
      else p = Array.isArray(p) ? p.find((x) => isObj(x) && !Array.isArray(x) && own(x, s.by) && (x as Record<string, V>)[s.by] === s.is) : undefined;
      if (p === undefined) break;
    }
    if (!isObj(p) || Array.isArray(p)) continue;
    const now = refOf(p), keys = new Set(Object.keys(p));
    for (const [k, c] of u.keys) { if (c.before === undefined) keys.delete(k); if (c.after === undefined) keys.add(k); }
    const oldRef = u.keys.has("ref") ? u.keys.get("ref")!.before : (p as Record<string, V>).ref;
    const was = keys.size === 1 && keys.has("ref") && typeof oldRef === "string" ? oldRef : null;
    if (was !== null) add(u.at, true, was, -1);
    if (now !== null) add(u.at, true, now, 1);
  }
  const out: RefChange[] = [];
  for (const e of net.values()) for (let i = Math.abs(e.n); i > 0; i--) out.push(Object.freeze({ at: e.at, exact: e.exact, target: e.target, d: e.n > 0 ? 1 : -1 }) as RefChange);
  return Object.freeze(out);
}
const listOf = (m: Map<string, number> | undefined): readonly RefCount[] =>
  Object.freeze(m ? [...m].sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0)).map(([guid, count]) => Object.freeze({ guid, count })) : []);

/** 谁指着谁、几次。指着没有的东西也算。 */
export class RefGraph {
  readonly #from = new Map<string, Map<string, number>>();
  readonly #to = new Map<string, Map<string, number>>();
  /** 每样东西现在的整份（最上面那个字典）：认「容器是不是最上面那个」用。只留现在的，换掉就丢。 */
  readonly #top = new Map<string, object>();
  /** 正在记的是哪样东西（write 一进门设好；#count / #add 记到它名下）。 */
  #k = "";
  /** JsonStore 的 onWrite 接这里：key = 这样东西的名字；容器 node 的 slot 这一格从 before 变成 after。
   *  数到一个引用就直接记进两张表，不先收一份（第七刀的补第二步第 2 处：每叫一次不造对象）。先记加的、再记减的：
   *  一对没变的引用中途不会掉到 0、被删了又重建。 */
  write(key: string, node: unknown, slot: string | number, before: unknown, after: unknown): void {
    this.#k = key;
    if (node === null) {
      // 先记「最上面那个是谁」再数：数的路上抛了，这一份也不过期（第八刀第 5 节：重数只重数次数，不重认它）
      if (isObj(after)) this.#top.set(key, after); else this.#top.delete(key);
      this.#countDoc(after, +1); this.#countDoc(before, -1);
      return;
    }
    const plain = Array.isArray(node) || (slot !== "ref" && !own(node as object, "ref"));
    // 前后都不是对象、又不碰 ref：数不出任何引用，进门就走（碰 ref 的字典例外：{ref: "a"} 把 ref 换成 "b"、删掉别的键变成引用，前后都不是对象也会变）
    if (plain && !isObj(before) && !isObj(after)) return;
    if (Array.isArray(node)) { this.#count(after, +1); this.#count(before, -1); }
    else if (node === this.#top.get(key)) { if (!RESERVED.has(String(slot))) { this.#count(after, +1); this.#count(before, -1); } }
    else if (plain) { this.#count(after, +1); this.#count(before, -1); }
    else this.#dict(node as Record<string, V>, String(slot), before);
  }
  #add(t: string, n: number): void { this.#bump(this.#from, this.#k, t, n); this.#bump(this.#to, t, this.#k, n); }
  #count(v: V, sign: number): void {
    if (!isObj(v)) return;
    if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) this.#count(v[i], sign); return; }
    const r = refOf(v);
    if (r !== null) { this.#add(r, sign); return; }
    for (const k in v) if (own(v, k)) this.#count((v as Record<string, V>)[k], sign);
  }
  /** 一整份：头三个保留的键不算。 */
  #countDoc(v: V, sign: number): void {
    if (!isObj(v)) return;
    for (const k in v) if (own(v, k) && !RESERVED.has(k)) this.#count((v as Record<string, V>)[k], sign);
  }
  /** 一个字典的 k 这一格刚从 before 变成现在的样子，而且碰到了 ref：写之前、写之后有一头是引用 = 整个字典重数。 */
  #dict(D: Record<string, V>, k: string, before: V): void {
    const n = keyCount(D), had = own(D, k);
    // 写之前的键：现在的键，去掉 k（原来没有）或者加上 k（原来有、现在没了）
    const n0 = n - (had ? 1 : 0) + (before !== undefined ? 1 : 0);
    const startRef = n0 === 1 && (k === "ref" ? typeof before === "string" : own(D, "ref") && typeof D.ref === "string");
    const nowRef = refOf(D) !== null;
    if (!startRef && !nowRef) { this.#count(had ? D[k] : undefined, +1); this.#count(before, -1); return; }
    this.#count(D, +1);
    if (startRef) this.#add((k === "ref" ? before : D.ref) as string, -1);
    else { for (const x in D) if (own(D, x) && x !== k) this.#count(D[x], -1); this.#count(before, -1); }
  }
  #bump(m: Map<string, Map<string, number>>, a: string, b: string, n: number): void {
    let inner = m.get(a);
    if (!inner) m.set(a, (inner = new Map()));
    bump(inner, b, n);
    if (!inner.size) m.delete(a);
  }
  /** 次数全部清空（从头重数之前；第八刀第 5 节）。「最上面那个是谁」不清：它只由每一下写记（交来的是真的对象），
   *  重数时手上拿的可能是只读的壳（devChecks），不能拿来认。 */
  clear(): void { this.#from.clear(); this.#to.clear(); this.#k = ""; }
  /** 重数：key 这样东西的整份按现在的样子加进去（只读，不记「最上面那个是谁」）。 */
  recount(key: string, doc: unknown): void { this.#k = key; this.#countDoc(doc, +1); }
  from(guid: string): readonly RefCount[] { return listOf(this.#from.get(guid)); }
  to(guid: string): readonly RefCount[] { return listOf(this.#to.get(guid)); }
  /** 指着这几样里任何一样的东西（不扫全部）。 */
  referrers(targets: Iterable<string>): Set<string> {
    const out = new Set<string>();
    for (const t of targets) { const m = this.#to.get(t); if (m) for (const k of m.keys()) out.add(k); }
    return out;
  }
}

/** 照表改指：交回新的一份（不冻：交回去的反正会被抄进去）；什么都没改 = 交回原来那个对象。 */
export function rewriteRefs(v: V, map: ReadonlyMap<string, string>): V {
  if (v === null || typeof v !== "object") return v;
  if (isRef(v)) { const n = map.get(v.ref); return n !== undefined && n !== v.ref ? { ref: n } : v; }
  if (Array.isArray(v)) {
    let out: V[] | null = null;
    for (let i = 0; i < v.length; i++) { const e = rewriteRefs(v[i], map); if (e !== v[i]) { out ??= v.slice(); out[i] = e; } }
    return out ?? v;
  }
  return rewriteKeys(v as Record<string, V>, map, false);
}
/** 一整份：头三个保留的键不动。 */
export function rewriteDoc(doc: Record<string, V>, map: ReadonlyMap<string, string>): Record<string, V> { return rewriteKeys(doc, map, true) as Record<string, V>; }
function rewriteKeys(o: Record<string, V>, map: ReadonlyMap<string, string>, top: boolean): V {
  let out: Record<string, V> | null = null;
  for (const k of Object.keys(o)) {
    if (top && RESERVED.has(k)) continue;
    const e = rewriteRefs(o[k], map);
    if (e !== o[k]) { out ??= { ...o }; Object.defineProperty(out, k, { value: e, enumerable: true, writable: true, configurable: true }); }
  }
  return out ?? o;
}
