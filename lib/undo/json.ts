// lib/undo/json.ts —— JSON 组件：按名字一份 JSON 值，原地改（大刀第一刀第 3 节「JSON」；第六刀「放、插、删和带身份的地址」；大刀第七刀第 2 节「原地改」）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，大刀第一刀）；第六刀长出放 / 插 / 删、find、touched；第七刀改成原地改、当场的订阅（edited 2026-11-22 by Claude Opus 5.5）。
// 这个组件是一本大字典（名字 → 一份 JSON 值）。它不知道名字是什么、值里的字段是什么意思。
//
// 读的规矩：
//   读出来的是活的：之后有人写了，手里的跟着变。
//   被拿掉的那一块（换下来的、删掉的）不许再用。
//   要留一份不变的，当场 copyJson。
//
// 存法：活的值是普通的字典和数组，不冻住；写直接改到位。交进来的值（放的值、插的项、load 的值）一律抄一份再放进去，抄的时候
//   查是不是 JSON——所以一份值是一棵树，里面没有两处是同一个对象；一个对象从造出来起就住在同一个容器的同一格里（拿掉、放回都是那一格）。
// 账：三本，和稠密数组一样——这一步里每两个记号之间各一本（段）、上一次发布以来一本。每本照先后记：
//   每一格（大字典里的一个名字；一个字典里的一个键；带身份的清单里身份是某个值的那一项）这本账里第一次被换之前的旧值，同一本里再换不再记；
//   清单的每一次插、删（哪张清单、哪几项、当时排在哪），每一下都记；字典第一次删键（或者重排）之前键的先后；
//   被写过的地方一路上的节点（比的时候只走它们：没在路上的那一块前后一定一样）。
//   回到记号 = 把那之后的几段倒着放回去（同一个对象放回原处），再把字典的键排回原来的先后。
//   落定 = 各段并成一条记录（只留真变了的名字的那几行）；没变的名字在这一步里的写倒回去（施工单 2½ 第 2 条：记录靠对象认容器）。
//   撤销、重做 = 照记录倒着放回去，顺手记下反过来的那一条交回。记录里只有变动：换下来、删掉的那几块，没有整份的旧值，也没有旧清单。
// 真没变：一个名字照账上的旧值摆回去的样子（只看账、不动活的值）和现在逐样一样（键的先后也算）。插进去又删掉的一项抵消；
//   删掉又插回一模一样的一项、字典删键又放回而先后没变，也是没变（逐样比，比施工单 2½ 第 1、3 条的放宽更严：不多报）。
// 放 / 插 / 删：一条指令 = 一种动作 + 一个容器 + 一串目标。每个目标都照这条指令开始之前的样子找；全部找齐、查完才动手——
//   所以有一个目标不合法 = 抛，什么都没做。带身份的清单：对着字段 by，每一项是字典、有 by、值是字符串或有限的数、互不相同。
//   身份 → 位置每张清单（每个 by）缓存一份：插、删之后整张作废；换掉一项作废别的字段的那几份；一项里的某个键被写作废那个字段的那一份。
// 代价：改 n 个目标 = n 次赋值加至多 n 行账（每本），和容器里一共多少项无关；插、删 = 清单挪一次位；字典删键再排回去随那一个字典的键数。
//   落定、问变了什么 = 只走被写过的路上的节点；路上的清单有插删时随那张清单的长度。
// onWrite（第七刀第 2 节「当场的订阅」）：一条指令（或者一次回到记号、一次对调、一次 load）里真的换了值的每一处，照先后，
//   做完才叫，每个名字叫一次。倒着放的路上，要往刚报过的「之后」里面再写时先把攒着的叫掉（不然听的人看到的「之后」已经又变了），
//   所以那种时候一次倒着放会叫不止一次。它里面写这个组件 = 抛；它抛 = 那几下已经做完，别的名字照样叫完，最后抛第一个。
// 本文件只 import core.ts、show.ts。

import type { WorkpieceComponent, Workpiece, WritePass } from "./core.ts";
import { show } from "./show.ts";

export type Json = null | boolean | number | string | readonly Json[] | { readonly [k: string]: Json };
type Val = Json | undefined;
type MDict = Record<string, Json>;
type MList = Json[];

/** 目标的名字：字典里 = 键（字符串）；带身份的清单里 = 那一项的身份的值。 */
export type JsonId = string | number;
/** 地址里的一步：字典的键；或者清单里「by 这个字段等于 is」的那一项。没有「第几项」。 */
export type JsonStep = string | { readonly by: string; readonly is: JsonId };
export type JsonPath = readonly JsonStep[];

export interface JsonTouched {
  /** 从这个名字的值的根起的一条路。 */
  readonly at: JsonPath;
  /** null = 写的就是 at 这一处（at 是空的 = 整份值）。
   *  不是 null = at 是容器，写的是它的这些孩子（去过重）里 sub 这一处；by = 清单的身份字段，字典 = null。 */
  readonly children: { readonly by: string | null; readonly ids: readonly JsonId[]; readonly sub: JsonPath } | null;
}
export interface JsonChange { readonly key: string; readonly touched: readonly JsonTouched[] }
export interface JsonChanges { readonly content: boolean; readonly changed: readonly JsonChange[] }
/** 一条指令（或者一次回到记号、一次对调）里真的换了值的每一处，照先后。
 *  第 i 处：容器 nodes[i]（null = 那本大字典）里 keys[i] 这一格，从 befores[i] 变成 afters[i]（undefined = 没有）。
 *  容器是字典 = keys[i] 是键；是带身份的清单 = keys[i] 是那一项的身份，befores / afters 是那一项。
 *  都是真的对象（活的）：听的人不许留着 befores 里的东西，也不许改。 */
export interface JsonWrites {
  readonly nodes: readonly (Json | null)[];
  readonly keys: readonly JsonId[];
  readonly befores: readonly (Json | undefined)[];
  readonly afters: readonly (Json | undefined)[];
}

/** 两份一样不一样：同一个对象，或者逐样比都一样（键的先后也算）。 */
export function sameJson(a: Val, b: Val): boolean {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!sameJson(a[i], b[i])) return false;
    return true;
  }
  if (Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (let i = 0; i < ka.length; i++) {
    if (ka[i] !== kb[i]) return false;
    if (!sameJson((a as Record<string, Json>)[ka[i]], (b as Record<string, Json>)[kb[i]])) return false;
  }
  return true;
}

const isPlain = (v: object) => { const p = Object.getPrototypeOf(v); return p === Object.prototype || p === null; };
const hasOwn = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const def = (o: Record<string, unknown>, k: string, v: unknown) => Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true });
const isDict = (v: Val): v is MDict => v !== null && typeof v === "object" && !Array.isArray(v);
const isObj = (v: Val): v is MDict | MList => v !== null && typeof v === "object";
const isId = (v: unknown): v is JsonId => typeof v === "string" || (typeof v === "number" && Number.isFinite(v));
const trailText = (base: string, trail: readonly (string | number)[]) => base + trail.map((t) => (typeof t === "number" ? `[${t}]` : `.${t}`)).join("");

