// lib/undo/arrays.ts —— 稠密数组组件：按表、按列、定宽（大刀第一刀第 3 节「稠密数组」）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，大刀第一刀）。
// 类型和进门查数照老的 lib/undo-tables/decl.ts 那张表搬过来（不是 import）：f64 有限、i32 / u8 范围、bool 0 或 1；宽度上限同老的。
// 状态 = 每张表：活着哪几行（end = 最大的活行 + 1，是活行算出来的）、有哪些列（按对象认：删了又加回一个同名的 = 新的列）、每一格的数。
// 账：
//   · 写的日志（回到记号用）：每一下记反过来怎么做；加行记被填掉的洞原来的原始值，所以取消之后连死行里的数都回到原样。
//   · 两份底账（这一步的开头 / 上一次发布）：每样东西第一次被动之前的值（表对象、列对象、活不活、一格的原始值）。
//   · 落定封的记录 = 和开头比真不一样的那几样；活不活换了的行，它在每一列的数都抄进记录（以后被别的死行操作盖掉也还原得回来）。
// 死掉的行里的值没有意义：比、报都不看；记录里还是带着，好让对调能原样来回。
// 本文件只 import core.ts。

import type { WorkpieceComponent, Workpiece, WritePass } from "./core.ts";

/** optional 的列：「没有」的格里的数永远是 0（打开成「有」之后是 0，直到有人写；set 写 = 同时变成「有」）。 */
export interface ColumnSpec {
  readonly name: string;
  readonly type: "f64" | "i32" | "u8" | "bool";
  readonly width?: number;       // 一行几个数，默认 1
  readonly optional?: boolean;   // 带「有没有」
  readonly view?: boolean;       // 这一列是看法（没写就是内容）
}
export interface ReadonlyNumbers { readonly length: number; readonly [i: number]: number }
export interface ColumnInit { readonly spec: ColumnSpec; readonly data: ArrayLike<number>; readonly has?: ArrayLike<number> }
export interface TableChanges {
  readonly content: boolean;
  readonly rows: Int32Array; readonly added: Int32Array; readonly removed: Int32Array;
  readonly columns: readonly string[]; readonly columnsAdded: readonly string[]; readonly columnsRemoved: readonly string[];
}
export interface ArraysChanges {
  readonly content: boolean;
  readonly tables: ReadonlyMap<string, TableChanges>;
  readonly tablesAdded: readonly string[]; readonly tablesRemoved: readonly string[];
}

type Typed = Float64Array | Int32Array | Uint8Array;
const TYPES = {
  f64: { make: (n: number): Typed => new Float64Array(n), maxWidth: 64, problem: (x: number) => (Number.isFinite(x) ? null : `${x} is not a finite number`) },
  i32: { make: (n: number): Typed => new Int32Array(n), maxWidth: 64, problem: (x: number) => (!Number.isInteger(x) ? `${x} is not an integer` : x >= -2147483648 && x <= 2147483647 ? null : `${x} is out of i32 range`) },
  u8: { make: (n: number): Typed => new Uint8Array(n), maxWidth: 65536, problem: (x: number) => (!Number.isInteger(x) ? `${x} is not an integer` : x >= 0 && x <= 255 ? null : `${x} is out of u8 range`) },
  bool: { make: (n: number): Typed => new Uint8Array(n), maxWidth: 1, problem: (x: number) => (x === 0 || x === 1 ? null : `${x} is not 0 or 1 (bool)`) },
} as const;

interface Col { readonly spec: ColumnSpec; readonly w: number; data: Typed; has: Uint8Array | null; readonly tab: Tab }

