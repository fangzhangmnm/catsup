// lib/undo/json.ts —— JSON 组件：按名字一份冻住的值（大刀第一刀第 3 节「JSON」）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，大刀第一刀）。
// 账怎么记：两个记号之间，每个名字第一次被写时记一行「这个名字写之前是什么」（写的日志；同一段里再写不记，
//   所以账只随「碰过的名字 ×（记号数 + 1）」涨、不随写的次数涨）；记号 = 日志的长度；回到记号 = 倒着放回去。
//   「上一次发布到现在」另记一张：每个名字第一次被动（写、回到记号、对调）之前的值。
//   两份一样不一样 = 同一个对象，或者逐样比都一样（键的先后也算）。
// onPut（大刀第四刀第 3 节）：每一下真的换值之后同步叫一次（写、回到记号、对调、打开时放进来），给上面的人维护「从值算出来的索引」。
// 本文件只 import core.ts。

import type { WorkpieceComponent, Workpiece, WritePass } from "./core.ts";

export type Json = null | boolean | number | string | readonly Json[] | { readonly [k: string]: Json };
type Val = Json | undefined;

export interface JsonChange { readonly key: string; readonly before: Val; readonly after: Val }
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
/** 查是不是 JSON，顺手深冻住。不是 = 抛（什么都没动）。 */
function checkFreeze(v: unknown, where: string, seen: Set<object>): Json {
  if (v === null || typeof v === "boolean" || typeof v === "string") return v as Json;
  if (typeof v === "number") { if (!Number.isFinite(v)) throw new Error(`${where}: ${v} is not a finite number`); return v; }
  if (typeof v !== "object") throw new Error(`${where}: a ${typeof v} is not JSON`);
  if (seen.has(v)) throw new Error(`${where}: a cycle is not JSON`);
  seen.add(v);
  if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) { if (!(i in v)) throw new Error(`${where}[${i}]: a hole is not JSON`); checkFreeze(v[i], `${where}[${i}]`, seen); } }
  else if (!isPlain(v)) throw new Error(`${where}: a ${Object.prototype.toString.call(v)} is not a plain object`);
  else for (const k of Object.keys(v)) checkFreeze((v as Record<string, unknown>)[k], `${where}.${k}`, seen);
  seen.delete(v);
  return Object.freeze(v) as Json;
}
/** 查是不是 JSON，交回深冻住的一份新的：原来那份不动、不冻（调的人之后改它不影响这一份）。不是 = 抛。
 *  手势记命令的参数用（大刀第三刀第 3 节「进门」；edited 2026-11-22 by Claude Opus 5.5）。规矩和上面 checkFreeze 一样。 */
export function copyJson(v: unknown, where: string): Json { return copyIn(v, where, new Set()); }
function copyIn(v: unknown, where: string, seen: Set<object>): Json {
  if (v === null || typeof v === "boolean" || typeof v === "string") return v as Json;
  if (typeof v === "number") { if (!Number.isFinite(v)) throw new Error(`${where}: ${v} is not a finite number`); return v; }
  if (typeof v !== "object") throw new Error(`${where}: a ${typeof v} is not JSON`);
  if (seen.has(v)) throw new Error(`${where}: a cycle is not JSON`);
  seen.add(v);
  let out: Json;
  if (Array.isArray(v)) {
    const a: Json[] = [];
    for (let i = 0; i < v.length; i++) { if (!(i in v)) throw new Error(`${where}[${i}]: a hole is not JSON`); a.push(copyIn(v[i], `${where}[${i}]`, seen)); }
    out = a;
  } else if (!isPlain(v)) throw new Error(`${where}: a ${Object.prototype.toString.call(v)} is not a plain object`);
  else {
    const o: Record<string, Json> = {};
    for (const k of Object.keys(v)) Object.defineProperty(o, k, { value: copyIn((v as Record<string, unknown>)[k], `${where}.${k}`, seen), enumerable: true, writable: true, configurable: true });
    out = o;
  }
  seen.delete(v);
  return Object.freeze(out) as Json;
}
const approxBytes = (v: Val): number => (v === undefined ? 8 : JSON.stringify(v).length * 2 + 16);

export class JsonStore implements WorkpieceComponent<Map<string, Val>> {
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
  private readonly _onPut: ((key: string, before: Json | undefined, after: Json | undefined) => void) | null;
  private _inPut = false;

  /** view = 这一整个组件是看法（没写就是内容）。
   *  onPut：每一下真的换值之后叫（写、回到记号、对调、打开时放进来），交名字、之前的值、之后的值（undefined = 没有）。
   *  同一个对象换同一个对象不叫。同步叫；它里面写这个 JsonStore = 抛。它抛 = 原样抛出去（那一下已经换了）。 */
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