// ---- 什么算 JSON：只这一处查 ----
/** copyJson 冻过的值（按对象认）：再交给 copyJson 原样交回。只给手势记的命令参数用，组件里面从来不放冻住的。 */
const FROZEN = new WeakSet<object>();
/** 组件里的每个对象 → 它住的那个容器（不变：拿掉、放回都是同一格）。名字的根没有。 */
const PARENT = new WeakMap<object, MDict | MList>();
/** 查是不是 JSON，交回一份新的。freeze = 深冻住（copyJson 用）；不然 = 普通的、可以原地改的（组件里面放的）。
 *  调的人之后改他那一份都不影响这一份。不是 JSON = 抛，说清是哪一处。 */
function take(v: unknown, base: string, trail: (string | number)[], seen: Set<object>, freeze: boolean): Json {
  if (v === null || typeof v === "boolean" || typeof v === "string") return v as Json;
  if (typeof v === "number") { if (!Number.isFinite(v)) throw new Error(`${trailText(base, trail)}: ${v} is not a finite number`); return v; }
  if (typeof v !== "object") throw new Error(`${trailText(base, trail)}: a ${typeof v} is not JSON`);
  if (freeze && FROZEN.has(v)) return v as Json;
  if (seen.has(v)) throw new Error(`${trailText(base, trail)}: a cycle is not JSON`);
  seen.add(v);
  let out: MDict | MList;
  if (Array.isArray(v)) {
    const a: MList = [];
    for (let i = 0; i < v.length; i++) {
      if (!(i in v)) { trail.push(i); throw new Error(`${trailText(base, trail)}: a hole is not JSON`); }
      trail.push(i);
      const c = take(v[i], base, trail, seen, freeze);
      trail.pop();
      a.push(c);
      if (!freeze && isObj(c)) PARENT.set(c, a);
    }
    out = a;
  } else if (!isPlain(v)) throw new Error(`${trailText(base, trail)}: a ${Object.prototype.toString.call(v)} is not a plain object`);
  else {
    const o: MDict = {};
    for (const k of Object.keys(v)) {
      trail.push(k);
      const c = take((v as Record<string, unknown>)[k], base, trail, seen, freeze);
      trail.pop();
      def(o, k, c);
      if (!freeze && isObj(c)) PARENT.set(c, o);
    }
    out = o;
  }
  seen.delete(v);
  if (freeze) { Object.freeze(out); FROZEN.add(out); }
  return out as Json;
}
/** 抄进来：查是不是 JSON，交回一份普通的新的（冻过的也抄：组件里面不放冻住的）。 */
const copyIn = (v: unknown, where: string): Json => take(v, where, [], new Set(), false);
/** 查是不是 JSON，交回深冻住的一份新的：原来那份不动、不冻（调的人之后改它不影响这一份）。不是 = 抛。
 *  手势记命令的参数用（大刀第三刀第 3 节「进门」）；要留一份不变的读出来的值也用它。它冻过的值原样交回，不再抄。 */
export function copyJson(v: unknown, where: string): Json { return take(v, where, [], new Set(), true); }

// ---- 地址 ----
/** 清单 → by → 身份到位置（不是带身份的清单 = null）。 */
const INDEX = new WeakMap<MList, Map<string, Map<JsonId, number> | null>>();
function idIndex(list: Val, by: string): Map<JsonId, number> | null {
  if (!Array.isArray(list)) return null;
  const arr = list as MList;
  let per = INDEX.get(arr);
  const hit = per?.get(by);
  if (hit !== undefined) return hit;
  let m: Map<JsonId, number> | null = new Map();
  for (let i = 0; i < arr.length; i++) {
    const it = arr[i];
    if (!isDict(it) || !hasOwn(it, by)) { m = null; break; }
    const id = it[by];
    if (!isId(id) || m.has(id)) { m = null; break; }
    m.set(id, i);
  }
  if (!per) { per = new Map(); INDEX.set(arr, per); }
  per.set(by, m);
  return m;
}

/** 调的人交进来的路：查形状，交回这个库自己的一份（冻住）。 */
function ownPath(p: unknown, what: string): JsonPath {
  if (!Array.isArray(p)) throw new Error(`${what}: a path is an array of steps, got ${show(p)}`);
  const out: JsonStep[] = [];
  for (let i = 0; i < p.length; i++) {
    const s: unknown = p[i];
    if (typeof s === "string") out.push(s);
    else if (isDict(s as Val) && typeof (s as { by: unknown }).by === "string" && isId((s as { is: unknown }).is)) out.push(Object.freeze({ by: (s as { by: string }).by, is: (s as { is: JsonId }).is }));
    else throw new Error(`${what}: step ${i} of a path is a key or { by, is }, got ${show(s)}`);
  }
  return Object.freeze(out);
}
const showStep = (s: JsonStep) => (typeof s === "string" ? show(s) : `{${s.by}=${show(s.is)}}`);
const showPath = (p: JsonPath) => `[${p.map(showStep).join(" ")}]`;

/** 走一步。走不通 = undefined。 */
function stepIn(node: Val, s: JsonStep): Val {
  if (typeof s === "string") return isDict(node) && hasOwn(node, s) ? node[s] : undefined;
  const i = idIndex(node, s.by)?.get(s.is);
  return i === undefined ? undefined : (node as MList)[i];
}