function checkSpec(s: ColumnSpec, where: string): ColumnSpec {
  if (!s || typeof s.name !== "string" || !s.name) throw new Error(`${where}: a column needs a name`);
  const t = TYPES[s.type as keyof typeof TYPES];
  if (!t || !Object.prototype.hasOwnProperty.call(TYPES, s.type)) throw new Error(`${where}: unknown column type ${JSON.stringify(s.type)}`);
  const w = s.width ?? 1;
  if (!Number.isInteger(w) || w < 1 || w > t.maxWidth) throw new Error(`${where}: width ${w} is not 1..${t.maxWidth} for ${s.type}`);
  const out: ColumnSpec = { name: s.name, type: s.type, ...(s.width !== undefined ? { width: w } : {}), ...(s.optional ? { optional: true } : {}), ...(s.view ? { view: true } : {}) };
  return Object.freeze(out);
}
function checkValues(spec: ColumnSpec, vals: ArrayLike<number>, n: number, where: string): void {
  if (vals.length !== n) throw new Error(`${where}: ${vals.length} values, expected ${n}`);
  const p = TYPES[spec.type].problem;
  for (let i = 0; i < n; i++) { const why = p(vals[i]); if (why) throw new Error(`${where}: [${i}] ${why}`); }
}
function checkBits(vals: ArrayLike<number>, n: number, where: string): void {
  if (vals.length !== n) throw new Error(`${where}: ${vals.length} has-flags, expected ${n}`);
  for (let i = 0; i < n; i++) if (vals[i] !== 0 && vals[i] !== 1) throw new Error(`${where}: has [${i}] = ${vals[i]} is not 0 or 1`);
}

/** 两份底账之一：每样东西第一次被动之前的值。 */
class Base {
  tables = new Map<string, Tab | undefined>();
  tableOrder: string[] | null = null;
  alive = new Map<Tab, Map<number, number>>();
  cols = new Map<Tab, Map<string, Col | undefined>>();
  colOrder = new Map<Tab, string[]>();
  /** 一格的原始值：width 个数 + 最后一个是 has（不带 has 的列记 1）。 */
  cells = new Map<Col, Map<number, Float64Array>>();
  empty(): boolean { return !this.tables.size && !this.tableOrder && !this.alive.size && !this.cols.size && !this.colOrder.size && !this.cells.size; }
}

type LogEntry =
  | { t: "cells"; col: Col; rows: Int32Array; prev: Float64Array }
  | { t: "addRows"; tab: Tab; rows: number[]; prev: { col: Col; vals: Float64Array }[] }
  | { t: "removeRows"; tab: Tab; rows: Int32Array }
  | { t: "addCol"; tab: Tab; col: Col }
  | { t: "removeCol"; tab: Tab; col: Col; order: string[] }
  | { t: "addTable"; name: string; tab: Tab }
  | { t: "removeTable"; name: string; tab: Tab; order: string[] };

interface Rec {
  tables: { name: string; tab: Tab | undefined }[];
  tableOrder: string[] | null;
  per: { tab: Tab; cols: { name: string; col: Col | undefined }[]; colOrder: string[] | null; cells: { col: Col; rows: Int32Array; vals: Float64Array }[]; alive: { rows: Int32Array; bits: Uint8Array } | null }[];
}

export class Arrays implements WorkpieceComponent<Rec> {
  readonly name: string;
  /** @internal */ readonly _wp: Workpiece;
  /** @internal */ _tables = new Map<string, Tab>();
  private _log: LogEntry[] = [];
  private _marks: number[] = [];
  private _step = new Base();
  private _pub = new Base();

  constructor(wp: Workpiece, name: string) { this.name = name; this._wp = wp; wp.attach(this); }

  names(): readonly string[] { return [...this._tables.keys()]; }
  table(name: string): ArrayTable | undefined { return this._tables.get(name); }

  /** 打开文件时放进去：不是一步，不进历史。 */
  loadTable(name: string, rows: number, columns: readonly ColumnInit[]): void {
    if (this._wp.open) throw new Error(`arrays ${this.name}: loadTable ${name} while a step is open`);
    if (this._tables.has(name)) throw new Error(`arrays ${this.name}: table ${name} is already there`);
    this._tables.set(name, this._build(name, rows, columns));
  }
  /** 一步里整张进来。 */
  addTable(pass: WritePass, name: string, rows: number, columns: readonly ColumnInit[]): void {
    if (typeof name !== "string" || !name) throw new Error(`arrays ${this.name}: a table needs a name`);
    if (this._tables.has(name)) throw new Error(`arrays ${this.name}: table ${name} is already there`);
    const tab = this._build(name, rows, columns);
    this._wp.beforeWrite(this, pass, true, `arrays ${this.name} addTable ${name}`);
    this._log.push({ t: "addTable", name, tab });
    this._setTable(name, tab, null);
  }
  /** 一步里整张拿掉。 */
  removeTable(pass: WritePass, name: string): void {
    const tab = this._tables.get(name);
    if (!tab) throw new Error(`arrays ${this.name}: no table ${name}`);
    this._wp.beforeWrite(this, pass, true, `arrays ${this.name} removeTable ${name}`);
    this._log.push({ t: "removeTable", name, tab, order: this.names().slice() });
    this._setTable(name, undefined, null);
  }

