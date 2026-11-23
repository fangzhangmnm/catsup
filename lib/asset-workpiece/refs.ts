// lib/asset-workpiece/refs.ts —— JSON 里的引用：认、数、改指（大刀第四刀第 5 节「依赖图」「repoint」）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第四刀）；第七刀第 3 节接当场的订阅（edited 2026-11-22 by Claude Opus 5.5）。不 import 任何东西。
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
function count(v: V, d: Map<string, number>, sign: number): void {
  if (v === null || typeof v !== "object") return;
  if (isRef(v)) { bump(d, v.ref, sign); return; }
  if (Array.isArray(v)) { for (const e of v) count(e, d, sign); return; }
  for (const k of Object.keys(v)) count((v as Record<string, V>)[k], d, sign);
}
const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
/** 一整份：头三个保留的键不算。 */
function countDoc(v: V, d: Map<string, number>, sign: number): void {
  if (v === null || typeof v !== "object") return;
  for (const k of Object.keys(v)) if (!RESERVED.has(k)) count((v as Record<string, V>)[k], d, sign);
}
export interface RefCount { readonly guid: string; readonly count: number }
const listOf = (m: Map<string, number> | undefined): readonly RefCount[] =>
  Object.freeze(m ? [...m].sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0)).map(([guid, count]) => Object.freeze({ guid, count })) : []);

/** 谁指着谁、几次。指着没有的东西也算。 */
export class RefGraph {
  readonly #from = new Map<string, Map<string, number>>();
  readonly #to = new Map<string, Map<string, number>>();
  /** 每样东西现在的整份（最上面那个字典）：认「容器是不是最上面那个」用。只留现在的，换掉就丢。 */
  readonly #top = new Map<string, object>();
  /** JsonStore 的 onWrite 接这里：key = 这样东西的名字；容器 node 的 slot 这一格从 before 变成 after。 */
  write(key: string, node: unknown, slot: string | number, before: unknown, after: unknown): void {
    const d = new Map<string, number>();
    if (node === null) {
      countDoc(before, d, -1); countDoc(after, d, +1);
      if (after !== null && typeof after === "object") this.#top.set(key, after); else this.#top.delete(key);
    } else if (Array.isArray(node)) { count(before, d, -1); count(after, d, +1); }
    else if (node === this.#top.get(key)) { if (!RESERVED.has(String(slot))) { count(before, d, -1); count(after, d, +1); } }
    else if (slot !== "ref" && !own(node as object, "ref")) { count(before, d, -1); count(after, d, +1); }
    else this.#dict(node as Record<string, V>, String(slot), before, d);
    for (const [t, c] of d) { this.#bump(this.#from, key, t, c); this.#bump(this.#to, t, key, c); }
  }
  /** 一个字典的 k 这一格刚从 before 变成现在的样子，而且碰到了 ref：写之前、写之后有一头是引用 = 整个字典重数。 */
  #dict(D: Record<string, V>, k: string, before: V, d: Map<string, number>): void {
    const keys = Object.keys(D), had = own(D, k);
    // 写之前的键：现在的键，去掉 k（原来没有）或者加上 k（原来有、现在没了）
    const n0 = keys.length - (had ? 1 : 0) + (before !== undefined ? 1 : 0);
    const startRef = n0 === 1 && (k === "ref" ? typeof before === "string" : own(D, "ref") && typeof D.ref === "string");
    const nowRef = isRef(D);
    if (!startRef && !nowRef) { count(before, d, -1); count(had ? D[k] : undefined, d, +1); return; }
    if (startRef) bump(d, (k === "ref" ? before : D.ref) as string, -1);
    else { for (const x of keys) if (x !== k) count(D[x], d, -1); count(before, d, -1); }
    count(D, d, +1);
  }
  #bump(m: Map<string, Map<string, number>>, a: string, b: string, n: number): void {
    let inner = m.get(a);
    if (!inner) m.set(a, (inner = new Map()));
    bump(inner, b, n);
    if (!inner.size) m.delete(a);
  }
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