/** 一个节点是从带身份的清单里走进来的那一项：它的 by 字段不许经键改掉（改了清单就不再是带身份的清单）。 */
interface Guard { readonly by: string; readonly id: JsonId }
class Bad extends Error {}
/** 一个目标最后落在哪一格：字典的键，或者带身份的清单里的一项。 */
type Spot = { readonly d: MDict; readonly k: string } | { readonly L: MList; readonly by: string; readonly id: JsonId; readonly p: number };
/** 从 node 起照 sub 走到最后一步的容器，查 op 合不合法，交回那一格。路上的节点（含 node 和容器）放进 path。走不通 / 不合法 = 抛 Bad。 */
function resolve(node: Json, guard: Guard | null, sub: JsonPath, op: "put" | "del", v: Val, path: object[]): Spot {
  let cur: Json = node;
  for (let i = 0; i < sub.length - 1; i++) {
    if (isObj(cur)) path.push(cur);
    const s = sub[i], next = stepIn(cur, s);
    if (next === undefined) throw new Bad(`${showPath(sub.slice(0, i + 1))} does not go through`);
    guard = typeof s === "string" ? null : { by: s.by, id: s.is };
    cur = next;
  }
  if (isObj(cur)) path.push(cur);
  const s = sub[sub.length - 1];
  if (typeof s === "string") {
    if (!isDict(cur)) throw new Bad(`${showPath(sub)} ends in a ${show(cur)}, not a dictionary`);
    if (op === "del") {
      if (!hasOwn(cur, s)) throw new Bad(`${showPath(sub)}: key ${show(s)} is not there`);
      if (guard && guard.by === s) throw new Bad(`${showPath(sub)}: ${show(s)} is the identity field of a list item; take the item out instead`);
    } else if (guard && guard.by === s && v !== guard.id) throw new Bad(`${showPath(sub)}: ${show(s)} is the identity field of a list item; it stays ${show(guard.id)}`);
    return { d: cur, k: s };
  }
  const ix = idIndex(cur, s.by);
  if (!ix) throw new Bad(`${showPath(sub)}: a ${show(cur)} is not a list with identity ${show(s.by)}`);
  const at = ix.get(s.is);
  if (at === undefined) throw new Bad(`${showPath(sub)}: no item with ${s.by} = ${show(s.is)}`);
  if (op === "put" && (!isDict(v) || !hasOwn(v, s.by) || v[s.by] !== s.is)) throw new Bad(`${showPath(sub)}: the new item's ${show(s.by)} must be ${show(s.is)}`);
  return { L: cur as MList, by: s.by, id: s.is, p: at };
}

/** 清单里拿掉这几个位置（升序），一趟挪完；交回拿掉的那几项。 */
function removeAt(L: MList, pos: readonly number[]): MList {
  const out: MList = [];
  if (!pos.length) return out;
  let j = 0, w = pos[0];
  for (let i = pos[0]; i < L.length; i++) {
    if (j < pos.length && i === pos[j]) { out.push(L[i]); j++; } else L[w++] = L[i];
  }
  L.length = w;
  return out;
}
/** 清单里把这几项放到这几个位置（升序；是放完之后的位置），一趟挪完。 */
function insertAt(L: MList, pos: readonly number[], items: readonly Json[]): void {
  const k = pos.length;
  if (!k) return;
  const n = L.length;
  L.length = n + k;
  let src = n - 1, j = k - 1;
  for (let dst = n + k - 1; dst >= pos[0]; dst--) {
    if (j >= 0 && dst === pos[j]) L[dst] = items[j--] as Json; else L[dst] = L[src--];
  }
}

// ---- 写过哪几处（touched，第六刀）----
interface TEnt { readonly at: JsonPath; readonly by: string | null; readonly sub: JsonPath; readonly ids: Set<JsonId> | null }
type TAcc = Map<string, Map<string, TEnt>>;
const encStep = (s: JsonStep) => (typeof s === "string" ? `s${s.length}:${s}` : `b${s.by.length}:${s.by}${typeof s.is === "string" ? `s${s.is.length}:${s.is}` : `n${s.is}`}`);
const encPath = (p: JsonPath) => { let o = `${p.length}`; for (const s of p) o += encStep(s); return o; };
function addT(acc: TAcc, key: string, at: JsonPath, ch: { readonly by: string | null; readonly ids: Iterable<JsonId>; readonly sub: JsonPath } | null): void {
  let m = acc.get(key);
  if (!m) { m = new Map(); acc.set(key, m); }
  const k = ch ? `c${ch.by === null ? "-" : encStep(ch.by)}${encPath(at)}|${encPath(ch.sub)}` : `n${encPath(at)}`;
  const e = m.get(k);
  if (!e) { m.set(k, { at, by: ch ? ch.by : null, sub: ch ? ch.sub : EMPTY, ids: ch ? new Set(ch.ids) : null }); return; }
  if (ch && e.ids) for (const id of ch.ids) e.ids.add(id);
}
function addFrozen(acc: TAcc, key: string, list: readonly JsonTouched[]): void {
  for (const t of list) addT(acc, key, t.at, t.children);
}
function addAcc(acc: TAcc, key: string, from: Map<string, TEnt> | undefined): void {
  if (from) for (const e of from.values()) addT(acc, key, e.at, e.ids ? { by: e.by, ids: e.ids, sub: e.sub } : null);
}
const EMPTY: JsonPath = Object.freeze([]);
const NONE: readonly JsonTouched[] = Object.freeze([]);
function frozenT(m: Map<string, TEnt> | undefined): readonly JsonTouched[] {
  if (!m || !m.size) return NONE;
  const out: JsonTouched[] = [];
  for (const e of m.values()) out.push(Object.freeze({ at: e.at, children: e.ids ? Object.freeze({ by: e.by, ids: Object.freeze([...e.ids]), sub: e.sub }) : null }));
  return Object.freeze(out);
}

// ---- 账 ----
/** 一行账。t：0 = 大字典里的一个名字；1 = 一个字典里的一个键；2 = 带身份的清单里换掉的一项（pos = 当时的位置）；
 *  3 = 清单里插（ins）或者删的几项（pos = 升序；插 = 插完之后的位置，删 = 删之前的位置）。old = 写之前的值（undefined = 没有）。 */
type Entry =
  | { readonly t: 0; readonly name: string; readonly old: Val }
  | { readonly t: 1; readonly name: string; readonly node: MDict; readonly key: string; readonly old: Val }
  | { readonly t: 2; readonly name: string; readonly node: MList; readonly by: string; readonly id: JsonId; readonly pos: number; readonly old: Json }
  | { readonly t: 3; readonly name: string; readonly node: MList; readonly by: string; readonly pos: readonly number[]; readonly items: readonly Json[]; readonly ins: boolean };
interface Order { readonly name: string; readonly keys: readonly string[] }
const BIG = Object.freeze({});
const slotOf = (by: string, id: JsonId) => `${by}\u0000${typeof id === "string" ? "s" : "n"}${id}`;
class Book {
  readonly log: Entry[] = [];
  readonly orders = new Map<MDict, Order>();
  readonly dirty = new Map<string, Set<object>>();
  private readonly _seen = new Map<object, string | Set<string>>();
  /** 这一格这本账里第一次被换？是就记上、交回 true。 */
  first(node: object, slot: string): boolean {
    const s = this._seen.get(node);
    if (s === undefined) { this._seen.set(node, slot); return true; }
    if (typeof s === "string") { if (s === slot) return false; this._seen.set(node, new Set([s, slot])); return true; }
    if (s.has(slot)) return false;
    s.add(slot);
    return true;
  }
  order(name: string, d: MDict): void { if (!this.orders.has(d)) this.orders.set(d, { name, keys: Object.keys(d) }); }
  dirtyOf(name: string): Set<object> { let s = this.dirty.get(name); if (!s) { s = new Set(); this.dirty.set(name, s); } return s; }
}
interface Rec { readonly log: readonly Entry[]; readonly orders: ReadonlyMap<MDict, Order>; readonly dirty: ReadonlyMap<string, ReadonlySet<object>>; readonly touched: ReadonlyMap<string, readonly JsonTouched[]> }