  private _build(name: string, rows: number, columns: readonly ColumnInit[]): Tab {
    const where = `arrays ${this.name}.${name}`;
    if (typeof name !== "string" || !name) throw new Error(`arrays ${this.name}: a table needs a name`);
    if (!Number.isInteger(rows) || rows < 0) throw new Error(`${where}: rows ${rows} is not a non-negative integer`);
    const tab = new Tab(this, name, rows);
    const seen = new Set<string>();
    for (const c of columns) {
      const spec = checkSpec(c.spec, where);
      if (seen.has(spec.name)) throw new Error(`${where}: column ${spec.name} twice`);
      seen.add(spec.name);
      const w = spec.width ?? 1;
      checkValues(spec, c.data, rows * w, `${where}.${spec.name}`);
      if (c.has !== undefined) {
        if (!spec.optional) throw new Error(`${where}.${spec.name}: has given for a column that is not optional`);
        checkBits(c.has, rows, `${where}.${spec.name}`);
        // 「没有」的格里的数永远是 0
        for (let r = 0; r < rows; r++) if (!c.has[r]) for (let j = 0; j < w; j++) if (c.data[r * w + j] !== 0) throw new Error(`${where}.${spec.name}: row ${r} is marked none but holds ${c.data[r * w + j]} (a none cell must be 0)`);
      }
      tab._cols.set(spec.name, tab._makeCol(spec, c.data, spec.optional ? (c.has ?? null) : null, spec.optional === true));
    }
    return tab;
  }

  // —— 底下的几样改动：先记两份底账，再改 ——
  /** @internal */ _noteTable(name: string): void { for (const b of this._bases()) if (!b.tables.has(name)) b.tables.set(name, this._tables.get(name)); }
  /** @internal */ _noteTableOrder(): void { for (const b of this._bases()) if (!b.tableOrder) b.tableOrder = this.names().slice(); }
  /** @internal */ _noteAlive(tab: Tab, row: number): void {
    for (const b of this._bases()) { let m = b.alive.get(tab); if (!m) b.alive.set(tab, (m = new Map())); if (!m.has(row)) m.set(row, tab._alive[row] ?? 0); }
  }
  /** @internal */ _noteCol(tab: Tab, name: string): void {
    for (const b of this._bases()) {
      let m = b.cols.get(tab); if (!m) b.cols.set(tab, (m = new Map())); if (!m.has(name)) m.set(name, tab._cols.get(name));
      if (!b.colOrder.has(tab)) b.colOrder.set(tab, [...tab._cols.keys()]);
    }
  }
  /** @internal */ _noteCell(col: Col, row: number): void {
    for (const b of this._bases()) { let m = b.cells.get(col); if (!m) b.cells.set(col, (m = new Map())); if (!m.has(row)) m.set(row, rawCell(col, row)); }
  }
  private _bases(): Base[] { return this._wp.open ? [this._step, this._pub] : [this._pub]; }

  private _setTable(name: string, tab: Tab | undefined, order: string[] | null): void {
    this._noteTable(name); this._noteTableOrder();
    if (tab) this._tables.set(name, tab); else this._tables.delete(name);
    if (order) this._reorderTables(order);
  }
  private _reorderTables(order: readonly string[]): void {
    const m = new Map<string, Tab>();
    for (const n of order) { const t = this._tables.get(n); if (t) m.set(n, t); }
    for (const [n, t] of this._tables) if (!m.has(n)) m.set(n, t);
    this._tables = m;
  }

  /** @internal 一下写进日志。 */
  _logPush(e: LogEntry): void { this._log.push(e); }

