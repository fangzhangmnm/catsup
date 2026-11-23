// lib/undo/json.ts —— JSON 组件：按名字一份冻住的值（大刀第一刀第 3 节「JSON」；大刀第五刀之二第 1 节「放、插、删和带身份的地址」）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，大刀第一刀）；第五刀之二长出放 / 插 / 删、find、touched（edited 2026-11-22 by Claude Opus 5.5）。
// 这个组件是一本大字典（名字 → 一份冻住的 JSON 值）。它不知道名字是什么、值里的字段是什么意思。
// 账怎么记：两个记号之间，每个名字第一次被写时记一行「这个名字写之前是什么」（写的日志；同一段里再写不记，
//   所以账只随「碰过的名字 ×（记号数 + 1）」涨、不随写的次数涨）；记号 = 日志的长度；回到记号 = 倒着放回去。
//   「上一次发布到现在」另记一张：每个名字第一次被动（写、回到记号、对调）之前的值。
//   两份一样不一样 = 同一个对象，或者逐样比都一样（键的先后也算）。
// 「写过哪几处」（touched）另记两本：这一步开头到现在、上一次发布到现在。同一处（at、by、sub 逐步相等）并成一条、ids 去重，
//   所以只随「写过多少处不同的地方、多少个不同的目标」涨，不随写的次数涨。回到记号不擦（多报可以）；回到记号时把这一步的那本
//   并进发布的那本（倒回去的那几处在发布那边也算被写过）。封成记录时这一步的那本跟着记录走，撤销、重做照它报。
// 放 / 插 / 删：一条指令 = 一种动作 + 一个容器 + 一串目标。每个目标都照这条指令开始之前的样子找；全部在新抄的值上算好
//   （改哪条路抄哪条路，别处共用；冻住的值从来不原地改），算齐了才落进去——所以有一个目标不合法 = 抛，什么都没做。
//   带身份的清单：对着字段 by，每一项是字典、有 by、值是字符串或有限的数、互不相同。身份 → 位置按（冻住的清单, by）缓存一份。
// onPut（大刀第四刀第 3 节）：每一下真的换值之后同步叫一次（写、回到记号、对调、打开时放进来），给上面的人维护「从值算出来的索引」。
// set / setIn：留着、行为不变（第五刀之二第「这一刀不动的」）；下一刀第一小段删，上面的人那时换到放 / 插 / 删上。
// 本文件只 import core.ts、show.ts。

import type { WorkpieceComponent, Workpiece, WritePass } from "./core.ts";
import { show } from "./show.ts";

export type Json = null | boolean | number | string | readonly Json[] | { readonly [k: string]: Json };
type Val = Json | undefined;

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
export interface JsonChange { readonly key: string; readonly before: Val; readonly after: Val; readonly touched: readonly JsonTouched[] }
export interface JsonChanges { readonly content: boolean; readonly changed: readonly JsonChange[] }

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
/** 这个库查过、深冻住的值（按对象认）。再交进来不重新走（第五刀之二第 5 节「什么算 JSON 只写一处」）。
 *  只放这个库自己冻住的：里面每一层都冻住了、都查过，以后不会变。 */
const FROZEN = new WeakSet<object>();
/** 冻住一个由已经冻住的孩子拼成的新节点，记进 FROZEN。 */
function fz<T extends object>(o: T): T { Object.freeze(o); FROZEN.add(o); return o; }
/** 什么算 JSON：只这一个走法。mode = "freeze" 原地深冻住交回原来那个；"copy" 交回深冻住的一份新的，原来那份不动、不冻。
 *  不是 JSON = 抛（freeze 时可能已经冻住了一部分——冻住不算动）。这个库冻过的值两种都原样交回。 */