/** 攒着每个名字的写，做完了一起交给 onWrite。pend：倒着放的路上，已经报成「之后」的对象（往它们里面再写之前先叫掉）。 */
class Rep {
  readonly m = new Map<string, { nodes: (Json | null)[]; keys: JsonId[]; befores: Val[]; afters: Val[] }>();
  pend: Set<object> | null = null;
  err: { e: unknown } | null = null;
  add(name: string, node: Json | null, key: JsonId, before: Val, after: Val): void {
    let w = this.m.get(name);
    if (!w) { w = { nodes: [], keys: [], befores: [], afters: [] }; this.m.set(name, w); }
    w.nodes.push(node); w.keys.push(key); w.befores.push(before); w.afters.push(after);
    if (this.pend && isObj(after)) this.pend.add(after);
  }
}

// ---- 额度（第五刀之二第 2 节的那组数）：记录拿着的旧值有多大 + 每行账一个固定的数 ----
const B_STR = 16, B_CHAR = 2, B_PRIM = 8, B_NODE = 32, B_ITEM = 8, B_ROW = 48;
function sizeOf(v: Val): number {
  if (v === undefined || v === null || typeof v === "number" || typeof v === "boolean") return B_PRIM;
  if (typeof v === "string") return B_STR + B_CHAR * v.length;
  if (Array.isArray(v)) { let n = B_NODE; for (const x of v) n += B_ITEM + sizeOf(x); return n; }
  let n = B_NODE;
  for (const k of Object.keys(v)) n += B_ITEM + B_STR + B_CHAR * k.length + sizeOf((v as MDict)[k]);
  return n;
}
function touchedBytes(ts: readonly JsonTouched[]): number {
  let n = 0;
  const path = (p: JsonPath) => { let m = 0; for (const s of p) m += B_ITEM + B_STR + B_CHAR * (typeof s === "string" ? s.length : s.by.length + (typeof s.is === "string" ? s.is.length : 4)); return m; };
  for (const t of ts) {
    n += B_NODE + path(t.at);
    if (t.children) { n += B_NODE + path(t.children.sub) + (t.children.by === null ? 0 : B_STR + B_CHAR * t.children.by.length); for (const id of t.children.ids) n += B_ITEM + (typeof id === "string" ? B_STR + B_CHAR * id.length : B_PRIM); }
  }
  return n;
}

/** 照几本账（照先后）摆出「账开头的时候」的样子来比：只看账，不动活的值。 */
class OldView {
  private readonly big = new Map<string, Val>();
  private readonly dicts = new Map<MDict, Map<string, Val>>();
  private readonly lists = new Map<MList, Entry[]>();
  private readonly orders = new Map<MDict, readonly string[]>();
  private readonly dirty = new Map<string, Set<object>>();
  readonly names = new Set<string>();
  private _D: ReadonlySet<object> = new Set();
  constructor(books: readonly Book[]) {
    for (const b of books) {
      for (const e of b.log) {
        this.names.add(e.name);
        if (e.t === 0) { if (!this.big.has(e.name)) this.big.set(e.name, e.old); }
        else if (e.t === 1) { let m = this.dicts.get(e.node); if (!m) { m = new Map(); this.dicts.set(e.node, m); } if (!m.has(e.key)) m.set(e.key, e.old); }
        else { let l = this.lists.get(e.node); if (!l) { l = []; this.lists.set(e.node, l); } l.push(e); }
      }
      for (const [d, o] of b.orders) if (!this.orders.has(d)) this.orders.set(d, o.keys);
      for (const [n, s] of b.dirty) {
        let t = this.dirty.get(n);
        if (!t) { if (books.length === 1) { this.dirty.set(n, s); continue; } t = new Set(); this.dirty.set(n, t); }
        for (const x of s) t.add(x);
      }
    }
  }
  /** 这个名字前后一样不一样。 */
  same(name: string, cur: Val): boolean {
    this._D = this.dirty.get(name) ?? new Set();
    return this._same(this.big.has(name) ? this.big.get(name) : cur, cur);
  }
  /** a 照账开头的样子读，b 照现在的样子读。 */
  private _same(a: Val, b: Val): boolean {
    if (a === b && (!isObj(a) || !this._D.has(a))) return true;
    if (!isObj(a) || !isObj(b)) return a === b;
    if (Array.isArray(a)) {
      if (!Array.isArray(b)) return false;
      const items = this._items(a as MList);
      if (items.length !== b.length) return false;
      for (let i = 0; i < items.length; i++) if (!this._same(items[i], b[i])) return false;
      return true;
    }
    if (Array.isArray(b)) return false;
    const d = a as MDict, cells = this.dicts.get(d), ord = this.orders.get(d);
    const ka = !cells && !ord ? Object.keys(d) : (ord ?? Object.keys(d)).filter((k) => (cells?.has(k) ? cells.get(k) !== undefined : hasOwn(d, k)));
    const kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    for (let i = 0; i < ka.length; i++) {
      if (ka[i] !== kb[i]) return false;
      const k = ka[i];
      if (!this._same(cells?.has(k) ? cells.get(k) : d[k], (b as MDict)[k])) return false;
    }
    return true;
  }
  /** 清单账开头的那几项：照账倒推一份（临时的）。 */
  private _items(L: MList): readonly Json[] {
    const es = this.lists.get(L);
    if (!es) return L;
    const c = L.slice();
    for (let i = es.length - 1; i >= 0; i--) {
      const e = es[i];
      if (e.t === 2) c[e.pos] = e.old;
      else if (e.t === 3) { if (e.ins) removeAt(c, e.pos); else insertAt(c, e.pos, e.items); }
    }
    return c;
  }
}

export class JsonStore implements WorkpieceComponent<Rec> {
  readonly name: string;
  private readonly _wp: Workpiece;
  private readonly _view: boolean;
  private readonly _cur = new Map<string, Json>();
  /** 这一步的几段：第 i 段 = 第 i 个记号到第 i + 1 个之间（第 0 段从这一步开头起）。 */
  private _segs: Book[] = [new Book()];
  /** 上一次发布到现在。 */
  private _pub = new Book();
  /** 写过哪几处：这一步开头到现在；上一次发布到现在。 */
  private _tStep: TAcc = new Map();
  private _tPub: TAcc = new Map();
  private readonly _onWrite: ((name: string, writes: JsonWrites) => void) | null;
  private _inWrite = false;