  markRefusal(): string | null { return null; }
  mark(): void { this._marks.push(this._log.length); }
  rewindTo(k: number): void {
    const to = k === 0 ? 0 : this._marks[k - 1];
    if (to === undefined) throw new Error(`arrays ${this.name}: no mark ${k}`);
    while (this._log.length > to) this._undoOne(this._log.pop()!);
    this._marks.length = k;
  }
  private _undoOne(e: LogEntry): void {
    switch (e.t) {
      case "cells": for (let i = e.rows.length - 1; i >= 0; i--) writeRaw(this, e.col, e.rows[i], e.prev, i * (e.col.w + 1)); return;
      case "addRows": {
        for (const r of e.rows) e.tab._setAlive(r, 0);
        for (const { col, vals } of e.prev) e.rows.forEach((r, i) => writeRaw(this, col, r, vals, i * (col.w + 1)));
        return;
      }
      case "removeRows": for (const r of e.rows) e.tab._setAlive(r, 1); return;
      case "addCol": e.tab._putCol(e.col.spec.name, undefined, null); return;
      case "removeCol": e.tab._putCol(e.col.spec.name, e.col, e.order); return;
      case "addTable": this._setTable(e.name, undefined, null); return;
      case "removeTable": this._setTable(e.name, e.tab, e.order); return;
    }
  }

  seal(): { readonly rec: Rec; readonly content: boolean } | null {
    const base = this._step;
    const ch = diff(this, base);
    const rec = ch ? buildRec(this, base) : null;
    this._log = []; this._marks = []; this._step = new Base();
    return rec && ch ? { rec, content: ch.content } : null;
  }
  swap(rec: Rec): Rec {
    const back: Rec = { tables: [], tableOrder: rec.tableOrder ? this.names().slice() : null, per: [] };
    for (const { name } of rec.tables) back.tables.push({ name, tab: this._tables.get(name) });
    for (const p of rec.per) {
      const bp: Rec["per"][number] = { tab: p.tab, cols: p.cols.map(({ name }) => ({ name, col: p.tab._cols.get(name) })), colOrder: p.colOrder ? [...p.tab._cols.keys()] : null, cells: [], alive: null };
      back.per.push(bp);
    }
    for (const { name, tab } of rec.tables) this._setTable(name, tab, null);
    if (rec.tableOrder) { this._noteTableOrder(); this._reorderTables(rec.tableOrder); }
    rec.per.forEach((p, k) => {
      const bp = back.per[k];
      for (const { name, col } of p.cols) p.tab._putCol(name, col, null);
      if (p.colOrder) p.tab._reorderCols(p.colOrder);
      for (const c of p.cells) {
        const n = c.col.w + 1, cur = new Float64Array(c.rows.length * n);
        c.rows.forEach((r, i) => { cur.set(rawCell(c.col, r), i * n); writeRaw(this, c.col, r, c.vals, i * n); });
        bp.cells.push({ col: c.col, rows: c.rows, vals: cur });
      }
      if (p.alive) {
        const cur = new Uint8Array(p.alive.rows.length);
        p.alive.rows.forEach((r, i) => { cur[i] = p.tab._alive[r] ?? 0; p.tab._setAlive(r, p.alive!.bits[i]); });
        bp.alive = { rows: p.alive.rows, bits: cur };
      }
    });
    return back;
  }
  bytes(rec: Rec): number {
    let n = 64;
    for (const t of rec.tables) n += 32 + (t.tab ? t.tab._bytes() : 0);
    for (const p of rec.per) {
      n += 48;
      for (const c of p.cols) n += 32 + (c.col ? c.col.data.byteLength + (c.col.has?.byteLength ?? 0) : 0);
      for (const c of p.cells) n += c.rows.byteLength + c.vals.byteLength + 16;
      if (p.alive) n += p.alive.rows.byteLength + p.alive.bits.byteLength;
    }
    return n;
  }
  dispose(_rec: Rec): void { /* 记录里只有数组和对象的引用，交给垃圾回收 */ }
  changes(since: "step" | "publish"): ArraysChanges | null {
    const base = since === "step" ? this._step : this._pub;
    const ch = diff(this, base);
    if (since === "publish") this._pub = new Base();
    return ch;
  }
}

function rawCell(col: Col, row: number): Float64Array {
  const out = new Float64Array(col.w + 1);
  for (let j = 0; j < col.w; j++) out[j] = col.data[row * col.w + j];
  out[col.w] = col.has ? col.has[row] : 1;
  return out;
}
function writeRaw(a: Arrays, col: Col, row: number, src: ArrayLike<number>, off: number): void {
  a._noteCell(col, row);
  col.tab._fit(row + 1, col);
  for (let j = 0; j < col.w; j++) col.data[row * col.w + j] = src[off + j];
  if (col.has) col.has[row] = src[off + col.w];
}
/** 一格前后：有没有不一样；两边都是「没有」= 一样。 */
function cellDiffers(before: Float64Array, col: Col, row: number): boolean {
  const w = col.w, hb = before[w], hn = col.has ? col.has[row] : 1;
  if (hb === 0 && hn === 0) return false;
  if (hb !== hn) return true;
  for (let j = 0; j < w; j++) if (before[j] !== col.data[row * w + j]) return true;
  return false;
}

