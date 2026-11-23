// lib/asset-workpiece/refs.ts —— JSON 里的引用：认、数、改指（大刀第四刀第 5 节「依赖图」「repoint」）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第四刀）；第七刀第 3 节接当场的订阅（edited 2026-11-22 by Claude Opus 5.5）。不 import 任何东西。
// 引用 = 恰好只有一个键 ref、值是字符串的对象（{ "ref": "<GUID>" }），任何深度；头三个保留的键不算。
// 依赖图靠 JsonStore 的 onWrite 维护：每一处写，旧值里的引用减、新值里的引用加，所以一次写只随写进、换下来的那几块涨。
//   容器是那本大字典（null）= 整份数，头三个保留的键不算；容器是这样东西最上面那个字典 = 保留的键不算，别的照数；
//   容器是别的字典：写之前、写之后有一头是引用 = 整个字典按写之前减、按写之后加；都不是 = 只数这一格。
//   听的人被叫的时候容器已经是做完的样子：同一个字典在这一次里被写了几格，就把那几格一起倒回去看「写之前」
//   （先用「有没有 ref 这个键、写的是不是 ref」挡掉绝大多数）。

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
/** JsonStore 交给 onWrite 的那四条数组（这里不 import 它，只照形状认）。 */
export interface RefWrites {
  readonly nodes: readonly unknown[];
  readonly keys: readonly (string | number)[];
  readonly befores: readonly unknown[];
  readonly afters: readonly unknown[];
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
  /** JsonStore 的 onWrite 接这里：key = 这样东西的名字，w = 这一次里每一处写（照先后）。 */
  write(key: string, w: RefWrites): void {
    const d = new Map<string, number>(), n = w.nodes.length;
    // 第一趟：哪些字典要整个看（这一次里写过 ref，或者现在有 ref 这个键）
    let special: Set<object> | null = null;
    for (let i = 0; i < n; i++) {
      const node = w.nodes[i];
      if (node !== null && typeof node === "object" && !Array.isArray(node) && (w.keys[i] === "ref" || own(node, "ref"))) (special ??= new Set()).add(node);
    }
    let top: object | undefined = this.#top.get(key);
    const groups = new Map<Record<string, V>, Map<string, V>>();   // 字典 → 这一次里每个写过的键第一次写之前的值
    for (let i = 0; i < n; i++) {
      const node = w.nodes[i], b = w.befores[i], a = w.afters[i];
      if (node === null) { countDoc(b, d, -1); countDoc(a, d, +1); top = a !== null && typeof a === "object" ? a : undefined; continue; }
      if (Array.isArray(node)) { count(b, d, -1); count(a, d, +1); continue; }
      const k = String(w.keys[i]);
      if (node === top) { if (!RESERVED.has(k)) { count(b, d, -1); count(a, d, +1); } continue; }
      if (special && special.has(node as object)) {
        let g = groups.get(node as Record<string, V>);
        if (!g) groups.set(node as Record<string, V>, (g = new Map()));
        if (!g.has(k)) g.set(k, b);
        continue;
      }
      count(b, d, -1); count(a, d, +1);
    }
    for (const [D, first] of groups) this.#dict(D, first, d);
    if (top === undefined) this.#top.delete(key); else this.#top.set(key, top);
    for (const [t, c] of d) { this.#bump(this.#from, key, t, c); this.#bump(this.#to, t, key, c); }
  }
  /** 一个字典这一次里被写了几格：first = 每格第一次写之前的值（undefined = 原来没有）。 */
  #dict(D: Record<string, V>, first: ReadonlyMap<string, V>, d: Map<string, number>): void {
    const startKeys: string[] = [];
    for (const k of Object.keys(D)) if (!first.has(k) || first.get(k) !== undefined) startKeys.push(k);
    for (const [k, b] of first) if (b !== undefined && !own(D, k)) startKeys.push(k);
    const startOf = (k: string) => (first.has(k) ? first.get(k) : D[k]);
    const startRef = startKeys.length === 1 && startKeys[0] === "ref" && typeof startOf("ref") === "string";
    if (startRef || isRef(D)) {
      if (startRef) bump(d, startOf("ref") as string, -1); else for (const k of startKeys) count(startOf(k), d, -1);
      count(D, d, +1);
      return;
    }
    for (const [k, b] of first) { count(b, d, -1); count(own(D, k) ? D[k] : undefined, d, +1); }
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