function takeJson(v: unknown, where: string, mode: "freeze" | "copy", seen: Set<object>): Json {
  if (v === null || typeof v === "boolean" || typeof v === "string") return v as Json;
  if (typeof v === "number") { if (!Number.isFinite(v)) throw new Error(`${where}: ${v} is not a finite number`); return v; }
  if (typeof v !== "object") throw new Error(`${where}: a ${typeof v} is not JSON`);
  if (FROZEN.has(v)) return v as Json;
  if (seen.has(v)) throw new Error(`${where}: a cycle is not JSON`);
  seen.add(v);
  let out: object;
  if (Array.isArray(v)) {
    const a: Json[] | null = mode === "copy" ? [] : null;
    for (let i = 0; i < v.length; i++) {
      if (!(i in v)) throw new Error(`${where}[${i}]: a hole is not JSON`);
      const c = takeJson(v[i], `${where}[${i}]`, mode, seen);
      if (a) a.push(c);
    }
    out = a ?? v;
  } else if (!isPlain(v)) throw new Error(`${where}: a ${Object.prototype.toString.call(v)} is not a plain object`);
  else {
    const o: Record<string, Json> | null = mode === "copy" ? {} : null;
    for (const k of Object.keys(v)) {
      const c = takeJson((v as Record<string, unknown>)[k], `${where}.${k}`, mode, seen);
      if (o) Object.defineProperty(o, k, { value: c, enumerable: true, writable: true, configurable: true });
    }
    out = o ?? v;
  }
  seen.delete(v);
  return fz(out) as Json;
}
/** 查是不是 JSON，顺手深冻住（原地）。不是 = 抛。 */
const checkFreeze = (v: unknown, where: string): Json => takeJson(v, where, "freeze", new Set());
/** 查是不是 JSON，交回深冻住的一份新的：原来那份不动、不冻（调的人之后改它不影响这一份）。不是 = 抛。
 *  手势记命令的参数用（大刀第三刀第 3 节「进门」）。这个库冻过的值（比如进过一次门的参数）原样交回，不再抄。 */
export function copyJson(v: unknown, where: string): Json { return takeJson(v, where, "copy", new Set()); }

// ---- 地址 ----
type Dict = { readonly [k: string]: Json };
const hasOwn = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const isDict = (v: Val): v is Dict => v !== null && typeof v === "object" && !Array.isArray(v);
const isId = (v: unknown): v is JsonId => typeof v === "string" || (typeof v === "number" && Number.isFinite(v));
const def = (o: Record<string, Json>, k: string, v: Json) => Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true });

/** 冻住的清单 → by → 身份到位置（不是带身份的清单 = null）。清单冻住了就不会变，缓存一直对。 */
const INDEX = new WeakMap<readonly Json[], Map<string, Map<JsonId, number> | null>>();
function idIndex(list: Val, by: string): Map<JsonId, number> | null {
  if (!Array.isArray(list)) return null;
  const arr = list as readonly Json[];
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
  if (Object.isFrozen(arr)) { if (!per) { per = new Map(); INDEX.set(arr, per); } per.set(by, m); }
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
  const ix = idIndex(node, s.by);
  const i = ix?.get(s.is);
  return i === undefined ? undefined : (node as readonly Json[])[i];
}
/** 字典里换一些键（在 = 原位换；不在 = 照 repl 的先后加在最后），交回新的一份。 */
function setKeys(d: Dict, repl: ReadonlyMap<string, Json>): Dict {
  const out: Record<string, Json> = {};
  for (const k of Object.keys(d)) def(out, k, repl.has(k) ? repl.get(k)! : d[k]);
  for (const [k, v] of repl) if (!hasOwn(d, k)) def(out, k, v);
  return fz(out);
}
function dropKeys(d: Dict, gone: ReadonlySet<string>): Dict {
  const out: Record<string, Json> = {};
  for (const k of Object.keys(d)) if (!gone.has(k)) def(out, k, d[k]);
  return fz(out);
}
function replaceAt(list: readonly Json[], at: ReadonlyMap<number, Json>): readonly Json[] {
  const out = list.slice();
  for (const [i, v] of at) out[i] = v;
  return fz(out);
}
function dropAt(list: readonly Json[], gone: ReadonlySet<number>): readonly Json[] {
  const out: Json[] = [];
  for (let i = 0; i < list.length; i++) if (!gone.has(i)) out.push(list[i]);
  return fz(out);
}
/** 把 node 里 s 那一个孩子换成 child（s 已经走得通）。 */
function withChild(node: Json, s: JsonStep, child: Json): Json {
  if (typeof s === "string") return setKeys(node as Dict, new Map([[s, child]]));
  return replaceAt(node as readonly Json[], new Map([[idIndex(node, s.by)!.get(s.is)!, child]]));
}