const byName = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
/** 底账和现在比：真不一样的地方。没有 = null。 */
function diff(a: Arrays, base: Base): ArraysChanges | null {
  if (base.empty()) return null;
  const tablesAdded: string[] = [], tablesRemoved: string[] = [];
  const tables = new Map<string, TableChanges>();
  let content = false;
  for (const [name, before] of base.tables) {
    const now = a._tables.get(name);
    if (before === now) continue;
    if (before) tablesRemoved.push(name);
    if (now) tablesAdded.push(name);
    content = true;
  }
  const touched = new Set<Tab>([...base.alive.keys(), ...base.cols.keys(), ...[...base.cells.keys()].map((c) => c.tab)]);
  for (const tab of touched) {
    if (a._tables.get(tab.name) !== tab) continue;
    const bt = base.tables.get(tab.name);
    if (base.tables.has(tab.name) && bt !== tab) continue;   // 整张换过的不进 tables
    const added: number[] = [], removed: number[] = [];
    for (const [r, b] of base.alive.get(tab) ?? []) { const n = tab._alive[r] ?? 0; if (b && !n) removed.push(r); else if (!b && n) added.push(r); }
    const colsAdded: string[] = [], colsRemoved: string[] = [];
    let tc = added.length > 0 || removed.length > 0;
    const cb = base.cols.get(tab);
    for (const [name, before] of cb ?? []) {
      const now = tab._cols.get(name);
      if (before === now) continue;
      if (before) { colsRemoved.push(name); if (!before.spec.view) tc = true; }
      if (now) { colsAdded.push(name); if (!now.spec.view) tc = true; }
    }
    const rows = new Set<number>(), cols = new Set<string>();
    for (const col of tab._cols.values()) {
      if (cb?.has(col.spec.name) && cb.get(col.spec.name) !== col) continue;
      const m = base.cells.get(col);
      if (!m) continue;
      for (const [r, before] of m) {
        const wasAlive = base.alive.get(tab)?.get(r) ?? tab._alive[r] ?? 0;
        if (!wasAlive || !tab._alive[r]) continue;
        if (cellDiffers(before, col, r)) { rows.add(r); cols.add(col.spec.name); if (!col.spec.view) tc = true; }
      }
    }
    if (!added.length && !removed.length && !colsAdded.length && !colsRemoved.length && !rows.size) continue;
    const i32 = (xs: Iterable<number>) => Int32Array.from([...xs].sort((x, y) => x - y));
    tables.set(tab.name, Object.freeze({ content: tc, rows: i32(rows), added: i32(added), removed: i32(removed), columns: Object.freeze([...cols].sort(byName)), columnsAdded: Object.freeze(colsAdded.sort(byName)), columnsRemoved: Object.freeze(colsRemoved.sort(byName)) }));
    if (tc) content = true;
  }
  if (!tables.size && !tablesAdded.length && !tablesRemoved.length) return null;
  return Object.freeze({ content, tables, tablesAdded: Object.freeze(tablesAdded.sort(byName)), tablesRemoved: Object.freeze(tablesRemoved.sort(byName)) });
}

