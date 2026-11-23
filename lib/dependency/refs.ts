// lib/dependency/refs.ts —— 什么是引用，只在这里说（大刀第十五刀第 2 节；施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十五刀第 1 段）：从 lib/asset-workpiece/refs.ts 搬来（认、数、改指、引用的差），
//   工件那边只剩数据的差（jsonDiff）和保留的键；引用的差在这里照数据的差翻。
// 引用 = 恰好只有一个键 ref、值是字符串的字典（{ "ref": "<GUID>" }），任何深度；头三个保留的键（工件的 RESERVED_KEYS）不算。
// refChanges：同一份清单只翻一次（记在清单上）；第一次叫要在拿到清单的那一下（数据的差只在那一下能要）。
//   引用被原地改（写在 ref 那一格、往带 ref 键的字典里加键删键）不细算，交 "recount"（4½）：用的人把那一行照现在的样子重数。
// 代价（指导意见）：refChanges 随数据的差报来的处数和整个放进来、拿掉、换掉的值的大小；eachRefIn 随那份 JSON；repoint 随 within 里每样东西最上面那一层。
import { RESERVED_KEYS, type AssetChange, type AssetChanges, type AssetDoc, type AssetReader, type AssetWriter, type Guid } from "../asset-workpiece/index.ts";
import type { Json, JsonPath, JsonStep, JsonTouched, WritePass } from "../undo/index.ts";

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

/** 一处引用的增减：这样东西的 JSON 里，at 这条路上指着 target 的引用多了一个（d = 1）或者少了一个（d = -1）。
 *  at = 从这份 JSON 的根起、走得到的那一段路（字典的键一路往里；清单的项要这一段里是按身份写到它的才走得进）。
 *  exact = at 正好就是这个引用所在的那一格。false = 引用在 at 里面更深的地方，中间隔着走不过去的
 *  （没有身份的数组；被整个放进来、拿掉、换掉的清单）。 */
export interface RefChange { readonly at: JsonPath; readonly exact: boolean; readonly target: Guid; readonly d: 1 | -1 }
/** 一样东西在一段里的引用变化：一串加减；或者 "recount" = 说不细（引用被原地改），把这样东西那一行照现在的样子重数。 */
export type RefRow = readonly RefChange[] | "recount";

const NONE: ReadonlyMap<Guid, RefRow> = Object.freeze(new Map());
const memo = new WeakMap<AssetChanges, ReadonlyMap<Guid, RefRow>>();

/** 一份清单里每样东西的引用加了哪些、减了哪些（大刀第十五刀第 1 节、4½）。没有增减的东西不在里面。
 *  数值的写（touched 上 plain 的条目）不进差：它的路最后一步是 ref = 这样东西交 "recount"。
 *  结构的差里数引用（before 里的减、after 里的加）；一处的路最后一步是 ref，或者往一个现在带 ref 键的字典里加键、删键 = "recount"。
 *  可以多报 "recount"，不许漏。同一份清单只翻一次（记在这份清单上，再叫交同一份）；第一次叫要在拿到清单的那一下。
 *  reader = 同一份工件的读的面（只在「往字典里加键、删键」时读那个字典的上一层）。 */
export function refChanges(c: AssetChanges, reader: AssetReader): ReadonlyMap<Guid, RefRow> {
  if (!c || !(c.assets instanceof Map)) throw new Error("refChanges: c is the changes the asset workpiece handed out");
  const hit = memo.get(c);
  if (hit) return hit;
  if (!reader || typeof reader.doc !== "function") throw new Error("refChanges: reader is the asset workpiece's reader");
  let out: Map<Guid, RefRow> | null = null;
  for (const [g, a] of c.assets) {
    const rs = rowOf(a, () => reader.doc(g));
    if (rs === "recount" || rs.length) (out ??= new Map()).set(g, rs);
  }
  const res = out ? Object.freeze(out) as ReadonlyMap<Guid, RefRow> : NONE;
  memo.set(c, res);
  return res;
}

/** 一样东西写过的这几处可能改了它的引用吗（大刀第十六刀第 4 节；第十五刀 refChanges 判 "recount" 的那一条搬来）：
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
/** 现在的 JSON 里 at 的前 n 步走到的那个值（走不到 = undefined）。 */
function reach(doc: V, at: JsonPath, n: number): V {
  let p: V = doc;
  for (let i = 0; i < n && p !== undefined; i++) {
    const s = at[i];
    if (typeof s === "string") p = isObj(p) && !Array.isArray(p) && own(p, s) ? (p as Record<string, V>)[s] : undefined;
    else p = Array.isArray(p) ? p.find((x) => isObj(x) && !Array.isArray(x) && own(x, s.by) && (x as Record<string, V>)[s.by] === s.is) : undefined;
  }
  return p;
}

type Net = Map<string, { at: JsonPath; exact: boolean; target: string; n: number }>;
/** 一样东西：数据的差 → 引用的差（同一处同一个指向一加一减抵掉），或者 "recount"。 */
function rowOf(a: AssetChange, doc: () => V): RefRow {
  for (const t of a.json) if (t.plain && endsInRef(t)) return "recount";
  let net: Net | null = null, recount = false;
  const add = (at: JsonPath, exact: boolean, target: string, d: number) => {
    const k = `${exact ? 1 : 0}${target}\u0000${JSON.stringify(at)}`, e = (net ??= new Map()).get(k);
    if (e) e.n += d; else net.set(k, { at, exact, target, n: d });
  };
  const inVal = (path: JsonStep[], v: V, d: number, exact: boolean, top: boolean): void => {
    if (!isObj(v)) return;
    if (Array.isArray(v)) { for (const x of v) inVal(path, x, d, false, false); return; }
    const r = refOf(v);
    if (r !== null) { add(Object.freeze(path.slice()), exact, r, d); return; }
    for (const k in v) {
      if (!own(v, k) || (top && RESERVED_KEYS.has(k))) continue;
      if (exact) { path.push(k); inVal(path, (v as Record<string, V>)[k], d, true, false); path.pop(); }
      else inVal(path, (v as Record<string, V>)[k], d, false, false);
    }
  };
  a.jsonDiff((at, before, after) => {
    if (recount) return;
    const last = at[at.length - 1];
    if (last === "ref") { recount = true; return; }
    if (at.length >= 2 && typeof last === "string" && (before === undefined || after === undefined)) {
      const up = reach(doc(), at, at.length - 1);
      if (isObj(up) && !Array.isArray(up) && own(up, "ref")) { recount = true; return; }
    }
    // at 只在这一下有效：要留就抄（inVal 只在真记下一条引用时抄）
    if (isObj(before)) inVal(at.slice(), before, -1, true, at.length === 0);
    if (isObj(after)) inVal(at.slice(), after, 1, true, at.length === 0);
  });
  if (recount) return "recount";
  if (!net) return NO_CHANGES;
  const out: RefChange[] = [];
  for (const e of (net as Net).values()) for (let i = Math.abs(e.n); i > 0; i--) out.push(Object.freeze({ at: e.at, exact: e.exact, target: e.target, d: e.n > 0 ? 1 : -1 }) as RefChange);
  return out.length ? Object.freeze(out) : NO_CHANGES;
}
const NO_CHANGES: readonly RefChange[] = Object.freeze([]);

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