/** 一个节点是从带身份的清单里走进来的那一项：它的 by 字段不许经键改掉（改了清单就不再是带身份的清单）。 */
interface Guard { readonly by: string; readonly id: JsonId }
class Bad extends Error {}
/** 在 node 里 sub[i..] 那一处做 op（put = 放 v；del = 拿掉），交回新的 node。走不通 / 不合法 = 抛 Bad。 */
function editIn(node: Json, guard: Guard | null, sub: JsonPath, i: number, op: "put" | "del", v: Json | undefined): Json {
  const s = sub[i];
  if (i === sub.length - 1) {
    if (typeof s === "string") {
      if (!isDict(node)) throw new Bad(`${showPath(sub)} ends in a ${show(node)}, not a dictionary`);
      if (op === "del") {
        if (!hasOwn(node, s)) throw new Bad(`${showPath(sub)}: key ${show(s)} is not there`);
        if (guard && guard.by === s) throw new Bad(`${showPath(sub)}: ${show(s)} is the identity field of a list item; take the item out instead`);
        return dropKeys(node, new Set([s]));
      }
      if (guard && guard.by === s && v !== guard.id) throw new Bad(`${showPath(sub)}: ${show(s)} is the identity field of a list item; it stays ${show(guard.id)}`);
      return setKeys(node, new Map([[s, v!]]));
    }
    const ix = idIndex(node, s.by);
    if (!ix) throw new Bad(`${showPath(sub)}: a ${show(node)} is not a list with identity ${show(s.by)}`);
    const at = ix.get(s.is);
    if (at === undefined) throw new Bad(`${showPath(sub)}: no item with ${s.by} = ${show(s.is)}`);
    if (op === "del") return dropAt(node as readonly Json[], new Set([at]));
    if (!isDict(v) || !hasOwn(v, s.by) || v[s.by] !== s.is) throw new Bad(`${showPath(sub)}: the new item's ${show(s.by)} must be ${show(s.is)}`);
    return replaceAt(node as readonly Json[], new Map([[at, v]]));
  }
  const child = stepIn(node, s);
  if (child === undefined) throw new Bad(`${showPath(sub.slice(0, i + 1))} does not go through`);
  return withChild(node, s, editIn(child, typeof s === "string" ? null : { by: s.by, id: s.is }, sub, i + 1, op, v));
}

// ---- 写过哪几处 ----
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
const WHOLE: { at: JsonPath; ch: null } = { at: EMPTY, ch: null };

interface Row { readonly prev: Val; readonly touched: readonly JsonTouched[] }
type Rec = Map<string, Row>;