  /** 打开文件时放进去：不是一步，不进历史。有一步开着、或者这个名字已经有了 = 抛。 */
  load(key: string, value: Json): void {
    if (this._wp.open) throw new Error(`json ${this.name}: load ${key} while a step is open`);
    if (this._cur.has(key)) throw new Error(`json ${this.name}: load ${key}: already there`);
    const v = checkFreeze(value, `json ${this.name}.${key}`, new Set());
    this._cur.set(key, v);
    this._told(key, undefined, v);
  }

  /** 整份换。undefined = 拿掉。 */
  set(pass: WritePass, key: string, value: Json | undefined): void {
    const v = value === undefined ? undefined : checkFreeze(value, `json ${this.name}.${key}`, new Set());
    this._write(pass, key, v, `json ${this.name} set ${key}`);
  }

  /** 只换里面一小块。path = 一路的键和下标。 */
  setIn(pass: WritePass, key: string, path: readonly (string | number)[], value: Json | undefined): void {
    if (!path.length) { this.set(pass, key, value); return; }
    const where = `json ${this.name}.${key}`;
    const root = this._cur.get(key);
    if (root === undefined) throw new Error(`${where}: setIn on a key that is not there`);
    const v = value === undefined ? undefined : checkFreeze(value, `${where}/${path.join("/")}`, new Set());
    const next = rebuild(root, path, 0, v, where);
    this._write(pass, key, next, `json ${this.name} setIn ${key}`);
  }

  private _write(pass: WritePass, key: string, next: Val, what: string): void {
    if (this._inPut) throw new Error(`${what}: writing inside onPut is not allowed`);
    this._wp.beforeWrite(this, pass, !this._view, what);
    if (!this._seg.has(key)) { this._seg.add(key); this._log.push({ key, prev: this._cur.get(key) }); }
    this._put(key, next);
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
    while (this._log.length > to) { const { key, prev } = this._log.pop()!; this._put(key, prev); }
    this._marks.length = k;
    this._seg = new Set();   // 回到第 k 个记号之后，第 k 段是空的
  }
  seal(): { readonly rec: Map<string, Val>; readonly content: boolean } | null {
    const rec = new Map<string, Val>();
    for (const [key, before] of this._stepBase()) if (!sameJson(before, this._cur.get(key))) rec.set(key, before);
    this._log = []; this._marks = []; this._seg = new Set();
    return rec.size ? { rec, content: !this._view } : null;
  }
  swap(rec: Map<string, Val>): Map<string, Val> {
    const back = new Map<string, Val>();
    for (const [key, v] of rec) { back.set(key, this._cur.get(key)); this._put(key, v); }
    return back;
  }
  bytes(rec: Map<string, Val>): number {
    let n = 64;
    for (const [key, v] of rec) n += key.length * 2 + 32 + approxBytes(v);
    return n;
  }
  dispose(_rec: Map<string, Val>): void { /* 记录里只有冻住的值，没有要还的东西 */ }
  changes(since: "step" | "publish"): JsonChanges | null {
    const base = since === "step" ? this._stepBase() : this._pub;
    const changed: JsonChange[] = [];
    for (const [key, before] of base) { const after = this._cur.get(key); if (!sameJson(before, after)) changed.push({ key, before, after }); }
    if (since === "publish") this._pub = new Map();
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
    if (typeof seg !== "number" || !Number.isInteger(seg) || seg < 0) throw new Error(`${at}: an array needs a non-negative integer index, got ${JSON.stringify(seg)}`);
    if (last) {
      if (v === undefined) throw new Error(`${at}: cannot take an item out of an array`);
      if (seg > arr.length) throw new Error(`${at}: index ${seg} is past the end (${arr.length})`);
      if (seg < arr.length && sameJson(arr[seg], v)) return node;
      const out = arr.slice(); out[seg] = v; return Object.freeze(out);
    }
    if (seg >= arr.length) throw new Error(`${at}: index ${seg} is past the end (${arr.length})`);
    const child = rebuild(arr[seg], path, i + 1, v, where);
    if (child === arr[seg]) return node;
    const out = arr.slice(); out[seg] = child; return Object.freeze(out);
  }
  const obj = node as { readonly [k: string]: Json };
  if (typeof seg !== "string") throw new Error(`${at}: an object needs a string key, got ${JSON.stringify(seg)}`);
  const has = Object.prototype.hasOwnProperty.call(obj, seg);
  if (last) {
    if (v === undefined) {
      if (!has) return node;
      const out: Record<string, Json> = { ...obj }; delete out[seg]; return Object.freeze(out);
    }
    if (has && sameJson(obj[seg], v)) return node;
    return Object.freeze({ ...obj, [seg]: v });
  }
  if (!has) throw new Error(`${at}: key ${seg} is not there`);
  const child = rebuild(obj[seg], path, i + 1, v, where);
  if (child === obj[seg]) return node;
  return Object.freeze({ ...obj, [seg]: child });
}
