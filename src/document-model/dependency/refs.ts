// src/document-model/dependency/refs.ts —— 什么是引用，只在这里说（大刀第十五刀第 2 节；施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十五刀第 1 段）：从 src/document-model/asset-workpiece/refs.ts 搬来（认、数、改指）。
// 第十六刀起没有「引用的差」：算出来的表各自记账、问到才把写过的那几样东西照现在的样子重数（edited 2026-11-23）。
// 引用 = 恰好只有一个键 ref、值是字符串的字典（{ "ref": "<GUID>" }），任何深度；头三个保留的键（工件的 RESERVED_KEYS）不算。
// 归属的引用（绘制工单第 9 刀，2026-12-10，Claude Fable 5.2；user 12-10：「好，可以」「叫own吧」）= 恰好只有一个键 own、值是字符串的字典（{ "own": "<GUID>" }）。
//   和引用一样指着一样东西（保活，进依赖图、孤儿、家当，改指时照改、写法不变）；多的两件事不在这个文件：
//   规矩「一样东西至多被一个归属的引用指着」= ./own-rule.ts；抄一组时归属的引用指着的东西要跟着抄 = ./commands.ts 的 document.asset.shallow_copy。
//   下面的函数名里的 ref 指两种写法；只要普通的那一种 = isRef，只要归属的那一种 = isOwn。
//   （2026-12-04 夜：property 的值是字典，所以整个是一个引用的 property 写成 { "value": { "ref": "<GUID>" } }——引用的定义没变，它在 value 这个字段里。）
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十七刀第 2 段）：「可能改了引用」的判断拿掉——账上有这样东西就重数那一行。
// 代价（指导意见）：eachRefIn 随那份 JSON；remapUsers 随 within 里每样东西最上面那一层。
import { RESERVED_KEYS, type AssetDoc, type AssetWriter, type Guid } from "../asset-workpiece/index.ts";
import type { Json, WritePass } from "../undo/index.ts";

type V = unknown;
const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const isObj = (v: V): v is object => v !== null && typeof v === "object";

/** 引用的两种写法的键。全仓只有这一处说。 */
const REF = "ref", OWN = "own";
/** 一个引用 = 恰好一个键 ref、值是字符串的字典。全仓只有这一处说。 */
export function isRef(v: unknown): v is { readonly ref: Guid } {
  return isObj(v) && !Array.isArray(v) && keyOf(v) === REF;
}
/** 一个归属的引用 = 恰好一个键 own、值是字符串的字典。全仓只有这一处说。 */
export function isOwn(v: unknown): v is { readonly own: Guid } {
  return isObj(v) && !Array.isArray(v) && keyOf(v) === OWN;
}
/** 不是数组的字典是不是引用（两种写法）：是 = 交回它用的那个键，不是 = null。不取全部的键（不造数组）。 */
function keyOf(v: object): typeof REF | typeof OWN | null {
  let n = 0, key = "", r: V;
  for (const k in v) { if (!own(v, k)) continue; if (++n > 1 || (k !== REF && k !== OWN)) return null; key = k; r = (v as Record<string, V>)[k]; }
  return n === 1 && typeof r === "string" ? (key as typeof REF | typeof OWN) : null;
}

/** 一份 JSON 里的每一个引用（两种写法都交；任何深度；头三个保留的键不算）。owned = 这一个是归属的引用。 */
export function eachRefIn(doc: AssetDoc | undefined, f: (target: Guid, owned: boolean) => void): void {
  if (typeof f !== "function") throw new Error("eachRefIn: f is a function");
  const walk = (v: V): void => {
    if (!isObj(v)) return;
    if (Array.isArray(v)) { for (const x of v) walk(x); return; }
    const key = keyOf(v);
    if (key !== null) { f((v as Record<string, string>)[key], key === OWN); return; }
    for (const k in v) if (own(v, k)) walk((v as Record<string, V>)[k]);
  };
  if (!isObj(doc)) return;
  if (Array.isArray(doc)) { walk(doc); return; }
  for (const k in doc) if (own(doc, k) && !RESERVED_KEYS.has(k)) walk((doc as Record<string, V>)[k]);
}

/** 把一个值里指着 map 里旧的那些引用换成新的（两种写法都换，写法不变）；没有要换的 = 交回原来那个值本身（换了的交回新的一份，不冻）。 */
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
  const key = keyOf(v);
  if (key !== null) { const r = (v as Record<string, string>)[key], n = map.get(r); return n !== undefined && n !== r ? { [key]: n } : v; }
  let out: Record<string, V> | null = null;
  for (const k of Object.keys(v)) {
    const x = (v as Record<string, V>)[k], e = rw(x, map);
    if (e !== x) { out ??= { ...(v as Record<string, V>) }; Object.defineProperty(out, k, { value: e, enumerable: true, writable: true, configurable: true }); }
  }
  return out ?? v;
}

/** 整批改指：within 里每样东西，最上面哪个键里有要换的，就把那个键的值整个换成改好的；没有要换的不写。
 *  用的是工件普通的「放」。within 里每样都必须在（不在 = 抛，什么都没写）；交回改了几样东西。 */
export function remapUsers(w: AssetWriter, pass: WritePass, map: ReadonlyMap<Guid, Guid>, within: Iterable<Guid>): number {
  if (!(map instanceof Map)) throw new Error("remapUsers: map is a Map from GUID to GUID");
  for (const [a, b] of map) if (typeof a !== "string" || typeof b !== "string") throw new Error("remapUsers: map keys and values are strings");
  if (within === null || within === undefined || typeof within === "string" || typeof (within as Iterable<Guid>)[Symbol.iterator] !== "function") throw new Error("remapUsers: within is a list of GUIDs");
  const targets = [...new Set(within)];
  for (const g of targets) if (typeof g !== "string" || !w.has(g)) throw new Error(`remapUsers within: no asset ${String(g)}`);
  targets.sort();
  let changed = 0;
  for (const g of targets) {
    const d = (w.find(g, []) as AssetDoc | undefined) as Record<string, V> | undefined;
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