// ---- 额度（第五刀之二第 2 节）：估一条记录独占的部分，不转字符串 ----
// 一组固定的数：字符串 = 16 + 每个码元 2；数、布尔、null、没有（undefined）= 8；每个字典和清单 = 32，每项再加 8（字典的键另按字符串算）。
// 记录里的值和现在的值并排往下走：碰到同一个对象（或者相等的原始值）就不算、不往下走；字典逐个键并排；清单先和同一格比，对不上再看那一项
//   在不在现在那份清单里（在 = 共用的，不算），都不是才往下走。节点自己的每一格照算（那份清单 / 字典本身是这条记录独占的）。
//   所以活和数都随不共用的部分（一路抄出来的节点和改掉的值）涨，不随整份值涨。
const B_STR = 16, B_CHAR = 2, B_PRIM = 8, B_NODE = 32, B_ITEM = 8;
function ownBytes(a: Val, b: Val): number {
  if (a === b) return 0;
  if (a === undefined || a === null || typeof a === "number" || typeof a === "boolean") return B_PRIM;
  if (typeof a === "string") return B_STR + B_CHAR * a.length;
  if (Array.isArray(a)) {
    const bl = Array.isArray(b) ? (b as readonly Json[]) : null;
    let shared: Set<object> | null = null;   // 现在那份清单里的对象；同一格对不上时才建（插、删之后挪了位的也认得出是共用的）
    let n = B_NODE + B_ITEM * a.length;
    for (let i = 0; i < a.length; i++) {
      const x = a[i];
      if (bl && x === bl[i]) continue;
      if (bl && x !== null && typeof x === "object") { if (!shared) { shared = new Set(); for (const y of bl) if (y !== null && typeof y === "object") shared.add(y); } if (shared.has(x)) continue; }
      n += ownBytes(x, bl ? bl[i] : undefined);
    }
    return n;
  }
  const bd = isDict(b) ? b : null, ad = a as Dict;
  let n = B_NODE;
  for (const k of Object.keys(ad)) n += B_ITEM + B_STR + B_CHAR * k.length + ownBytes(ad[k], bd && hasOwn(bd, k) ? bd[k] : undefined);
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

export class JsonStore implements WorkpieceComponent<Rec> {
  readonly name: string;
  private readonly _wp: Workpiece;
  private readonly _view: boolean;
  private readonly _cur = new Map<string, Json>();
  /** 这一步的写的日志：每一下写之前的值。 */
  private _log: { key: string; prev: Val }[] = [];
  /** 第 i 个记号立的时候日志有多长。 */
  private _marks: number[] = [];
  /** 这一段（最后一个记号以来）已经记过的名字。 */
  private _seg = new Set<string>();
  /** 上一次发布到现在：每个名字第一次被动之前的值。 */
  private _pub = new Map<string, Val>();
  /** 写过哪几处：这一步开头到现在；上一次发布到现在。 */
  private _tStep: TAcc = new Map();
  private _tPub: TAcc = new Map();
  private readonly _onPut: ((key: string, before: Json | undefined, after: Json | undefined) => void) | null;
  private _inPut = false;

  /** view = 这一整个组件是看法（没写就是内容）。
   *  onPut：每一下真的换值之后叫（写、回到记号、对调、打开时放进来），交名字、之前的值、之后的值（undefined = 没有）。
   *  同一个对象换同一个对象不叫。同步叫；它里面写这个 JsonStore = 抛。它抛 = 原样抛出去（那一下已经换了；
   *  一条指令写好几个名字时，别的名字照样写完、照样叫，最后抛第一个）。 */
  constructor(wp: Workpiece, name: string, opts: { view?: boolean; onPut?: (key: string, before: Json | undefined, after: Json | undefined) => void } = {}) {
    this.name = name; this._wp = wp; this._view = opts.view === true;
    if (opts.onPut !== undefined && typeof opts.onPut !== "function") throw new Error(`json ${name}: onPut is a function`);
    this._onPut = opts.onPut ?? null;
    wp.attach(this);
  }
  private _told(key: string, before: Val, after: Val): void {
    if (!this._onPut || before === after) return;
    this._inPut = true;
    try { this._onPut(key, before, after); } finally { this._inPut = false; }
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

  /** 打开文件时放进去：不是一步，不进历史。有一步开着、或者这个名字已经有了 = 抛。 */
  load(key: string, value: Json): void {
    if (this._wp.open) throw new Error(`json ${this.name}: load ${key} while a step is open`);
    if (this._cur.has(key)) throw new Error(`json ${this.name}: load ${key}: already there`);
    const v = checkFreeze(value, `json ${this.name}.${key}`);
    this._cur.set(key, v);
    this._told(key, undefined, v);
  }

  /** 整份换。undefined = 拿掉。 */
  set(pass: WritePass, key: string, value: Json | undefined): void {
    const v = value === undefined ? undefined : checkFreeze(value, `json ${this.name}.${key}`);
    this._enter(pass, `json ${this.name} set ${key}`);
    this._writeKey(key, v, WHOLE.at, WHOLE.ch);
  }

  /** 只换里面一小块。path = 一路的键和下标。 */
  setIn(pass: WritePass, key: string, path: readonly (string | number)[], value: Json | undefined): void {
    if (!path.length) { this.set(pass, key, value); return; }
    const where = `json ${this.name}.${key}`;
    const root = this._cur.get(key);
    if (root === undefined) throw new Error(`${where}: setIn on a key that is not there`);
    const v = value === undefined ? undefined : checkFreeze(value, `${where}/${path.join("/")}`);
    const next = rebuild(root, path, 0, v, where);
    this._enter(pass, `json ${this.name} setIn ${key}`);
    this._writeKey(key, next, WHOLE.at, WHOLE.ch);
  }

  /** 放：at 指着容器；没给 by = 字典（ids 是键），给了 by = 对着 by 的带身份的清单（ids 是身份的值）。
   *  每个目标是容器的一个孩子，动作落在孩子里 sub 指的那一处（sub 空 = 孩子自己）。同一个 id 几次 = 后面的盖前面的。
   *  字典、sub 空：键在 = 原位换，不在 = 加在最后。别的情况那一处的上面都得在（见第五刀之二第 1 节的表）。 */
  put(pass: WritePass, at: JsonPath, ids: readonly JsonId[], values: readonly Json[], opts: { readonly by?: string; readonly sub?: JsonPath } = {}): void {
    const what = `json ${this.name} put`;
    this._enter(pass, what);
    const { A, S, by } = this._shape(what, at, opts);
    if (!Array.isArray(ids) || !Array.isArray(values) || ids.length !== values.length) throw new Error(`${what}: ids and values are arrays of the same length`);
    const vs = values.map((v, i) => checkFreeze(v, `${what} values[${i}]`));
    const c = this._container(what, A, by);
    if (!ids.length) return;
    const fail = (id: unknown, e: unknown): never => { throw new Error(`${what} ${showPath(A)} target ${show(id)}: ${e instanceof Bad ? e.message : String(e)}`); };
    if (c === null) {
      const out = new Map<string, Json>();
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        if (typeof id !== "string") fail(id, "a name is a string");
        const k = id as string;
        if (!S.length) { out.set(k, vs[i]); continue; }
        const cur = this._cur.get(k);
        if (cur === undefined) fail(k, "the name is not there");
        try { out.set(k, editIn(cur!, null, S, 0, "put", vs[i])); } catch (e) { fail(k, e); }
      }
      this._writeMany(out, S, null);
      return;
    }
    let next: Json;
    if (by === undefined) {
      const d = c.node as Dict, repl = new Map<string, Json>();
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        if (typeof id !== "string") fail(id, "a key is a string");
        const k = id as string;
        if (!S.length) {
          if (c.guard && c.guard.by === k && vs[i] !== c.guard.id) fail(k, `${show(k)} is the identity field of a list item; it stays ${show(c.guard.id)}`);
          repl.set(k, vs[i]); continue;
        }
        if (!hasOwn(d, k)) fail(k, "the key is not there");
        try { repl.set(k, editIn(d[k], null, S, 0, "put", vs[i])); } catch (e) { fail(k, e); }
      }
      next = setKeys(d, repl);
    } else {
      const list = c.node as readonly Json[], ix = c.index!, at2 = new Map<number, Json>();
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        const p = isId(id) ? ix.get(id) : undefined;
        if (p === undefined) fail(id, `no item with ${by} = ${show(id)}`);
        if (!S.length) {
          const v = vs[i];
          if (!isDict(v) || !hasOwn(v, by) || v[by] !== id) fail(id, `the new item's ${show(by)} must be ${show(id)}`);
          at2.set(p!, v); continue;
        }
        try { at2.set(p!, editIn(list[p!], { by, id }, S, 0, "put", vs[i])); } catch (e) { fail(id, e); }
      }
      next = replaceAt(list, at2);
    }
    this._writeKey(A[0] as string, this._rebuild(c.chain, next), A.slice(1), { by: by ?? null, ids, sub: S });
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
    const vs = items.map((v, i) => checkFreeze(v, `${what} items[${i}]`));
    const c = this._container(what, A, by)!;
    const ix = c.index!, list = c.node as readonly Json[];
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
    const next = fz([...list.slice(0, pos), ...vs, ...list.slice(pos)]);
    this._writeKey(A[0] as string, this._rebuild(c.chain, next), A.slice(1), { by: by!, ids: fresh, sub: EMPTY });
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
    if (c === null) {
      const out = new Map<string, Json | undefined>();
      for (const id of ids) {
        if (typeof id !== "string") fail(id, "a name is a string");
        const cur = this._cur.get(id as string);
        if (cur === undefined) fail(id, "the name is not there");
        if (!S.length) { out.set(id as string, undefined); continue; }
        try { out.set(id as string, editIn(cur!, null, S, 0, "del", undefined)); } catch (e) { fail(id, e); }
      }
      this._writeMany(out, S, null);
      return;
    }
    let next: Json;
    if (by === undefined) {
      const d = c.node as Dict;
      if (!S.length) {
        for (const id of ids) {
          if (typeof id !== "string" || !hasOwn(d, id)) fail(id, "the key is not there");
          if (c.guard && c.guard.by === id) fail(id, `${show(id)} is the identity field of a list item; take the item out instead`);
        }
        next = dropKeys(d, seen as Set<string>);
      } else {
        const repl = new Map<string, Json>();
        for (const id of ids) {
          if (typeof id !== "string" || !hasOwn(d, id)) fail(id, "the key is not there");
          try { repl.set(id as string, editIn(d[id as string], null, S, 0, "del", undefined)); } catch (e) { fail(id, e); }
        }
        next = setKeys(d, repl);
      }
    } else {
      const list = c.node as readonly Json[], ix = c.index!;
      const pos: number[] = [];
      for (const id of ids) { const p = isId(id) ? ix.get(id) : undefined; if (p === undefined) fail(id, `no item with ${by} = ${show(id)}`); pos.push(p!); }
      if (!S.length) next = dropAt(list, new Set(pos));
      else {
        const at2 = new Map<number, Json>();
        for (let i = 0; i < ids.length; i++) { try { at2.set(pos[i], editIn(list[pos[i]], { by, id: ids[i] }, S, 0, "del", undefined)); } catch (e) { fail(ids[i], e); } }
        next = replaceAt(list, at2);
      }
    }
    this._writeKey(A[0] as string, this._rebuild(c.chain, next), A.slice(1), { by: by ?? null, ids, sub: S });
  }

  // ---- 写的里面 ----
  private _enter(pass: WritePass, what: string): void {
    if (this._inPut) throw new Error(`${what}: writing inside onPut is not allowed`);
    this._wp.beforeWrite(this, pass, !this._view, what);
  }
  private _shape(what: string, at: unknown, opts: { readonly by?: unknown; readonly sub?: unknown }): { A: JsonPath; S: JsonPath; by: string | undefined } {
    if (!isDict(opts as Val)) throw new Error(`${what}: opts is { by?, sub? }`);
    if (opts.by !== undefined && typeof opts.by !== "string") throw new Error(`${what}: by is a string, got ${show(opts.by)}`);
    const A = ownPath(at, what);
    if (A.length && typeof A[0] !== "string") throw new Error(`${what}: the first step of at is a name, got ${showStep(A[0])}`);
    return { A, S: opts.sub === undefined ? EMPTY : ownPath(opts.sub, what), by: opts.by as string | undefined };
  }
  /** 找容器。at = [] = 那本大字典（null）；不然交回一路上的节点、容器、它的守着的身份、清单的身份 → 位置。 */
  private _container(what: string, A: JsonPath, by: string | undefined): { chain: { node: Json; step: JsonStep }[]; node: Json; guard: Guard | null; index: Map<JsonId, number> | null } | null {
    if (!A.length) { if (by !== undefined) throw new Error(`${what}: the big dictionary is a dictionary (no by)`); return null; }
    let node: Val = this._cur.get(A[0] as string), guard: Guard | null = null;
    if (node === undefined) throw new Error(`${what}: the name ${show(A[0])} is not there`);
    const chain: { node: Json; step: JsonStep }[] = [];
    for (let i = 1; i < A.length; i++) {
      const s = A[i], next: Val = stepIn(node, s);
      if (next === undefined) throw new Error(`${what}: ${showPath(A.slice(0, i + 1))} does not go through`);
      chain.push({ node: node!, step: s });
      node = next; guard = typeof s === "string" ? null : { by: s.by, id: s.is };
    }
    if (by === undefined) {
      if (!isDict(node)) throw new Error(`${what}: ${showPath(A)} is a ${show(node)}, not a dictionary`);
      return { chain, node: node!, guard, index: null };
    }
    const index = idIndex(node, by);
    if (!index) throw new Error(`${what}: ${showPath(A)} is not a list with identity ${show(by)}`);
    return { chain, node: node!, guard, index };
  }
  private _rebuild(chain: readonly { node: Json; step: JsonStep }[], leaf: Json): Json {
    let v = leaf;
    for (let i = chain.length - 1; i >= 0; i--) v = withChild(chain[i].node, chain[i].step, v);
    return v;
  }
  private _writeKey(key: string, next: Val, at: JsonPath, ch: { readonly by: string | null; readonly ids: Iterable<JsonId>; readonly sub: JsonPath } | null): void {
    if (!this._seg.has(key)) { this._seg.add(key); this._log.push({ key, prev: this._cur.get(key) }); }
    addT(this._tStep, key, at, ch); addT(this._tPub, key, at, ch);
    this._put(key, next);
  }
  /** 对着大字典的一条指令写好几个名字：都写完，onPut 抛的留到最后抛第一个。 */
  private _writeMany(out: ReadonlyMap<string, Val>, at: JsonPath, ch: null): void {
    let err: { e: unknown } | null = null;
    for (const [k, v] of out) { try { this._writeKey(k, v, at, ch); } catch (e) { if (!err) err = { e }; } }
    if (err) throw err.e;
  }
  private _put(key: string, v: Val): void {
    const old = this._cur.get(key);
    if (!this._pub.has(key)) this._pub.set(key, old);
    if (v === undefined) this._cur.delete(key); else this._cur.set(key, v);
    this._told(key, old, v);
  }
  /** 这一步里每个名字开头的值（第一次写之前）。 */
  private _stepBase(): Map<string, Val> {
    const m = new Map<string, Val>();
    for (const { key, prev } of this._log) if (!m.has(key)) m.set(key, prev);
    return m;
  }

  markRefusal(): string | null { return null; }
  mark(): void { this._marks.push(this._log.length); this._seg = new Set(); }
  rewindTo(k: number): void {
    const to = k === 0 ? 0 : this._marks[k - 1];
    if (to === undefined) throw new Error(`json ${this.name}: no mark ${k}`);
    const told = new Set<string>();
    while (this._log.length > to) {
      const { key, prev } = this._log.pop()!;
      if (!told.has(key)) { told.add(key); addAcc(this._tPub, key, this._tStep.get(key)); }
      this._put(key, prev);
    }
    this._marks.length = k;
    this._seg = new Set();   // 回到第 k 个记号之后，第 k 段是空的
  }
  seal(): { readonly rec: Rec; readonly content: boolean } | null {
    const rec: Rec = new Map();
    for (const [key, before] of this._stepBase()) if (!sameJson(before, this._cur.get(key))) rec.set(key, { prev: before, touched: frozenT(this._tStep.get(key)) });
    this._log = []; this._marks = []; this._seg = new Set(); this._tStep = new Map();
    return rec.size ? { rec, content: !this._view } : null;
  }
  swap(rec: Rec): Rec {
    const back: Rec = new Map();
    for (const [key, row] of rec) {
      back.set(key, { prev: this._cur.get(key), touched: row.touched });
      addFrozen(this._tPub, key, row.touched);
      this._put(key, row.prev);
    }
    return back;
  }
  bytes(rec: Rec): number {
    let n = 64;
    for (const [key, row] of rec) n += B_NODE + B_STR + B_CHAR * key.length + ownBytes(row.prev, this._cur.get(key)) + touchedBytes(row.touched);
    return n;
  }
  dispose(_rec: Rec): void { /* 记录里只有冻住的值，没有要还的东西 */ }
  changes(since: "step" | "publish"): JsonChanges | null {
    const base = since === "step" ? this._stepBase() : this._pub;
    const acc = since === "step" ? this._tStep : this._tPub;
    const changed: JsonChange[] = [];
    for (const [key, before] of base) {
      const after = this._cur.get(key);
      if (!sameJson(before, after)) changed.push(Object.freeze({ key, before, after, touched: frozenT(acc.get(key)) }));
    }
    if (since === "publish") { this._pub = new Map(); this._tPub = new Map(); }
    if (!changed.length) return null;
    changed.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    return Object.freeze({ content: !this._view, changed: Object.freeze(changed) });
  }
}