  /** view = 这一整个组件是看法（没写就是内容）。onWrite：见 JsonWrites 和文件头。 */
  constructor(wp: Workpiece, name: string, opts: { view?: boolean; onWrite?: (name: string, writes: JsonWrites) => void } = {}) {
    this.name = name; this._wp = wp; this._view = opts.view === true;
    if (opts.onWrite !== undefined && typeof opts.onWrite !== "function") throw new Error(`json ${name}: onWrite is a function`);
    this._onWrite = opts.onWrite ?? null;
    wp.attach(this);
  }

  get(key: string): Json | undefined { return this._cur.get(key); }
  has(key: string): boolean { return this._cur.has(key); }
  keys(): IterableIterator<string> { return this._cur.keys(); }

  /** 照地址找。走不通（键不在、不是字典、不是带身份的清单、没有那一项）= undefined，不抛。空的路 = 抛。 */
  find(path: JsonPath): Json | undefined {
    const P = ownPath(path, `json ${this.name} find`);
    if (!P.length) throw new Error(`json ${this.name} find: the path is empty (the first step is a name)`);
    if (typeof P[0] !== "string") throw new Error(`json ${this.name} find: the first step is a name, got ${showStep(P[0])}`);
    let node: Val = this._cur.get(P[0]);
    for (let i = 1; i < P.length && node !== undefined; i++) node = stepIn(node, P[i]);
    return node;
  }

  /** 打开文件时放进去（抄一份）：不是一步，不进历史。有一步开着、或者这个名字已经有了 = 抛。 */
  load(key: string, value: Json): void {
    if (this._inWrite) throw new Error(`json ${this.name} load: writing inside onWrite is not allowed`);
    if (this._wp.open) throw new Error(`json ${this.name}: load ${key} while a step is open`);
    if (this._cur.has(key)) throw new Error(`json ${this.name}: load ${key}: already there`);
    const v = copyIn(value, `json ${this.name}.${key}`);
    const rep = this._rep();
    this._big(key, v, [], rep);
    this._tell(rep);
  }