/** 落定的记录：和开头比真不一样的那几样，存「开头那一边」。 */
function buildRec(a: Arrays, base: Base): Rec {
  const rec: Rec = { tables: [], tableOrder: null, per: [] };
  for (const [name, before] of base.tables) if (before !== a._tables.get(name)) rec.tables.push({ name, tab: before });
  if (base.tableOrder && base.tableOrder.join("\u0000") !== a.names().join("\u0000")) rec.tableOrder = base.tableOrder;
  // 每张碰过的表都比（连这一步里被拿掉、被换掉的表也比：它的对象以后可能被对调接回来，接回来时要是开头的样子）
  const touched = new Set<Tab>([...base.alive.keys(), ...base.cols.keys(), ...[...base.cells.keys()].map((c) => c.tab)]);
  for (const tab of touched) {
    const cb = base.cols.get(tab);
    const cols = [...(cb ?? [])].filter(([n, c]) => c !== tab._cols.get(n)).map(([name, col]) => ({ name, col }));
    const ob = base.colOrder.get(tab);
    const colOrder = ob && ob.join("\u0000") !== [...tab._cols.keys()].join("\u0000") ? ob : null;
    const flips: number[] = [], bits: number[] = [], flipSet = new Set<number>();
    for (const [r, b] of base.alive.get(tab) ?? []) if (b !== (tab._alive[r] ?? 0)) { flips.push(r); bits.push(b); flipSet.add(r); }
    const cells: Rec["per"][number]["cells"] = [];
    // 同样连被拿掉、被换掉的列也比
    const colsHere = new Set<Col>([...tab._cols.values(), ...[...base.cells.keys()].filter((c) => c.tab === tab)]);
    for (const col of colsHere) {
      const attached = tab._cols.get(col.spec.name) === col;
      const m = base.cells.get(col);
      const rows: number[] = [], vals: number[] = [];
      const take = (r: number, v: ArrayLike<number>) => { rows.push(r); for (let j = 0; j <= col.w; j++) vals.push(v[j]); };
      const seen = new Set<number>();
      for (const [r, before] of m ?? []) {
        const wasAlive = base.alive.get(tab)?.get(r) ?? tab._alive[r] ?? 0;
        if (!wasAlive && !tab._alive[r]) continue;
        const now = rawCell(col, r);
        if ((attached && flipSet.has(r)) || before.some((x, j) => x !== now[j])) { take(r, before); seen.add(r); }
      }
      // 活不活换了的行：现在挂着的每一列都抄进记录
      if (attached) for (const r of flips) if (!seen.has(r)) take(r, rawCell(col, r));
      if (rows.length) cells.push({ col, rows: Int32Array.from(rows), vals: Float64Array.from(vals) });
    }
    if (!cols.length && !colOrder && !cells.length && !flips.length) continue;
    rec.per.push({ tab, cols, colOrder, cells, alive: flips.length ? { rows: Int32Array.from(flips), bits: Uint8Array.from(bits) } : null });
  }
  return rec;
}

export interface ArrayTable {
  readonly name: string;
  readonly end: number;
  readonly count: number;
  alive(row: number): boolean;
  columns(): readonly ColumnSpec[];
  column(name: string): ReadonlyNumbers;
  has(name: string): ReadonlyNumbers | null;
  addRows(pass: WritePass, count: number): number[];
  removeRows(pass: WritePass, rows: ArrayLike<number>): void;
  set(pass: WritePass, column: string, rows: ArrayLike<number>, values: ArrayLike<number>): void;
  setHas(pass: WritePass, column: string, rows: ArrayLike<number>, has: boolean): void;
  addColumn(pass: WritePass, spec: ColumnSpec, data?: ArrayLike<number>): void;
  removeColumn(pass: WritePass, name: string): void;
}

class Tab implements ArrayTable {
  readonly name: string;
  private readonly _a: Arrays;
  /** @internal */ _alive: Uint8Array;
  /** @internal */ _cols = new Map<string, Col>();
  private _cap: number;
  private _end: number;
  private _count: number;
  /** 比它小的行全活着（找洞从这里起）。删行时往下拉，加行填完洞往上推。 */
  private _lo: number;
  /** @internal 测试用：加行时一共看过几行。 */ _looked = 0;
  constructor(a: Arrays, name: string, rows: number) {
    this._a = a; this.name = name; this._cap = Math.max(4, rows);
    this._alive = new Uint8Array(this._cap); this._alive.fill(1, 0, rows);
    this._end = rows; this._count = rows; this._lo = rows;
  }
  get end(): number { return this._end; }
  get count(): number { return this._count; }
  alive(row: number): boolean { return this._alive[row] === 1 && row < this._end; }
  columns(): readonly ColumnSpec[] { return [...this._cols.values()].map((c) => c.spec); }
  column(name: string): ReadonlyNumbers { const c = this._col(name); return c.data.subarray(0, this._end * c.w); }
  has(name: string): ReadonlyNumbers | null { const c = this._col(name); return c.has ? c.has.subarray(0, this._end) : null; }