/** 照 path 抄出新的一份：path 上的那几层是新的对象，别处和原来是同一个对象。没变 = 交回原来那个。 */
function rebuild(node: Json, path: readonly (string | number)[], i: number, v: Val, where: string): Json {
  const seg = path[i];
  const at = `${where}/${path.slice(0, i + 1).join("/")}`;
  if (node === null || typeof node !== "object") throw new Error(`${at}: the path goes through a ${node === null ? "null" : typeof node}`);
  const last = i === path.length - 1;
  if (Array.isArray(node)) {
    const arr = node as readonly Json[];
    if (typeof seg !== "number" || !Number.isInteger(seg) || seg < 0) throw new Error(`${at}: an array needs a non-negative integer index, got ${show(seg)}`);
    if (last) {
      if (v === undefined) throw new Error(`${at}: cannot take an item out of an array`);
      if (seg > arr.length) throw new Error(`${at}: index ${seg} is past the end (${arr.length})`);
      if (seg < arr.length && sameJson(arr[seg], v)) return node;
      const out = arr.slice(); out[seg] = v; return fz(out);
    }
    if (seg >= arr.length) throw new Error(`${at}: index ${seg} is past the end (${arr.length})`);
    const child = rebuild(arr[seg], path, i + 1, v, where);
    if (child === arr[seg]) return node;
    const out = arr.slice(); out[seg] = child; return fz(out);
  }
  const obj = node as { readonly [k: string]: Json };
  if (typeof seg !== "string") throw new Error(`${at}: an object needs a string key, got ${show(seg)}`);
  const has = Object.prototype.hasOwnProperty.call(obj, seg);
  if (last) {
    if (v === undefined) {
      if (!has) return node;
      const out: Record<string, Json> = { ...obj }; delete out[seg]; return fz(out);
    }
    if (has && sameJson(obj[seg], v)) return node;
    return fz({ ...obj, [seg]: v });
  }
  if (!has) throw new Error(`${at}: key ${seg} is not there`);
  const child = rebuild(obj[seg], path, i + 1, v, where);
  if (child === obj[seg]) return node;
  return fz({ ...obj, [seg]: child });
}