  /** 放：at 指着容器；没给 by = 字典（ids 是键），给了 by = 对着 by 的带身份的清单（ids 是身份的值）。
   *  每个目标是容器的一个孩子，动作落在孩子里 sub 指的那一处（sub 空 = 孩子自己）。同一个 id 几次 = 后面的盖前面的。
   *  字典、sub 空：键在 = 原位换，不在 = 加在最后。别的情况那一处的上面都得在。 */
  put(pass: WritePass, at: JsonPath, ids: readonly JsonId[], values: readonly Json[], opts: { readonly by?: string; readonly sub?: JsonPath } = {}): void {
    const what = `json ${this.name} put`;
    this._enter(pass, what);
    const { A, S, by } = this._shape(what, at, opts);
    if (!Array.isArray(ids) || !Array.isArray(values) || ids.length !== values.length) throw new Error(`${what}: ids and values are arrays of the same length`);
    const vs = values.map((v, i) => copyIn(v, `${what} values[${i}]`));
    const c = this._container(what, A, by);
    if (!ids.length) return;
    const fail = (id: unknown, e: unknown): never => { throw new Error(`${what} ${showPath(A)} target ${show(id)}: ${e instanceof Bad ? e.message : String(e)}`); };
    const spots: (Spot | null)[] = new Array(ids.length), path: object[] = [];
    let roots: { name: string; path: object[] }[] | null = null;
    if (c === null) {
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        if (typeof id !== "string") fail(id, "a name is a string");
        if (!S.length) { spots[i] = null; continue; }
        const cur = this._cur.get(id as string);
        if (cur === undefined) fail(id, "the name is not there");
        const p: object[] = [];
        try { spots[i] = resolve(cur!, null, S, "put", vs[i], p); } catch (e) { fail(id, e); }
        (roots ??= []).push({ name: id as string, path: p });
      }
    } else if (by === undefined) {
      const d = c.node as MDict;
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        if (typeof id !== "string") fail(id, "a key is a string");
        const k = id as string;
        if (!S.length) {
          if (c.guard && c.guard.by === k && vs[i] !== c.guard.id) fail(k, `${show(k)} is the identity field of a list item; it stays ${show(c.guard.id)}`);
          spots[i] = { d, k }; continue;
        }
        if (!hasOwn(d, k)) fail(k, "the key is not there");
        try { spots[i] = resolve(d[k], null, S, "put", vs[i], path); } catch (e) { fail(k, e); }
      }
    } else {
      const list = c.node as MList, ix = c.index!;
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        const p = isId(id) ? ix.get(id) : undefined;
        if (p === undefined) fail(id, `no item with ${by} = ${show(id)}`);
        if (!S.length) {
          const v = vs[i];
          if (!isDict(v) || !hasOwn(v, by) || v[by] !== id) fail(id, `the new item's ${show(by)} must be ${show(id)}`);
          spots[i] = { L: list, by, id: id as JsonId, p: p! }; continue;
        }
        try { spots[i] = resolve(list[p!], { by, id: id as JsonId }, S, "put", vs[i], path); } catch (e) { fail(id, e); }
      }
    }
    // 查完了，动手
    const books = [this._seg(), this._pub], rep = this._rep();
    for (let i = 0; i < ids.length; i++) {
      const s = spots[i], name = c === null ? (ids[i] as string) : (A[0] as string);
      if (s === null) this._big(name, vs[i], books, rep);
      else if ("d" in s) this._key(name, s.d, s.k, vs[i], books, rep);
      else this._item(name, s.L, s.by, s.id, s.p, vs[i], books, rep);
    }
    this._marks(c, A, path, roots, books);
    if (c === null) { for (const id of new Set(ids as string[])) { addT(this._tStep, id, S, null); addT(this._tPub, id, S, null); } }
    else { const at1 = A.slice(1), ch = { by: by ?? null, ids, sub: S }; addT(this._tStep, A[0] as string, at1, ch); addT(this._tPub, A[0] as string, at1, ch); }
    this._tell(rep);
  }

  /** 插：容器得是对着 by 的带身份的清单（at = [] 不行）。新的身份之间、和已有的都不许重（重了 = 抛）。
   *  before 给了 = 得是已有的一项，新的几项照先后连着插在它前面；没给 = 加在最后。 */
  insert(pass: WritePass, at: JsonPath, items: readonly Json[], opts: { readonly by: string; readonly before?: JsonId }): void {
    const what = `json ${this.name} insert`;
    this._enter(pass, what);
    if (!isDict(opts as unknown as Val) || typeof opts.by !== "string") throw new Error(`${what}: opts is { by, before? }`);
    const { A, by } = this._shape(what, at, { by: opts.by });
    if (!A.length) throw new Error(`${what}: the big dictionary is not a list`);
    if (!Array.isArray(items)) throw new Error(`${what}: items is an array`);
    const vs = items.map((v, i) => copyIn(v, `${what} items[${i}]`));
    const c = this._container(what, A, by)!;
    const ix = c.index!, list = c.node as MList;
    let pos = list.length;
    if (opts.before !== undefined) {
      const p = isId(opts.before) ? ix.get(opts.before) : undefined;
      if (p === undefined) throw new Error(`${what} ${showPath(A)}: before ${show(opts.before)} is not an item there`);
      pos = p;
    }
    if (!vs.length) return;
    const fresh: JsonId[] = [], seen = new Set<JsonId>();
    for (const v of vs) {
      const id = isDict(v) && hasOwn(v, by!) ? v[by!] : undefined;
      if (!isId(id)) throw new Error(`${what} ${showPath(A)}: an item is a dictionary with ${show(by)} a string or a finite number, got ${show(v)}`);
      if (seen.has(id) || ix.has(id)) throw new Error(`${what} ${showPath(A)}: ${by} = ${show(id)} is already taken`);
      seen.add(id); fresh.push(id);
    }
    const books = [this._seg(), this._pub], rep = this._rep();
    this._ins(A[0] as string, list, by!, vs.map((_, j) => pos + j), vs, books, rep);
    this._marks(c, A, [], null, books);
    const at1 = A.slice(1), ch = { by: by!, ids: fresh, sub: EMPTY };
    addT(this._tStep, A[0] as string, at1, ch); addT(this._tPub, A[0] as string, at1, ch);
    this._tell(rep);
  }

  /** 删：sub 空 = 拿掉这些孩子；不空 = 拿掉每个孩子里 sub 指的那一处。每个都得在。同一个 id 两次 = 抛。 */
  delete(pass: WritePass, at: JsonPath, ids: readonly JsonId[], opts: { readonly by?: string; readonly sub?: JsonPath } = {}): void {
    const what = `json ${this.name} delete`;
    this._enter(pass, what);
    const { A, S, by } = this._shape(what, at, opts);
    if (!Array.isArray(ids)) throw new Error(`${what}: ids is an array`);
    const c = this._container(what, A, by);
    if (!ids.length) return;
    const fail = (id: unknown, e: unknown): never => { throw new Error(`${what} ${showPath(A)} target ${show(id)}: ${e instanceof Bad ? e.message : String(e)}`); };
    const seen = new Set<unknown>();
    for (const id of ids) { if (seen.has(id)) fail(id, "it is named twice"); seen.add(id); }
    const spots: (Spot | null)[] = new Array(ids.length), path: object[] = [];
    let roots: { name: string; path: object[] }[] | null = null, drop: number[] | null = null;
    if (c === null) {
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        if (typeof id !== "string") fail(id, "a name is a string");
        const cur = this._cur.get(id as string);
        if (cur === undefined) fail(id, "the name is not there");
        if (!S.length) { spots[i] = null; continue; }
        const p: object[] = [];
        try { spots[i] = resolve(cur!, null, S, "del", undefined, p); } catch (e) { fail(id, e); }
        (roots ??= []).push({ name: id as string, path: p });
      }
    } else if (by === undefined) {
      const d = c.node as MDict;
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        if (typeof id !== "string" || !hasOwn(d, id)) fail(id, "the key is not there");
        if (!S.length) {
          if (c.guard && c.guard.by === id) fail(id, `${show(id)} is the identity field of a list item; take the item out instead`);
          spots[i] = { d, k: id as string }; continue;
        }
        try { spots[i] = resolve(d[id as string], null, S, "del", undefined, path); } catch (e) { fail(id, e); }
      }
    } else {
      const list = c.node as MList, ix = c.index!;
      const pos: number[] = [];
      for (const id of ids) { const p = isId(id) ? ix.get(id) : undefined; if (p === undefined) fail(id, `no item with ${by} = ${show(id)}`); pos.push(p!); }
      if (!S.length) drop = pos.slice().sort((x, y) => x - y);
      else for (let i = 0; i < ids.length; i++) { try { spots[i] = resolve(list[pos[i]], { by, id: ids[i] }, S, "del", undefined, path); } catch (e) { fail(ids[i], e); } }
    }
    const books = [this._seg(), this._pub], rep = this._rep();
    if (drop) this._del(A[0] as string, c!.node as MList, by!, drop, books, rep);
    else for (let i = 0; i < ids.length; i++) {
      const s = spots[i], name = c === null ? (ids[i] as string) : (A[0] as string);
      if (s === null) this._big(name, undefined, books, rep);
      else if ("d" in s) this._key(name, s.d, s.k, undefined, books, rep);
      else this._del(name, s.L, s.by, [s.p], books, rep);
    }
    this._marks(c, A, path, roots, books);
    if (c === null) { for (const id of ids as string[]) { addT(this._tStep, id, S, null); addT(this._tPub, id, S, null); } }
    else { const at1 = A.slice(1), ch = { by: by ?? null, ids, sub: S }; addT(this._tStep, A[0] as string, at1, ch); addT(this._tPub, A[0] as string, at1, ch); }
    this._tell(rep);
  }

  // ---- 写的里面 ----
  private _enter(pass: WritePass, what: string): void {
    if (this._inWrite) throw new Error(`${what}: writing inside onWrite is not allowed`);
    this._wp.beforeWrite(this, pass, !this._view, what);
  }
  private _seg(): Book { return this._segs[this._segs.length - 1]; }
  private _rep(pass = false): Rep | null {
    if (!this._onWrite) return null;
    const r = new Rep();
    if (pass) r.pend = new Set();
    return r;
  }
  /** 把攒着的叫掉（每个名字一次）；抛的记下第一个，接着叫别的。 */
  private _flush(rep: Rep): void {
    if (!rep.m.size) return;
    this._inWrite = true;
    try { for (const [name, w] of rep.m) { try { this._onWrite!(name, w); } catch (e) { rep.err ??= { e }; } } } finally { this._inWrite = false; }
    rep.m.clear();
    rep.pend?.clear();
  }
  private _tell(rep: Rep | null): void {
    if (!rep) return;
    this._flush(rep);
    if (rep.err) throw rep.err.e;
  }
  private _shape(what: string, at: unknown, opts: { readonly by?: unknown; readonly sub?: unknown }): { A: JsonPath; S: JsonPath; by: string | undefined } {
    if (!isDict(opts as Val)) throw new Error(`${what}: opts is { by?, sub? }`);
    if (opts.by !== undefined && typeof opts.by !== "string") throw new Error(`${what}: by is a string, got ${show(opts.by)}`);
    const A = ownPath(at, what);
    if (A.length && typeof A[0] !== "string") throw new Error(`${what}: the first step of at is a name, got ${showStep(A[0])}`);
    return { A, S: opts.sub === undefined ? EMPTY : ownPath(opts.sub, what), by: opts.by as string | undefined };
  }
  /** 找容器。at = [] = 那本大字典（null）；不然交回一路上的节点（从根到容器）、容器、它守着的身份、清单的身份 → 位置。 */
  private _container(what: string, A: JsonPath, by: string | undefined): { path: object[]; node: Json; guard: Guard | null; index: Map<JsonId, number> | null } | null {
    if (!A.length) { if (by !== undefined) throw new Error(`${what}: the big dictionary is a dictionary (no by)`); return null; }
    let node: Val = this._cur.get(A[0] as string), guard: Guard | null = null;
    if (node === undefined) throw new Error(`${what}: the name ${show(A[0])} is not there`);
    const path: object[] = [];
    for (let i = 1; i < A.length; i++) {
      if (isObj(node)) path.push(node);
      const s = A[i], next: Val = stepIn(node, s);
      if (next === undefined) throw new Error(`${what}: ${showPath(A.slice(0, i + 1))} does not go through`);
      node = next; guard = typeof s === "string" ? null : { by: s.by, id: s.is };
    }
    if (isObj(node)) path.push(node);
    if (by === undefined) {
      if (!isDict(node)) throw new Error(`${what}: ${showPath(A)} is a ${show(node)}, not a dictionary`);
      return { path, node: node!, guard, index: null };
    }
    const index = idIndex(node, by);
    if (!index) throw new Error(`${what}: ${showPath(A)} is not a list with identity ${show(by)}`);
    return { path, node: node!, guard, index };
  }
  /** 被写过的地方的路上的节点记进账（只用来比的时候少走）。 */
  private _marks(c: { path: object[] } | null, A: JsonPath, path: readonly object[], roots: readonly { name: string; path: object[] }[] | null, books: readonly Book[]): void {
    for (const b of books) {
      if (c) { const D = b.dirtyOf(A[0] as string); for (const x of c.path) D.add(x); for (const x of path) D.add(x); }
      if (roots) for (const r of roots) { const D = b.dirtyOf(r.name); for (const x of r.path) D.add(x); }
    }
  }

  // ---- 改到位的五种（每一下都记账、报给 onWrite；正着、倒着走同一段）----
  /** 大字典里换一个名字（undefined = 拿掉）。交回换下来的。 */
  private _big(name: string, v: Val, books: readonly Book[], rep: Rep | null): Val {
    const old = this._cur.get(name);
    let e: Entry | null = null;
    for (const b of books) if (b.first(BIG, name)) b.log.push(e ??= { t: 0, name, old });
    if (v === undefined) this._cur.delete(name); else this._cur.set(name, v);
    rep?.add(name, null, name, old, v);
    return old;
  }
  /** 字典里换一个键（undefined = 拿掉；不在 = 加在最后）。交回换下来的。 */
  private _key(name: string, d: MDict, k: string, v: Val, books: readonly Book[], rep: Rep | null): Val {
    const had = hasOwn(d, k), old = had ? d[k] : undefined;
    let e: Entry | null = null;
    for (const b of books) {
      if (b.first(d, k)) b.log.push(e ??= { t: 1, name, node: d, key: k, old });
      if (had && v === undefined) b.order(name, d);
    }
    if (v === undefined) { if (had) delete d[k]; } else if (had) d[k] = v; else def(d, k, v);
    if (isObj(v)) PARENT.set(v, d);
    const L = PARENT.get(d);
    if (Array.isArray(L)) INDEX.get(L)?.delete(k);   // d 是清单里的一项：这一项的 k 变了，那张清单按 k 的对照作废
    rep?.add(name, d, k, old, v);
    return old;
  }
  /** 带身份的清单里换掉 pos 那一项（身份不变）。交回换下来的。 */
  private _item(name: string, L: MList, by: string, id: JsonId, pos: number, v: Json, books: readonly Book[], rep: Rep | null): Json {
    const old = L[pos];
    let e: Entry | null = null;
    for (const b of books) if (b.first(L, slotOf(by, id))) b.log.push(e ??= { t: 2, name, node: L, by, id, pos, old });
    L[pos] = v;
    if (isObj(v)) PARENT.set(v, L);
    const per = INDEX.get(L);
    if (per) for (const b2 of per.keys()) if (b2 !== by) per.delete(b2);
    rep?.add(name, L, id, old, v);
    return old;
  }
  /** 清单里把这几项放到 pos（升序，放完之后的位置）。 */
  private _ins(name: string, L: MList, by: string, pos: readonly number[], items: readonly Json[], books: readonly Book[], rep: Rep | null): void {
    insertAt(L, pos, items);
    for (const it of items) if (isObj(it)) PARENT.set(it, L);
    INDEX.delete(L);
    const e: Entry = { t: 3, name, node: L, by, pos, items, ins: true };
    for (const b of books) b.log.push(e);
    if (rep) for (const it of items) rep.add(name, L, (it as MDict)[by] as JsonId, undefined, it);
  }
  /** 清单里拿掉 pos（升序）那几项。交回拿掉的。 */
  private _del(name: string, L: MList, by: string, pos: readonly number[], books: readonly Book[], rep: Rep | null): MList {
    const items = removeAt(L, pos);
    INDEX.delete(L);
    const e: Entry = { t: 3, name, node: L, by, pos, items, ins: false };
    for (const b of books) b.log.push(e);
    if (rep) for (const it of items) rep.add(name, L, (it as MDict)[by] as JsonId, it, undefined);
    return items;
  }
  /** 把一行账倒回去（记进 books，报给 rep）；交回反过来的那一行。back 给了 = 删键之前把键的先后记进它（对调时造反过来的记录用）。 */
  private _undo(e: Entry, books: readonly Book[], rep: Rep | null, back: Book | null): Entry {
    if (rep?.pend && e.t !== 0) {
      // 要往刚报成「之后」的那一块里面写：先把攒着的叫掉
      for (let x: object | undefined = e.node; x; x = PARENT.get(x)) if (rep.pend.has(x)) { this._flush(rep); break; }
    }
    switch (e.t) {
      case 0: return { t: 0, name: e.name, old: this._big(e.name, e.old, books, rep) };
      case 1:
        if (back && e.old === undefined && hasOwn(e.node, e.key)) back.order(e.name, e.node);
        return { t: 1, name: e.name, node: e.node, key: e.key, old: this._key(e.name, e.node, e.key, e.old, books, rep) };
      case 2: return { t: 2, name: e.name, node: e.node, by: e.by, id: e.id, pos: e.pos, old: this._item(e.name, e.node, e.by, e.id, e.pos, e.old, books, rep) };
      default:
        if (e.ins) return { t: 3, name: e.name, node: e.node, by: e.by, pos: e.pos, items: this._del(e.name, e.node, e.by, e.pos, books, rep), ins: false };
        this._ins(e.name, e.node, e.by, e.pos, e.items, books, rep);
        return { t: 3, name: e.name, node: e.node, by: e.by, pos: e.pos, items: e.items, ins: true };
    }
  }
  /** 字典的键排回 keys 的先后（keys 里没有的现有的键排在最后）。排之前把现在的先后记进 books 和 back。 */
  private _reorder(name: string, d: MDict, keys: readonly string[], books: readonly Book[], back: Book | null): void {
    const cur = Object.keys(d), want = keys.filter((k) => hasOwn(d, k));
    if (want.length !== cur.length) { const w = new Set(want); for (const k of cur) if (!w.has(k)) want.push(k); }
    let same = true;
    for (let i = 0; i < cur.length; i++) if (cur[i] !== want[i]) { same = false; break; }
    if (same) return;
    for (const b of books) b.order(name, d);
    back?.order(name, d);
    const vals = want.map((k) => d[k]);
    for (const k of cur) delete d[k];
    want.forEach((k, i) => def(d, k, vals[i]));
  }
  /** 几本账里真变了的名字（排好）和没变的名字。 */
  private _named(books: readonly Book[]): { changed: string[]; same: string[] } {
    const view = new OldView(books), changed: string[] = [], same: string[] = [];
    for (const name of view.names) (view.same(name, this._cur.get(name)) ? same : changed).push(name);
    return { changed: changed.sort(), same };
  }
  /** 把几段（照先后）里这些名字的写倒着放回去，键排回最早的先后；倒着放的写记进发布的那本。 */
  private _rewindNames(segs: readonly Book[], names: ReadonlySet<string> | null, rep: Rep | null): void {
    const books = [this._pub], orders = new Map<MDict, Order>(), hit = new Set<string>();
    for (const seg of segs) for (const [d, o] of seg.orders) if ((!names || names.has(o.name)) && !orders.has(d)) orders.set(d, o);
    for (let s = segs.length - 1; s >= 0; s--) {
      const log = segs[s].log;
      for (let i = log.length - 1; i >= 0; i--) if (!names || names.has(log[i].name)) { hit.add(log[i].name); this._undo(log[i], books, rep, null); }
    }
    for (const [d, o] of orders) this._reorder(o.name, d, o.keys, books, null);
    for (const seg of segs) for (const [n, s] of seg.dirty) if (!names || names.has(n)) { const D = this._pub.dirtyOf(n); for (const x of s) D.add(x); }
    // 倒回去的写也是「上一次发布以来写过的地方」：这一步里记的那几处并进去（每个名字至少有它自己整份那一条之上的）
    for (const n of hit) addAcc(this._tPub, n, this._tStep.get(n));
  }

  markRefusal(): string | null { return null; }
  mark(): void { this._segs.push(new Book()); }
  rewindTo(k: number): void {
    if (!Number.isInteger(k) || k < 0 || k >= this._segs.length) throw new Error(`json ${this.name}: no mark ${k}`);
    const rep = this._rep(true);
    // 一段一段倒着放：每段放完就按那一段记的先后排回去
    while (this._segs.length > k) this._rewindNames([this._segs.pop()!], null, rep);
    this._segs.push(new Book());   // 回到第 k 个记号之后，第 k 段是空的
    this._tell(rep);
  }
  seal(): { readonly rec: Rec; readonly content: boolean } | null {
    const segs = this._segs, { changed, same } = this._named(segs);
    let out: { readonly rec: Rec; readonly content: boolean } | null = null;
    if (changed.length) {
      const keep = new Set(changed), log: Entry[] = [], orders = new Map<MDict, Order>(), dirty = new Map<string, Set<object>>(), touched = new Map<string, readonly JsonTouched[]>();
      for (const b of segs) {
        for (const e of b.log) if (keep.has(e.name)) log.push(e);
        for (const [d, o] of b.orders) if (keep.has(o.name) && !orders.has(d)) orders.set(d, o);
        for (const [n, s] of b.dirty) if (keep.has(n)) { let t = dirty.get(n); if (!t) { t = new Set(); dirty.set(n, t); } for (const x of s) t.add(x); }
      }
      for (const n of changed) touched.set(n, frozenT(this._tStep.get(n)));
      out = { rec: { log, orders, dirty, touched }, content: !this._view };
    }
    // 真没变的名字：这一步里的写倒回去（施工单 2½ 第 2 条），树上留着这一步开头的那些对象
    let rep: Rep | null = null;
    if (same.length) { rep = this._rep(true); this._rewindNames(segs, new Set(same), rep); }
    this._segs = [new Book()]; this._tStep = new Map();
    this._tell(rep);
    return out;
  }
  swap(rec: Rec): Rec {
    const books = [this._pub], rep = this._rep(true), back = new Book(), log: Entry[] = [];
    for (let i = rec.log.length - 1; i >= 0; i--) log.push(this._undo(rec.log[i], books, rep, back));
    for (const [d, o] of rec.orders) this._reorder(o.name, d, o.keys, books, back);
    for (const [n, s] of rec.dirty) { const D = this._pub.dirtyOf(n); for (const x of s) D.add(x); }
    for (const [n, ts] of rec.touched) addFrozen(this._tPub, n, ts);
    this._tell(rep);
    return { log, orders: back.orders, dirty: rec.dirty, touched: rec.touched };
  }
  bytes(rec: Rec): number {
    let n = 64;
    for (const e of rec.log) {
      n += B_ROW;
      if (e.t === 0) n += B_STR + B_CHAR * e.name.length + sizeOf(e.old);
      else if (e.t === 1) n += B_STR + B_CHAR * e.key.length + sizeOf(e.old);
      else if (e.t === 2) n += B_ITEM + sizeOf(e.old);
      else { n += B_ITEM * e.pos.length; if (!e.ins) for (const it of e.items) n += sizeOf(it); }
    }
    for (const o of rec.orders.values()) { n += B_NODE; for (const k of o.keys) n += B_ITEM + B_STR + B_CHAR * k.length; }
    for (const s of rec.dirty.values()) n += B_NODE + B_ITEM * s.size;
    for (const ts of rec.touched.values()) n += touchedBytes(ts);
    return n;
  }
  dispose(_rec: Rec): void { /* 记录里只有普通的值，没有要还的东西 */ }
  changes(since: "step" | "publish"): JsonChanges | null {
    const { changed: names } = this._named(since === "step" ? this._segs : [this._pub]);
    const acc = since === "step" ? this._tStep : this._tPub;
    const changed = names.map((key) => Object.freeze({ key, touched: frozenT(acc.get(key)) }));
    if (since === "publish") { this._pub = new Book(); this._tPub = new Map(); }
    if (!changed.length) return null;
    return Object.freeze({ content: !this._view, changed: Object.freeze(changed) });
  }
}