  private _col(name: string): Col { const c = this._cols.get(name); if (!c) throw new Error(`arrays ${this._a.name}.${this.name}: no column ${name}`); return c; }
  private _live(what: string): void { if (this._a._tables.get(this.name) !== this) throw new Error(`arrays ${this._a.name}.${this.name}: ${what} on a table that has been taken out of arrays ${this._a.name}`); }
  private _gate(pass: WritePass, content: boolean, what: string): void { this._a._wp.beforeWrite(this._a, pass, content, `arrays ${this._a.name}.${this.name} ${what}`); }
  private _rowsOk(rows: ArrayLike<number>, what: string, distinct: boolean): Int32Array {
    const out = new Int32Array(rows.length), seen = distinct ? new Set<number>() : null;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!Number.isInteger(r) || !this.alive(r)) throw new Error(`arrays ${this._a.name}.${this.name} ${what}: row ${r} is not alive`);
      if (seen) { if (seen.has(r)) throw new Error(`arrays ${this._a.name}.${this.name} ${what}: row ${r} twice`); seen.add(r); }
      out[i] = r;
    }
    return out;
  }

  /** 行号在一次打开里稳定：删掉留洞，新行先填洞（最小的先）。新行各格是 0（optional 的是「没有」）。 */
  addRows(pass: WritePass, count: number): number[] {
    this._live("addRows");
    if (!Number.isInteger(count) || count < 0) throw new Error(`arrays ${this._a.name}.${this.name} addRows: ${count} is not a non-negative integer`);
    this._gate(pass, true, "addRows");
    // 代价只随要加的行数和要填的洞之间的距离涨：洞的个数 = end − count，没有洞一行都不看
    const rows: number[] = [];
    let holes = this._end - this._count, r = this._lo;
    while (holes > 0 && rows.length < count && r < this._end) { this._looked++; if (!this._alive[r]) { rows.push(r); holes--; } r++; }
    const lo = r;
    for (let x = this._end; rows.length < count; x++) rows.push(x);
    if (!rows.length) return [];
    this._fit(rows[rows.length - 1] + 1);
    const prev = [...this._cols.values()].map((col) => { const n = col.w + 1, vals = new Float64Array(rows.length * n); rows.forEach((r, i) => vals.set(rawCell(col, r), i * n)); return { col, vals }; });
    this._a._logPush({ t: "addRows", tab: this, rows, prev });
    for (const col of this._cols.values()) { const z = new Float64Array(col.w + 1); for (const r of rows) writeRaw(this._a, col, r, z, 0); }
    for (const x of rows) this._setAlive(x, 1);
    this._lo = Math.max(this._lo, lo);
    return rows;
  }
  removeRows(pass: WritePass, rows: ArrayLike<number>): void {
    this._live("removeRows");
    const rs = this._rowsOk(rows, "removeRows", true);
    this._gate(pass, true, "removeRows");
    if (!rs.length) return;
    this._a._logPush({ t: "removeRows", tab: this, rows: rs });
    for (const r of rs) this._setAlive(r, 0);
  }
  set(pass: WritePass, column: string, rows: ArrayLike<number>, values: ArrayLike<number>): void {
    this._live("set");
    const col = this._col(column), rs = this._rowsOk(rows, `set ${column}`, false);
    checkValues(col.spec, values, rs.length * col.w, `arrays ${this._a.name}.${this.name}.${column}`);
    this._gate(pass, !col.spec.view, `set ${column}`);
    this._writeCells(col, rs, (i, buf) => { for (let j = 0; j < col.w; j++) buf[j] = values[i * col.w + j]; buf[col.w] = 1; });
  }
  setHas(pass: WritePass, column: string, rows: ArrayLike<number>, has: boolean): void {
    this._live("setHas");
    const col = this._col(column);
    if (!col.has) throw new Error(`arrays ${this._a.name}.${this.name}: column ${column} is not optional`);
    const rs = this._rowsOk(rows, `setHas ${column}`, false);
    this._gate(pass, !col.spec.view, `setHas ${column}`);
    // 「没有」的格里的数永远是 0：关掉 = 清成 0；打开 = 原来是「没有」的就是 0，原来是「有」的不动
    this._writeCells(col, rs, (_i, buf, r) => { for (let j = 0; j < col.w; j++) buf[j] = has ? col.data[r * col.w + j] : 0; buf[col.w] = has ? 1 : 0; });
  }
  private _writeCells(col: Col, rs: Int32Array, fill: (i: number, buf: Float64Array, r: number) => void): void {
    if (!rs.length) return;
    const n = col.w + 1, prev = new Float64Array(rs.length * n), buf = new Float64Array(n);
    rs.forEach((r, i) => prev.set(rawCell(col, r), i * n));
    this._a._logPush({ t: "cells", col, rows: rs, prev });
    rs.forEach((r, i) => { fill(i, buf, r); writeRaw(this._a, col, r, buf, 0); });
  }
  addColumn(pass: WritePass, spec: ColumnSpec, data?: ArrayLike<number>): void {
    this._live("addColumn");
    const s = checkSpec(spec, `arrays ${this._a.name}.${this.name}`);
    if (this._cols.has(s.name)) throw new Error(`arrays ${this._a.name}.${this.name}: column ${s.name} is already there`);
    const w = s.width ?? 1;
    if (data !== undefined) checkValues(s, data, this._end * w, `arrays ${this._a.name}.${this.name}.${s.name}`);
    this._gate(pass, !s.view, `addColumn ${s.name}`);
    const col = this._makeCol(s, data ?? new Float64Array(this._end * w), null, data !== undefined);
    this._a._logPush({ t: "addCol", tab: this, col });
    this._putCol(s.name, col, null);
  }
  removeColumn(pass: WritePass, name: string): void {
    this._live("removeColumn");
    const col = this._col(name);
    this._gate(pass, !col.spec.view, `removeColumn ${name}`);
    this._a._logPush({ t: "removeCol", tab: this, col, order: [...this._cols.keys()] });
    this._putCol(name, undefined, null);
  }

  /** @internal 造一列：data 的长度 = end × width；optional 的 has 没给 = hasDefault。 */
  _makeCol(spec: ColumnSpec, data: ArrayLike<number>, has: ArrayLike<number> | null, hasDefault: boolean): Col {
    const w = spec.width ?? 1, arr = TYPES[spec.type].make(this._cap * w);
    for (let i = 0; i < data.length; i++) arr[i] = data[i];
    let h: Uint8Array | null = null;
    if (spec.optional) { h = new Uint8Array(this._cap); if (has) for (let i = 0; i < has.length; i++) h[i] = has[i]; else if (hasDefault) h.fill(1, 0, this._end); }
    return { spec, w, data: arr, has: h, tab: this };
  }
  /** @internal */ _putCol(name: string, col: Col | undefined, order: string[] | null): void {
    this._a._noteCol(this, name);
    if (col) { this._fitCol(col); this._cols.set(name, col); } else this._cols.delete(name);
    if (order) this._reorderCols(order);
  }
  /** @internal */ _reorderCols(order: readonly string[]): void {
    const m = new Map<string, Col>();
    for (const n of order) { const c = this._cols.get(n); if (c) m.set(n, c); }
    for (const [n, c] of this._cols) if (!m.has(n)) m.set(n, c);
    this._cols = m;
  }
  /** @internal */ _setAlive(r: number, bit: number): void {
    if (r < this._cap ? this._alive[r] === bit : bit === 0) return;
    this._a._noteAlive(this, r);
    this._fit(r + 1);
    this._alive[r] = bit;
    if (!bit && r < this._lo) this._lo = r;
    this._count += bit ? 1 : -1;
    if (bit) { if (r >= this._end) this._end = r + 1; }
    else while (this._end > 0 && !this._alive[this._end - 1]) this._end--;
  }
  /** @internal 容量至少 n 行（只长不缩；所有现有的列一起长）。 */
  _fit(n: number, extra?: Col): void {
    if (extra) this._fitCol(extra);
    if (n <= this._cap) return;
    let cap = this._cap; while (cap < n) cap *= 2;
    const al = new Uint8Array(cap); al.set(this._alive); this._alive = al;
    this._cap = cap;
    for (const c of this._cols.values()) this._fitCol(c);
    if (extra) this._fitCol(extra);
  }
  private _fitCol(c: Col): void {
    if (c.data.length >= this._cap * c.w) return;
    const d = TYPES[c.spec.type].make(this._cap * c.w); d.set(c.data); c.data = d;
    if (c.has) { const h = new Uint8Array(this._cap); h.set(c.has); c.has = h; }
  }
  /** @internal */ _bytes(): number { let n = this._alive.byteLength; for (const c of this._cols.values()) n += c.data.byteLength + (c.has?.byteLength ?? 0); return n; }
}
