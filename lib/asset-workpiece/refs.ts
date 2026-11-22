// lib/asset-workpiece/refs.ts —— JSON 里的引用：认、数、改指（大刀第四刀第 5 节「依赖图」「repoint」）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第四刀）。不 import 任何东西。
// 引用 = 恰好只有一个键 ref、值是字符串的对象（{ "ref": "<GUID>" }），任何深度；头三个保留的键不算。
// 依赖图靠 JsonStore 的 onPut 维护：每一下换值只对比之前和之后，同一个对象的那一块直接跳过
//   （setIn 换的只是一条路上的几层，别处还是原来那个对象），所以一次写只随这份 JSON 里变了的那一小块涨。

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
const plain = (v: V): v is Record<string, V> => v !== null && typeof v === "object" && !Array.isArray(v) && !isRef(v);
/** a → b 引用数的变化记进 d。同一个对象 = 跳过。 */
function diff(a: V, b: V, d: Map<string, number>): void {
  if (a === b) return;
  if (Array.isArray(a) && Array.isArray(b)) {
    const n = Math.max(a.length, b.length);
    for (let i = 0; i < n; i++) diff(i < a.length ? a[i] : undefined, i < b.length ? b[i] : undefined, d);
    return;
  }
  if (plain(a) && plain(b)) {
    for (const k of Object.keys(a)) diff(a[k], own(b, k) ? b[k] : undefined, d);
    for (const k of Object.keys(b)) if (!own(a, k)) diff(undefined, b[k], d);
    return;
  }
  count(a, d, -1); count(b, d, +1);
}
/** 一整份 JSON 换了：头三个保留的键不算。 */
function diffDoc(a: V, b: V, d: Map<string, number>): void {
  const ao = a !== null && typeof a === "object" ? (a as Record<string, V>) : null, bo = b !== null && typeof b === "object" ? (b as Record<string, V>) : null;
  if (ao) for (const k of Object.keys(ao)) if (!RESERVED.has(k)) diff(ao[k], bo && own(bo, k) ? bo[k] : undefined, d);
  if (bo) for (const k of Object.keys(bo)) if (!RESERVED.has(k) && !(ao && own(ao, k))) diff(undefined, bo[k], d);
}

export interface RefCount { readonly guid: string; readonly count: number }
const listOf = (m: Map<string, number> | undefined): readonly RefCount[] =>
  Object.freeze(m ? [...m].sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0)).map(([guid, count]) => Object.freeze({ guid, count })) : []);

/** 谁指着谁、几次。指着没有的东西也算。 */
export class RefGraph {
  readonly #from = new Map<string, Map<string, number>>();
  readonly #to = new Map<string, Map<string, number>>();
  /** JsonStore 的 onPut 接这里。 */
  put(key: string, before: V, after: V): void {
    const d = new Map<string, number>();
    diffDoc(before, after, d);
    for (const [t, n] of d) { this.#bump(this.#from, key, t, n); this.#bump(this.#to, t, key, n); }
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

/** 照表改指：交回新的一份；什么都没改 = 交回原来那个对象。没变的那几块还是原来的对象。 */
export function rewriteRefs(v: V, map: ReadonlyMap<string, string>): V {
  if (v === null || typeof v !== "object") return v;
  if (isRef(v)) { const n = map.get(v.ref); return n !== undefined && n !== v.ref ? Object.freeze({ ref: n }) : v; }
  if (Array.isArray(v)) {
    let out: V[] | null = null;
    for (let i = 0; i < v.length; i++) { const e = rewriteRefs(v[i], map); if (e !== v[i]) { out ??= v.slice(); out[i] = e; } }
    return out ? Object.freeze(out) : v;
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
  return out ? Object.freeze(out) : o;
}
