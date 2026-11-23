// lib/dependency/refs.ts —— 什么是引用，只在这里说（大刀第十五刀第 2 节；施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十五刀第 1 段）：从 lib/asset-workpiece/refs.ts 搬来（认、数、改指）。
// edited 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十六刀第 4 段）：引用的差拿掉——算出来的表各自记账、问到才把写过的那几样东西照现在的样子重数。
// 引用 = 恰好只有一个键 ref、值是字符串的字典（{ "ref": "<GUID>" }），任何深度；头三个保留的键（工件的 RESERVED_KEYS）不算。
// mayChangeRefs：只看写过的路（touched），说「这几处可能改了引用」；可以多说，不许漏。
// 代价（指导意见）：mayChangeRefs 随写过的处数；eachRefIn 随那份 JSON；repoint 随 within 里每样东西最上面那一层。
import { RESERVED_KEYS, type AssetDoc, type AssetWriter, type Guid } from "../asset-workpiece/index.ts";
import type { Json, JsonTouched, WritePass } from "../undo/index.ts";

type V = unknown;
const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const isObj = (v: V): v is object => v !== null && typeof v === "object";

/** 一个引用 = 恰好一个键 ref、值是字符串的字典。全仓只有这一处说。 */
export function isRef(v: unknown): v is { readonly ref: Guid } {
  return isObj(v) && !Array.isArray(v) && refOf(v) !== null;
}
/** 不是数组的字典是不是引用：是 = 交回指着谁，不是 = null。不取全部的键（不造数组）。 */
function refOf(v: object): string | null {
  let n = 0, r: V;
  for (const k in v) { if (!own(v, k)) continue; if (++n > 1 || k !== "ref") return null; r = (v as { ref: V }).ref; }
  return n === 1 && typeof r === "string" ? r : null;
}

/** 一份 JSON 里的每一个引用（任何深度；头三个保留的键不算）。 */
export function eachRefIn(doc: AssetDoc | undefined, f: (target: Guid) => void): void {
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
  for (const k in doc) if (own(doc, k) && !RESERVED_KEYS.has(k)) walk((doc as Record<string, V>)[k]);
}

/** 一样东西写过的这几处可能改了它的引用吗（大刀第十六刀第 4 节；第十五刀判「原地改了引用、重数那一行」的那一条搬来）：
 *  有一处不是数值的写（plain = 新旧两头都是普通的值）= 可能；数值的写而路的最后一步是 ref = 可能；别的数值的写 = 不可能。可以多说可能，不许漏。 */
export function mayChangeRefs(ts: readonly JsonTouched[]): boolean {
  for (const t of ts) if (!t.plain || endsInRef(t)) return true;
  return false;
}
/** 一条 touched 的路最后一步是不是 ref（只看路）。 */
function endsInRef(t: JsonTouched): boolean {
  const ch = t.children;
  if (!ch) return t.at.length > 0 && t.at[t.at.length - 1] === "ref";
  if (ch.sub.length) return ch.sub[ch.sub.length - 1] === "ref";
  return ch.by === null && ch.ids.includes("ref");
}

/** 把一个值里指着 map 里旧的那些引用换成新的；没有要换的 = 交回原来那个值本身（换了的交回新的一份，不冻）。 */
export function rewriteRefs(v: Json, map: ReadonlyMap<Guid, Guid>): Json {
  return rw(v, map) as Json;
}
function rw(v: V, map: ReadonlyMap<string, string>): V {
  if (!isObj(v)) return v;
  if (Array.isArray(v)) {
    let out: V[] | null = null;
    for (let i = 0; i < v.length; i++) { const e = rw(v[i], map); if (e !== v[i]) { out ??= v.slice(); out[i] = e; } }
    return out ?? v;
  }
  const r = refOf(v);
  if (r !== null) { const n = map.get(r); return n !== undefined && n !== r ? { ref: n } : v; }
  let out: Record<string, V> | null = null;
  for (const k of Object.keys(v)) {
    const x = (v as Record<string, V>)[k], e = rw(x, map);
    if (e !== x) { out ??= { ...(v as Record<string, V>) }; Object.defineProperty(out, k, { value: e, enumerable: true, writable: true, configurable: true }); }
  }
  return out ?? v;
}

/** 整批改指：within 里每样东西，最上面哪个键里有要换的，就把那个键的值整个换成改好的；没有要换的不写。
 *  用的是工件普通的「放」。within 里每样都必须在（不在 = 抛，什么都没写）；交回改了几样东西。 */
export function repoint(w: AssetWriter, pass: WritePass, map: ReadonlyMap<Guid, Guid>, within: Iterable<Guid>): number {
  if (!(map instanceof Map)) throw new Error("repoint: map is a Map from GUID to GUID");
  for (const [a, b] of map) if (typeof a !== "string" || typeof b !== "string") throw new Error("repoint: map keys and values are strings");
  if (within === null || within === undefined || typeof within === "string" || typeof (within as Iterable<Guid>)[Symbol.iterator] !== "function") throw new Error("repoint: within is a list of GUIDs");
  const targets = [...new Set(within)];
  for (const g of targets) if (typeof g !== "string" || !w.has(g)) throw new Error(`repoint within: no asset ${String(g)}`);
  targets.sort();
  let changed = 0;
  for (const g of targets) {
    const d = w.doc(g) as Record<string, V> | undefined;
    if (!d) continue;
    const ks: string[] = [], vs: Json[] = [];
    for (const k of Object.keys(d)) {
      if (RESERVED_KEYS.has(k)) continue;
      const e = rw(d[k], map);
      if (e !== d[k]) { ks.push(k); vs.push(e as Json); }
    }
    if (!ks.length) continue;
    w.put(pass, g, [], ks, vs);
    changed++;
  }
  return changed;
}
