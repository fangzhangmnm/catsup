// lib/undo/arrays.ts —— 稠密数组组件：按表、按列、定宽（大刀第一刀第 3 节「稠密数组」）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，大刀第一刀）。
// 第五刀之二第 5 节：账本的号每个 Arrays 自己数、快用完换一轮（代数 + 重新盖号）；devChecks 开着时 loadTable 放进来就拍照。edited 2026-11-22 by Claude Opus 5.5（大刀第五刀之二）
// 类型和进门查数照老的 lib/undo-tables/decl.ts 那张表搬过来（不是 import）：f64 有限、i32 / u8 范围、bool 0 或 1；宽度上限同老的。
// 状态 = 每张表：活着哪几行（end = 最大的活行 + 1，是活行算出来的）、有哪些列（按对象认：删了又加回一个同名的 = 新的列）、每一格的数。
// 账：
//   · 写的日志（回到记号用）：每一下记反过来怎么做；加行记被填掉的洞原来的原始值，所以取消之后连死行里的数都回到原样。
//   · 两份底账（这一步的开头 / 上一次发布）：每样东西第一次被动之前的值（表对象、列对象、活不活、一格的原始值）。
//   · 落定封的记录 = 和开头比真不一样的那几样；活不活换了的行，它在每一列的数都抄进记录（以后被别的死行操作盖掉也还原得回来）。
// 死掉的行里的值没有意义：比、报都不看；记录里还是带着，好让对调能原样来回。
// 成批直接改（touch，大刀第四刀第 1 节）：声明的那一下把这些行记进三本账，之后写数组不经过表；
//   第二十五刀第 1 段：声明的行严格递增就不去重；每本账一趟记完（CellBook.noteMany，和一行一行记的结果一样）。edited 2026-11-26 by Claude Opus 5.5
//   写紧一刀：普通的一批写（行号严格递增时）、退回记号放回格子也走 noteMany 一趟记完再整批写（_noteCells 和 _touch 共用）。edited 2026-11-26 by Claude Opus 5.5
//   第二十五刀第 2、3 段：比对和落定攒行号用定长数组、本来有序就不排；交出去的东西不变。edited 2026-11-26 by Claude Opus 5.5
//   立记号、回到记号、发布、落定、取消，这张表加行、加列、删列（和整张拿掉）之后视图失效；
//   落定时照这一步旧值的账查碰过的 f64 格是不是有限的数（那里每一格只有一次，touch 多少次账都不涨）。
// 写之前交给核心的 where（第八刀第 2 节）= ArraysWriteSite：哪张表、哪一列；不是对着一列的写（加表、删表、加行、删行）column = null。
//   对着同一列反复写交同一个对象（列自己带一份），表那一级的也是表自己带一份。edited 2026-11-23 by Claude Opus 5.5（大刀第八刀）
// 账（openCursor，大刀第二十三刀第 1 节）：每本开着的账记「上一次 take 到现在哪张表的哪一列写过」——往两份底账记一笔的每一处都往账上记一笔
//   （一下写、回到记号 / 取消倒回去的每一处、对调记录里的每一处、打开文件放进来的一整张）。不按行记：一下写记一次，不随行数涨。
//   成批直接改的视图：从声明到失效，每一次 take 都报它那一列；失效之后的第一次 take 再报一次。没有账开着 = 一点不多花。
// 行号列（大刀第二十四刀第 1 节）：type "index" + of（这一列的数是哪一种东西的行号；容器不解释 of，原样带着交出来）。存成 32 位整数，
//   一格 = 0..2147483647 的整数；没有拿 −1 当「没有」的约定。容器不查行号指着谁。
//   第二十六刀：行号列必须是 optional 的（空着 = 不指着谁，记在「有没有」里）。edited 2026-11-26 by Claude Opus 5.5
//   不回收：这一步里被删过的行号（不管是不是这一步里才加的），到这一步落定或者取消之前 addRows 不发出去，不够就往后长；
//   回到记号把那一下删撤回了 = 那一行又活了，不算空号；回到记号撤回的加行交回来的号不算「删过」，可以再发（指着它的写都在记号之后，一起撤了）。
//   没有一步开着的放进来不适用。
//   多报的地方（可以多报，不许漏）：加列、删列那一列的名字也进 columns；对调 / 倒回去碰到的列都报，不比是不是真变了。edited 2026-11-25 by Claude Opus 5.5（大刀第二十三刀）
// 表里没有默认数（第二十六刀）：一格要么有人给过值，要么它在 optional 的列里、空着。所以加行时每个不是 optional 的列都要把值一起给，
//   表里有行时加一个不是 optional 的列要带数据，setHas 只许标成「没有」（一格从空着变成有只有 set 写值这一条路）。
//   空着的格里存的数规定是 0、没有意思（比、报、存都不看它）。edited 2026-11-26 by Claude Opus 5.5（大刀第二十六刀）
// 本文件只 import core.ts、show.ts。

import type { WorkpieceComponent, Workpiece, WritePass } from "./core.ts";
import { show } from "./show.ts";

/** optional 的列：「没有」的格里的数永远是 0、没有意思；从「没有」变成「有」只有 set 写值这一条路。 */
export interface ColumnSpec {
  readonly name: string;
  readonly type: "f64" | "i32" | "u8" | "bool" | "index";
  /** 只在 type 是 "index" 时有，而且必须有：这一列的数是哪一种东西的行号。非空的字符串。容器不解释它，原样带着、原样交出来。 */
  readonly of?: string;
  readonly width?: number;       // 一行几个数，默认 1
  readonly optional?: boolean;   // 带「有没有」
}
/** 写之前交给核心的 where：这一下写在哪张表的哪一列。不是对着一列的写 = column 是 null。 */
export interface ArraysWriteSite { readonly table: string; readonly column: string | null }
export interface ReadonlyNumbers { readonly length: number; readonly [i: number]: number }
export interface ColumnInit { readonly spec: ColumnSpec; readonly data: ArrayLike<number>; readonly has?: ArrayLike<number> }
export interface TableChanges {
  readonly rows: Int32Array; readonly added: Int32Array; readonly removed: Int32Array;
  readonly columns: readonly string[]; readonly columnsAdded: readonly string[]; readonly columnsRemoved: readonly string[];
  /** 乙（第五十八刀）：这张表填过洞（或者填洞被放回去）——号整个换过，每一列都当变了。不是内容变了。 */
  readonly packed?: true;
  /** 乙：这几列（行号列）是跟着别的表填洞改的号。不是内容变了。 */
  readonly columnsRenumbered?: readonly string[];
}
/** 成批直接改的视图（ArrayTable.touch 交出来的）。 */
export interface TouchView {
  readonly column: string;
  readonly width: number;
  /** 声明的行：去过重，照给的先后。每次读交回同一个数组，调的人不许改它（表的账不靠这一份）。 */
  readonly rows: Int32Array;
  readonly valid: boolean;
  /** 可以直接写的整列（end × width 个数）。只许写 rows 里的行。失效之后读它 = 抛。 */
  readonly data: Float64Array;
}
/** 账上一张表的那一份（第二十三刀第 1 节）。 */
export interface TableTouched {
  /** 整张加了、拿掉了、换了（打开文件放进来的也算）：true = 整张重新看。 */
  readonly whole: boolean;
  /** 活着的行变了（加行、删行；回到记号 / 对调换了活不活的也算）：true = 每一列都当变了。 */
  readonly rows: boolean;
  /** 列加了、删了（删了又加回一个同名的也算）。 */
  readonly columnsChanged: boolean;
  /** 写过的列的名字：去过重、照字符串排好。 */
  readonly columns: readonly string[];
}
/** 一本账：take 交「上一次 take 到现在」写过的（没有 = null），交完清掉；close 之后不再记。 */
export interface ArraysCursor { take(): ReadonlyMap<string, TableTouched> | null; close(): void }
interface Acc { whole: boolean; rows: boolean; cols: boolean; names: Set<string> }
type CurAcc = Map<string, Acc>;

export interface ArraysChanges {
  readonly tables: ReadonlyMap<string, TableChanges>;
  readonly tablesAdded: readonly string[]; readonly tablesRemoved: readonly string[];
}

type Typed = Float64Array | Int32Array | Uint8Array;
const TYPES = {
  f64: { make: (n: number): Typed => new Float64Array(n), maxWidth: 64, problem: (x: number) => (Number.isFinite(x) ? null : `${x} is not a finite number`) },
  i32: { make: (n: number): Typed => new Int32Array(n), maxWidth: 64, problem: (x: number) => (!Number.isInteger(x) ? `${x} is not an integer` : x >= -2147483648 && x <= 2147483647 ? null : `${x} is out of i32 range`) },
  u8: { make: (n: number): Typed => new Uint8Array(n), maxWidth: 65536, problem: (x: number) => (!Number.isInteger(x) ? `${x} is not an integer` : x >= 0 && x <= 255 ? null : `${x} is out of u8 range`) },
  bool: { make: (n: number): Typed => new Uint8Array(n), maxWidth: 1, problem: (x: number) => (x === 0 || x === 1 ? null : `${x} is not 0 or 1 (bool)`) },
  index: { make: (n: number): Typed => new Int32Array(n), maxWidth: 64, problem: (x: number) => (!Number.isInteger(x) ? `${x} is not an integer` : x >= 0 && x <= 2147483647 ? null : `${x} is not a row number (0..2147483647)`) },
} as const;
/** 每种列一个数占几个字节（rowBytes 查它，不现造数组）。 */
const ELEM_BYTES = { f64: 8, i32: 4, u8: 1, bool: 1, index: 4 } as const satisfies Record<keyof typeof TYPES, number>;

interface Col { readonly spec: ColumnSpec; readonly w: number; data: Typed; has: Uint8Array | null; readonly tab: Tab; /** 写之前交给核心的 where。 */ readonly site: ArraysWriteSite; /** 按行的号，一种账一条（这一步开头的 / 上一次发布以来的 / 回到记号用的）；第一次被碰到时才分配。 */ readonly stamps: Stamps }

function checkSpec(s: ColumnSpec, where: string): ColumnSpec {
  if (!s || typeof s.name !== "string" || !s.name) throw new Error(`${where}: a column needs a name`);
  const t = TYPES[s.type as keyof typeof TYPES];
  if (!t || !Object.prototype.hasOwnProperty.call(TYPES, s.type)) throw new Error(`${where}: unknown column type ${show(s.type)}`);
  const w = s.width ?? 1;
  if (!Number.isInteger(w) || w < 1 || w > t.maxWidth) throw new Error(`${where}: width ${w} is not 1..${t.maxWidth} for ${s.type}`);
  if (s.type === "index") {
    if (typeof s.of !== "string" || !s.of) throw new Error(`${where}: an index column needs of (a non-empty string naming what its numbers are rows of), got ${show(s.of)}`);
    if (s.optional !== true) throw new Error(`${where}: index column ${s.name} must be optional (an empty cell points at nothing; there is no row-number default)`);
  }
  else if (s.of !== undefined) throw new Error(`${where}: of is only for index columns (this one is ${s.type})`);
  const out: ColumnSpec = { name: s.name, type: s.type, ...(s.type === "index" ? { of: s.of } : {}), ...(s.width !== undefined ? { width: w } : {}), ...(s.optional ? { optional: true } : {}) };
  return Object.freeze(out);
}
function checkValues(spec: ColumnSpec, vals: ArrayLike<number>, n: number, where: string): void {
  if (vals.length !== n) throw new Error(`${where}: ${vals.length} values, expected ${n}`);
  // 写紧一刀：数组的种类本来就保证合的整段不查（Int32Array 进 i32、Uint8Array 进 u8）；Float64Array 进 f64 内联查有限
  //   （x - x 只有 NaN / ±Infinity 不是 0，和 Number.isFinite 一样；只对 Float64Array，普通清单里可能夹着别的，照旧一个一个问）。抛的那句话一样。
  if ((spec.type === "i32" && vals instanceof Int32Array) || (spec.type === "u8" && vals instanceof Uint8Array)) return;
  if (spec.type === "f64" && vals instanceof Float64Array) {
    for (let i = 0; i < n; i++) { const x = vals[i]; if (x - x !== 0) throw new Error(`${where}: [${i}] ${x} is not a finite number`); }
    return;
  }
  const p = TYPES[spec.type].problem;
  for (let i = 0; i < n; i++) { const why = p(vals[i]); if (why) throw new Error(`${where}: [${i}] ${why}`); }
}
function checkBits(vals: ArrayLike<number>, n: number, where: string): void {
  if (vals.length !== n) throw new Error(`${where}: ${vals.length} has-flags, expected ${n}`);
  for (let i = 0; i < n; i++) if (vals[i] !== 0 && vals[i] !== 1) throw new Error(`${where}: has [${i}] = ${vals[i]} is not 0 or 1`);
}

// 三本账：这一步开头的（K_STEP）、上一次发布以来的（K_PUB）、回到记号用的（K_SEG，两个记号之间一段一本）。
// 每本账记每格第一次被动之前的值，按列放进整条的数组（行号 Int32Array + 这一列自己类型的旧值 + optional 的「有没有」），
// 不够了成倍长大；「这一格在这本账里记过没有」看这一列按行的号（每本账一个号，换一本新账 = 号加一，不清数组）。
// 活不活的账同样按表一条。账里不为每一格分配对象，不用「行号 → 值」的字典、集合。
// 号是每个 Arrays 自己数的只增整数，记在 32 位的数组里；快用完时换一轮（第五刀之二第 5 节，第 68 条 S2）：
// 代数加一、号从头数，还开着的几本账换新号、把记过的行重新盖上；别的按行的号在下次被碰到时整条清掉（代数对不上 = 作废）。
const K_STEP = 0, K_PUB = 1, K_SEG = 2;
const BOOK_LIMIT = 0x7fffffff;
/** 一样东西（一列、一张表的活不活、位置）按行的号：一种账一条，带着是哪一代的。 */
class Stamps { gen = -1; readonly k: (Int32Array | null)[] = [null, null, null]; }
function stampsFor(s: Stamps, gen: number, kind: number, r: number, cap: number): Int32Array {
  if (s.gen !== gen) { s.k[0] = s.k[1] = s.k[2] = null; s.gen = gen; }
  let st = s.k[kind];
  if (!st || st.length <= r) { const n = new Int32Array(Math.max(r + 1, cap, st ? st.length * 2 : 0)); if (st) n.set(st); s.k[kind] = st = n; }
  return st;
}
/** 只读：代数对不上 = 这一代还没记过。 */
function stampsNow(s: Stamps, gen: number, kind: number): Int32Array | null { return s.gen === gen ? s.k[kind] : null; }
/** 一列在一本账里。 */
class CellBook {
  readonly col: Col; readonly kind: number; id: number;
  n = 0;
  rows = new Int32Array(8);
  vals: Typed;
  has: Uint8Array | null;
  constructor(col: Col, kind: number, id: number) {
    this.col = col; this.kind = kind; this.id = id;
    this.vals = TYPES[col.spec.type].make(8 * col.w);
    this.has = col.has ? new Uint8Array(8) : null;
  }
  /** 这一格在这本账里还没记过 = 记下它现在的值。 */
  note(r: number): void {
    const c = this.col, st = stampsFor(c.stamps, c.tab._gen(), this.kind, r, c.tab._capacity());
    if (st[r] === this.id) return;
    st[r] = this.id;
    if (this.n === this.rows.length) {
      const m = this.n * 2, rows = new Int32Array(m); rows.set(this.rows); this.rows = rows;
      const v = TYPES[c.spec.type].make(m * c.w); v.set(this.vals); this.vals = v;
      if (this.has) { const h = new Uint8Array(m); h.set(this.has); this.has = h; }
    }
    const i = this.n++, w = c.w;
    this.rows[i] = r;
    for (let j = 0; j < w; j++) this.vals[i * w + j] = c.data[r * w + j];
    if (this.has) this.has[i] = c.has![r];
  }
  /** 一批行（不许重复）在这本账里还没记过的记下来（成批直接改那一下用；第二十五刀第 1 段）。和一行一行叫 note 记成一样：
   *  同样的先后、同样的数，号的数组长成一样大，账里的数组长成一样大。号的数组只取一次；先数要记几行、数组一次长够；
   *  连着的一段没记过的行整段抄。 */
  noteMany(rows: Int32Array): void {
    const c = this.col, k = rows.length;
    if (!k) return;
    let maxR = 0;
    for (let i = 0; i < k; i++) if (rows[i] > maxR) maxR = rows[i];
    const st = stampsFor(c.stamps, c.tab._gen(), this.kind, maxR, c.tab._capacity()), id = this.id;
    let fresh = 0;
    for (let i = 0; i < k; i++) if (st[rows[i]] !== id) fresh++;
    if (!fresh) return;
    const need = this.n + fresh, w = c.w;
    let m = this.rows.length;
    while (m < need) m *= 2;
    if (m !== this.rows.length) {
      const rr = new Int32Array(m); rr.set(this.rows); this.rows = rr;
      const v = TYPES[c.spec.type].make(m * w); v.set(this.vals); this.vals = v;
      if (this.has) { const h = new Uint8Array(m); h.set(this.has); this.has = h; }
    }
    const out = this.rows, vals = this.vals, has = this.has, data = c.data, ch = c.has;
    let n = this.n, i = 0;
    while (i < k) {
      const r = rows[i];
      if (st[r] === id) { i++; continue; }
      let j = i + 1;
      while (j < k && rows[j] === rows[j - 1] + 1 && st[rows[j]] !== id) j++;
      const len = j - i;
      for (let x = 0; x < len; x++) { st[r + x] = id; out[n + x] = r + x; }
      vals.set(data.subarray(r * w, (r + len) * w), n * w);
      if (has) has.set(ch!.subarray(r, r + len), n);
      n += len; i = j;
    }
    this.n = n;
  }
  noted(r: number): boolean { const st = stampsNow(this.col.stamps, this.col.tab._gen(), this.kind); return !!st && r < st.length && st[r] === this.id; }
  hasBefore(i: number): number { return this.has ? this.has[i] : 1; }
  /** 换一轮号：换成新号，记过的行重新盖上。 */
  restamp(id: number): void {
    this.id = id;
    const c = this.col, g = c.tab._gen(), cap = c.tab._capacity();
    for (let i = 0; i < this.n; i++) { const r = this.rows[i]; stampsFor(c.stamps, g, this.kind, r, cap)[r] = id; }
  }
}
/** 一张表的活不活在一本账里。 */
class AliveBook {
  readonly tab: Tab; readonly kind: number; id: number;
  n = 0;
  rows = new Int32Array(8);
  bits = new Uint8Array(8);
  constructor(tab: Tab, kind: number, id: number) { this.tab = tab; this.kind = kind; this.id = id; }
  note(r: number): void {
    const t = this.tab, cap = t._capacity(), g = t._gen(), st = stampsFor(t._aliveStamps, g, this.kind, r, cap);
    if (st[r] === this.id) return;
    const pos = stampsFor(t._alivePos, g, this.kind, r, cap);
    st[r] = this.id;
    if (this.n === this.rows.length) {
      const m = this.n * 2, rows = new Int32Array(m); rows.set(this.rows); this.rows = rows;
      const b = new Uint8Array(m); b.set(this.bits); this.bits = b;
    }
    const i = this.n++;
    this.rows[i] = r; this.bits[i] = t._alive[r] ?? 0; pos[r] = i;
  }
  noted(r: number): boolean { const st = stampsNow(this.tab._aliveStamps, this.tab._gen(), this.kind); return !!st && r < st.length && st[r] === this.id; }
  /** 这一行在这本账开头时活不活（没记过 = 现在的）。 */
  before(r: number): number { return this.noted(r) ? this.bits[this.tab._alivePos.k[this.kind]![r]] : (this.tab._alive[r] ?? 0); }
  /** 换一轮号：换成新号，记过的行重新盖上（位置也重新写）。 */
  restamp(id: number): void {
    this.id = id;
    const t = this.tab, g = t._gen(), cap = t._capacity();
    for (let i = 0; i < this.n; i++) { const r = this.rows[i]; stampsFor(t._aliveStamps, g, this.kind, r, cap)[r] = id; stampsFor(t._alivePos, g, this.kind, r, cap)[r] = i; }
  }
}
/** 一本账：每样东西第一次被动之前的值。 */
class Base {
  readonly kind: number; id: number;
  constructor(kind: number, id: number) { this.kind = kind; this.id = id; }
  tables = new Map<string, Tab | undefined>();
  tableOrder: string[] | null = null;
  alive = new Map<Tab, AliveBook>();
  cols = new Map<Tab, Map<string, Col | undefined>>();
  colOrder = new Map<Tab, string[]>();
  cells = new Map<Col, CellBook>();
  noteCell(col: Col, r: number): void { let b = this.cells.get(col); if (!b) this.cells.set(col, (b = new CellBook(col, this.kind, this.id))); b.note(r); }
  /** 一批行（不许重复）：没有行 = 不开这一列的账（和一行一行记一样）。 */
  noteCells(col: Col, rows: Int32Array): void {
    if (!rows.length) return;
    let b = this.cells.get(col); if (!b) this.cells.set(col, (b = new CellBook(col, this.kind, this.id)));
    b.noteMany(rows);
  }
  noteAlive(tab: Tab, r: number): void { let b = this.alive.get(tab); if (!b) this.alive.set(tab, (b = new AliveBook(tab, this.kind, this.id))); b.note(r); }
  empty(): boolean { return !this.tables.size && !this.tableOrder && !this.alive.size && !this.cols.size && !this.colOrder.size && !this.cells.size; }
}

// 回到记号用的日志只记结构上的几样（格子的旧值在那一段的账里）。
type LogEntry =
  | { t: "addRows"; tab: Tab; rows: number[] }
  | { t: "removeRows"; tab: Tab; rows: Int32Array }
  | { t: "addCol"; tab: Tab; col: Col }
  | { t: "removeCol"; tab: Tab; col: Col; order: string[] }
  | { t: "addTable"; name: string; tab: Tab }
  | { t: "removeTable"; name: string; tab: Tab; order: string[] }
  | { t: "pack"; done: PackDone };
/** 乙（第五十八刀）：一张表的一次填洞——让出来的号（升序，进门断言过一律是死）、填之前的末尾、跟着它改号的行号列。对照是算出来的，不存。 */
interface PackItem { readonly tab: Tab; readonly freed: Int32Array; readonly oldEnd: number; readonly follow: readonly { readonly tab: Tab; readonly col: string }[] }
/** 一次填洞（一次 packRows 的几张表）。packed = 这一下之后是排紧的那一头（true）还是放回去的那一头（false）。 */
interface PackDone { readonly items: readonly PackItem[]; readonly packed: boolean }

interface Rec {
  tables: { name: string; tab: Tab | undefined }[];
  /** 乙：对调时照先后做的填洞 / 放回去（packed = 对调之后是哪一头）。 */
  packs: PackDone[];
  tableOrder: string[] | null;
  per: { tab: Tab; cols: { name: string; col: Col | undefined }[]; colOrder: string[] | null; cells: { col: Col; rows: Int32Array; vals: Typed; has: Uint8Array | null }[]; alive: { rows: Int32Array; bits: Uint8Array } | null }[];
}

export class Arrays implements WorkpieceComponent<Rec> {
  readonly name: string;
  /** @internal */ readonly _wp: Workpiece;
  /** @internal */ _tables = new Map<string, Tab>();
  private _log: LogEntry[] = [];
  private _marks: number[] = [];
  /** @internal 按行的号这一代是第几代（换一轮加一）。 */ _gen = 0;
  /** 账的号数到哪了（每个 Arrays 自己数）。 */
  private _seq = 0;
  private _step = this._book(K_STEP);
  private _pub = this._book(K_PUB);
  /** 回到记号用的账：一段一本（第 i 段 = 第 i 个记号之后）。 */
  private _segs: Base[] = [this._book(K_SEG)];
  /** 还有效的成批改的视图。 */
  private _views: Touch[] = [];
  /** 开着的账（第二十三刀第 1 节）。 */
  private readonly _cursors = new Set<{ acc: CurAcc }>();

  /** @internal 开发和测试用的自查开着没有。 */ readonly _devChecks: boolean;
  /** devChecks（开发和测试用）：每次发布之前查有没有人绕过表直接改了数组；表长大时换下来的旧数组整条填毒值。 */
  constructor(wp: Workpiece, name: string, opts: { devChecks?: boolean } = {}) { this.name = name; this._wp = wp; this._devChecks = opts.devChecks === true; wp.attach(this); }
  /** 开一本新账：号快用完了先换一轮。 */
  private _book(kind: number): Base {
    if (this._seq >= BOOK_LIMIT) this._rollover();
    return new Base(kind, ++this._seq);
  }
  /** 换一轮号：代数加一、号从头数；还开着的几本账换新号、把记过的行重新盖上（别的按行的号代数对不上，下次被碰到时清掉）。行为不变。 */
  private _rollover(): void {
    this._gen++; this._seq = 0;
    const live = new Set<Base>([this._step, this._pub, ...this._segs].filter((b) => b !== undefined));
    for (const b of live) {
      b.id = ++this._seq;
      for (const cb of b.cells.values()) cb.restamp(b.id);
      for (const ab of b.alive.values()) ab.restamp(b.id);
    }
  }
  /** @internal 测试用（写明的例外，第五刀之二第 5 节）：把账的号拨到 n，好在测试里走到「快用完」那一下。 */
  _setBookSeqForTest(n: number): void {
    if (!Number.isInteger(n) || n < this._seq || n > BOOK_LIMIT) throw new Error(`_setBookSeqForTest: ${n} is not between ${this._seq} and ${BOOK_LIMIT}`);
    this._seq = n;
  }
  /** devChecks：上一次发布时每一列的样子（按列对象记；之后才有的列、行不查）。 */
  private _photo = new Map<Col, { data: Typed; has: Uint8Array | null }>();
  // devChecks（第五十七刀）：一步开始那一刻每张表活不活那一列逐字节 + 末尾。不经账本，所以账本漏记也抓得到。
  // 一步开始 = 上一步封完（落定或取消都经 seal）、撤销 / 重做换完（swap）、放进一张表（loadTable）。
  private _alivePhoto = new Map<Tab, { alive: Uint8Array; end: number }>();
  private _takeAlivePhoto(only?: Tab): void {
    if (!only) this._alivePhoto = new Map();
    for (const t of only ? [only] : this._tables.values()) this._alivePhoto.set(t, { alive: t._alive.slice(0, t.end), end: t.end });
  }
  /** 「什么都没变」的落定之后：每张表活不活那一列和这一步开始时逐字节一样，末尾也一样。 */
  private _checkAliveAsAtStart(): void {
    for (const t of this._tables.values()) {
      const ph = this._alivePhoto.get(t);
      if (!ph) throw new Error(`arrays ${this.name}.${t.name}: a step that left no undo record leaves a table that was not there when the step began`);
      if (ph.end !== t.end) throw new Error(`arrays ${this.name}.${t.name}: a step that left no undo record moved the end from ${ph.end} to ${t.end}`);
      for (let r = 0; r < t.end; r++) if (t._alive[r] !== ph.alive[r]) throw new Error(`arrays ${this.name}.${t.name}: a step that left no undo record changed row ${r} from ${ph.alive[r]} to ${t._alive[r]} (0 = never issued, 1 = alive, 2 = dead)`);
    }
  }
  private _takePhoto(): void {
    this._photo = new Map();
    for (const t of this._tables.values()) for (const c of t._cols.values()) this._photo.set(c, { data: c.data.slice(0, t.end * c.w), has: c.has ? c.has.slice(0, t.end) : null });
  }
  /** devChecks：和上一次发布时不一样、又不在账上的格 = 有人绕过表改了数组，抛。 */
  private _checkPhoto(): void {
    for (const t of this._tables.values()) for (const c of t._cols.values()) {
      const ph = this._photo.get(c);
      if (!ph) continue;
      const bk = this._pub.cells.get(c), rows = Math.min(t.end, ph.data.length / c.w);
      for (let r = 0; r < rows; r++) {
        let differs = !!ph.has && ph.has[r] !== c.has![r];
        for (let j = 0; !differs && j < c.w; j++) if (!Object.is(ph.data[r * c.w + j], c.data[r * c.w + j])) differs = true;
        if (differs && !(bk && bk.noted(r))) throw new Error(`arrays ${this.name}.${t.name}.${c.spec.name}: row ${r} changed without going through the table (someone wrote into a read-out column)`);
      }
    }
  }

  /** 甲（第五十八刀）：落定时，这一步碰过的每张表（挂着的、被拿掉的），这一步活不活记过账、现在不活的行，在「现在挂着的 + 这一步开头挂着的」每一列上清 0；
   *  这一步里新挂上的列，末尾以内不活的行都清（加列时给的是到末尾的每一行）；这一步里被拿掉的列，这一步里写过、开头不活的行也清。
   *  不变量：没有一步开着时，任何一张表的对象（挂着的、被记录拿着的）不活的行每格是 0（「有没有」也是 0）。
   *  交回每张表清过哪几行、哪几列（开发检查用）。 */
  private _zeroDead(base: Base): Map<Tab, { cols: Set<Col>; rows: number[] }> {
    const out = new Map<Tab, { cols: Set<Col>; rows: number[] }>();
    const touched = new Set<Tab>([...base.alive.keys(), ...base.cols.keys(), ...[...base.cells.keys()].map((c) => c.tab)]);
    for (const tab of touched) {
      const ab = base.alive.get(tab), rows: number[] = [];
      if (ab) for (let i = 0; i < ab.n; i++) { const r = ab.rows[i]; if (tab._alive[r] !== 1) rows.push(r); }
      // 管的列 = 现在挂着的 + 这一步开头挂着的（被拿掉的那几个由记录拿着）；这一步里加了又拿掉的列谁都不拿着，不管
      const start = colsAtStart(tab, base), cols = new Set<Col>([...tab._cols.values(), ...start]);
      if (rows.length) for (const col of cols) this._zeroRows(col, rows);
      // 这一步里被拿掉的列（由记录拿着，记录还原的是开头那个样子）：这一步里写过、开头不活的行（新加的行）也清掉
      for (const col of start) {
        if (tab._cols.get(col.spec.name) === col) continue;
        const bk = base.cells.get(col);
        if (!bk) continue;
        const born: number[] = [];
        for (let i = 0; i < bk.n; i++) { const r = bk.rows[i]; if ((ab ? ab.before(r) : (tab._alive[r] ?? 0)) !== 1) born.push(r); }
        if (born.length) this._zeroRows(col, born);
      }
      // 这一步里新挂上的列：加列时给的是到末尾的每一行（连不活的行），「有没有」也到末尾都是有——把不活的行清掉（和加列本身一样随末尾涨）
      let dead: number[] | null = null;
      for (const col of tab._cols.values()) {
        if (start.has(col)) continue;
        if (!dead) { dead = []; for (let r = 0; r < tab.end; r++) if (tab._alive[r] !== 1) dead.push(r); }
        if (dead.length) this._zeroRows(col, dead);
      }
      out.set(tab, { cols, rows });
    }
    return out;
  }
  /** 一列的几行清 0（「有没有」也清 0），照片里这几行同一下清 0。是表自己搬家（不活的行谁都读不到），不报「这一列变了」。
   *  发布的账上先记下清之前的值（记过的不再记）：这几行这一段里要是又活回来（落定失败、对调回去），比的是清之前的值，不会把对调回去报成变了；
   *  发布时比的只有前后都活着的行，所以记了也不会把这一列报成变了。不记这一步的账：这一步的账在 seal 里还要读。 */
  private _zeroRows(col: Col, rows: readonly number[]): void {
    if (rows.length) this._pub.noteCells(col, Int32Array.from(rows));
    const w = col.w, d = col.data, h = col.has, ph = this._photo.get(col);
    for (const r of rows) {
      if (r * w < d.length) for (let j = 0; j < w; j++) d[r * w + j] = 0;
      if (h && r < h.length) h[r] = 0;
      if (ph) {
        if (r * w < ph.data.length) for (let j = 0; j < w; j++) ph.data[r * w + j] = 0;
        if (ph.has && r < ph.has.length) ph.has[r] = 0;
      }
    }
  }
  /** devChecks（第五十八刀甲 6）：这张表末尾以内不活的行、加上这一下碰过的行，在给的每一列上每格是 0、「有没有」是 0。 */
  private _checkDeadZero(tab: Tab, cols: Iterable<Col>, extra: readonly number[]): void {
    const rows: number[] = [];
    for (let r = 0; r < tab.end; r++) if (tab._alive[r] !== 1) rows.push(r);
    for (const r of extra) if (r >= tab.end && tab._alive[r] !== 1) rows.push(r);
    if (!rows.length) return;
    for (const col of cols) {
      const w = col.w, d = col.data, h = col.has;
      for (const r of rows) {
        let bad = h !== null && r < h.length && h[r] !== 0;
        for (let j = 0; !bad && j < w && r * w + j < d.length; j++) if (d[r * w + j] !== 0) bad = true;
        if (bad) throw new Error(`arrays ${this.name}.${tab.name}.${col.spec.name}: row ${r} is not alive but still holds data (a row's data lives in the table while alive, in the record that took it away otherwise)`);
      }
    }
  }

  /** 第二十三刀第 1 节：开一本「哪张表的哪一列写过」的账。没有账开着 = 一点不多花。 */
  openCursor(): ArraysCursor {
    const me = { acc: new Map() as CurAcc }, all = this._cursors, views = () => this._views;
    let closed = false;
    all.add(me);
    return Object.freeze({
      take(): ReadonlyMap<string, TableTouched> | null {
        if (closed) return null;
        const acc = me.acc;
        me.acc = new Map();
        // 还活着的视图：每一次 take 都报它那一列
        for (const v of views()) noteAcc(acc, v._col.tab.name, "col", v._col.spec.name);
        if (!acc.size) return null;
        const out = new Map<string, TableTouched>();
        for (const k of [...acc.keys()].sort(byStr)) {
          const a = acc.get(k)!;
          out.set(k, Object.freeze({ whole: a.whole, rows: a.rows, columnsChanged: a.cols, columns: Object.freeze([...a.names].sort(byStr)) }));
        }
        return out;
      },
      close(): void { closed = true; all.delete(me); },
    });
  }
  /** @internal 往每本开着的账上记一笔：哪张表、哪一样（整张 / 活着的行 / 列加删 / 写了一列）。 */
  _noteCur(table: string, what: "whole" | "rows" | "cols" | "col", column?: string): void {
    if (!this._cursors.size) return;
    for (const c of this._cursors) noteAcc(c.acc, table, what, column);
  }

  names(): readonly string[] { return [...this._tables.keys()]; }
  table(name: string): ArrayTable | undefined { return this._tables.get(name); }

  /** 打开文件时放进去：不是一步，不进历史。 */
  loadTable(name: string, rows: number, columns: readonly ColumnInit[]): void {
    if (this._wp.open) throw new Error(`arrays ${this.name}: loadTable ${name} while a step is open`);
    if (this._tables.has(name)) throw new Error(`arrays ${this.name}: table ${name} is already there`);
    const t = this._build(name, rows, columns);
    this._tables.set(name, t);
    this._noteCur(name, "whole");
    // devChecks：放进来那一刻就有照片，从这时起绕过表改数组都抓得到，不用等第一次发布（第 68 条 S3）
    if (this._devChecks) { for (const c of t._cols.values()) this._photo.set(c, { data: c.data.slice(0, t.end * c.w), has: c.has ? c.has.slice(0, t.end) : null }); this._takeAlivePhoto(t); }
  }
  /** 打开文件时往一张已经放进来的表上补几列（第 62 刀，2026-11-27 Claude Opus 5.5）：不是一步，不进历史。和 loadTable 同一套查法（类型、长度、「没有」的格是 0）；
   *  列的长度照这张表现在的末尾；名字已经有了、重了 = 抛，抛了一列都没补。 */
  loadColumns(name: string, columns: readonly ColumnInit[]): void {
    if (this._wp.open) throw new Error(`arrays ${this.name}: loadColumns ${name} while a step is open`);
    const tab = this._tables.get(name);
    if (!tab) throw new Error(`arrays ${this.name}: loadColumns: no table ${name}`);
    const where = `arrays ${this.name}.${name}`, end = tab.end, made: [string, Col][] = [];
    for (const c of columns) {
      const spec = checkSpec(c.spec, where);
      if (tab._cols.has(spec.name) || made.some(([n]) => n === spec.name)) throw new Error(`${where}: loadColumns: column ${spec.name} is already there`);
      const w = spec.width ?? 1;
      checkValues(spec, c.data, end * w, `${where}.${spec.name}`);
      if (c.has !== undefined) {
        if (!spec.optional) throw new Error(`${where}.${spec.name}: has given for a column that is not optional`);
        checkBits(c.has, end, `${where}.${spec.name}`);
        for (let r = 0; r < end; r++) if (!c.has[r]) for (let j = 0; j < w; j++) if (c.data[r * w + j] !== 0) throw new Error(`${where}.${spec.name}: row ${r} is marked none but holds ${c.data[r * w + j]} (a none cell must be 0)`);
      }
      made.push([spec.name, tab._makeCol(spec, c.data, spec.optional ? (c.has ?? null) : null, spec.optional === true)]);
    }
    this._dropViews(tab);
    for (const [n, col] of made) {
      tab._cols.set(n, col);
      this._noteCur(name, "col", n);
      if (this._devChecks) this._photo.set(col, { data: col.data.slice(0, end * col.w), has: col.has ? col.has.slice(0, end) : null });
    }
  }
  /** loadColumns 的反面（第 66 刀，2026-11-28 Claude Opus 5.5；名字暂定）：从一张表上拿掉几列。不是一步，不进历史、不进账。
   *  有一步开着、表不在、列不在、名字重了 = 抛，抛了一列都没拿。 */
  unloadColumns(name: string, columns: readonly string[]): void {
    if (this._wp.open) throw new Error(`arrays ${this.name}: unloadColumns ${name} while a step is open`);
    const tab = this._tables.get(name);
    if (!tab) throw new Error(`arrays ${this.name}: unloadColumns: no table ${name}`);
    const where = `arrays ${this.name}.${name}`;
    if (new Set(columns).size !== columns.length) throw new Error(`${where}: unloadColumns: a column is named twice`);
    for (const n of columns) if (!tab._cols.has(n)) throw new Error(`${where}: unloadColumns: no column ${n}`);
    if (!columns.length) return;
    this._dropViews(tab);
    for (const n of columns) {
      const col = tab._cols.get(n)!;
      tab._cols.delete(n);
      this._noteCur(name, "col", n);
      if (this._devChecks) this._photo.delete(col);
    }
  }
  /** 一步里整张进来。 */
  addTable(pass: WritePass, name: string, rows: number, columns: readonly ColumnInit[]): void {
    if (typeof name !== "string" || !name) throw new Error(`arrays ${this.name}: a table needs a name`);
    if (this._tables.has(name)) throw new Error(`arrays ${this.name}: table ${name} is already there`);
    const tab = this._build(name, rows, columns);
    this._wp.beforeWrite(this, pass, tab._site, `arrays ${this.name} addTable ${name}`);
    this._checkFrozen(name, "addTable");
    this._log.push({ t: "addTable", name, tab });
    this._setTable(name, tab, null);
  }
  /** 一步里整张拿掉。 */
  removeTable(pass: WritePass, name: string): void {
    const tab = this._tables.get(name);
    if (!tab) throw new Error(`arrays ${this.name}: no table ${name}`);
    this._wp.beforeWrite(this, pass, tab._site, `arrays ${this.name} removeTable ${name}`);
    this._checkFrozen(name, "removeTable");
    this._dropViews(tab);
    this._log.push({ t: "removeTable", name, tab, order: this.names().slice() });
    this._setTable(name, undefined, null);
  }
  /** 乙（第五十八刀）：填洞。每一项 = 一张表 + 指着它的行号列（follow；表这一层不懂 of，叫的人照声明说）。
   *  这张表的死号让出来，活行照原来的先后排紧；follow 里每一列照「旧号 → 新号」改，空着的格不动。交回一共让出了几个号；没有死号的表什么都不做。
   *  进门：这几张表（被排紧的、follow 所在的）这一步的账上已经有东西 = 抛；follow 指着不活的行 = 抛（元婴自己的毛病）；抛了什么都没变。
   *  做完之后这一步里再写这几张表 = 抛（乙 2）。不进账：记录只记让出来的号（甲之后死行每格是 0）。
   *  指着自己这张表的行号列（场景 13）：先改号、再挪行（所有的 follow 都先在原来的位置上改完号，再挪所有的表）。 */
  packRows(pass: WritePass, items: readonly { readonly table: string; readonly follow: readonly { readonly table: string; readonly column: string }[] }[]): number {
    const plan: { item: PackItem; map: Int32Array; keep: number[] }[] = [];
    const seen = new Set<string>(), involved = new Set<Tab>();
    for (const it of items) {
      const tab = this._tables.get(it.table);
      if (!tab) throw new Error(`arrays ${this.name}: packRows on no table ${it.table}`);
      this._wp.beforeWrite(this, pass, tab._site, `arrays ${this.name} packRows ${it.table}`);
      involved.add(tab);
      const follow = it.follow.map((r) => {
        const t = this._tables.get(r.table), c = t?._cols.get(r.column);
        if (!t || !c || c.spec.type !== "index") throw new Error(`arrays ${this.name}: packRows ${it.table}: ${r.table}.${r.column} is not a row-number column`);
        const key = `${r.table}\u0000${r.column}`;
        if (seen.has(key)) throw new Error(`arrays ${this.name}: packRows: ${r.table}.${r.column} is given to follow more than one table`);
        seen.add(key); involved.add(t);
        if (t !== tab) this._wp.beforeWrite(this, pass, c.site, `arrays ${this.name} packRows ${it.table} renumbers ${r.table}.${r.column}`);
        return { tab: t, col: r.column };
      });
      const freed: number[] = [];
      for (let r = 0; r < tab.end; r++) { const v = tab._alive[r]; if (v === 2) freed.push(r); else if (v !== 1) throw new Error(`arrays ${this.name}.${it.table}: row ${r} below the end ${tab.end} is ${v}, neither alive nor dead`); }
      if (!freed.length) continue;
      const { map, keep } = liveRenumber(tab);
      plan.push({ item: { tab, freed: Int32Array.from(freed), oldEnd: tab.end, follow }, map, keep });
    }
    for (const t of involved) {
      if (this._frozen.has(t.name)) throw new Error(`arrays ${this.name}.${t.name}: packRows twice in one step`);
      if (this._wroteIn(t)) throw new Error(`arrays ${this.name}.${t.name}: packRows on a table this step has already written (a pack is the only write to its tables in that step)`);
    }
    for (const p of plan) for (const r of p.item.follow) r.tab._remapIndex(r.col, p.map, true);
    if (!plan.length) return 0;
    for (const t of involved) { this._frozen.add(t.name); this._dropViews(t); }
    this._doPack(plan);
    const done: PackDone = { items: plan.map((p) => p.item), packed: true };
    this._log.push({ t: "pack", done }); this._packsStep.push(done); this._packsPub.push(done);
    let n = 0; for (const p of plan) n += p.item.freed.length;
    return n;
  }
  /** 乙：填完洞的表（名字）。这一步里再写它们 = 抛；落定、退回那一下时放开。 */
  private _frozen = new Set<string>();
  /** 这一步里 / 上一次发布以来做过的填洞（变动报告照它们加记号）。 */
  private _packsStep: PackDone[] = [];
  private _packsPub: PackDone[] = [];
  /** @internal 乙 2：填完洞之后这一步里写这张表 = 抛。 */
  _checkFrozen(table: string, what: string): void { if (this._frozen.has(table)) throw new Error(`arrays ${this.name}.${table}: ${what} after packRows in the same step (a pack is the only write to its tables in that step)`); }
  private _wroteIn(t: Tab): boolean {
    for (const b of [this._step, this._pub]) {
      if (b.alive.has(t) || b.cols.has(t) || b.tables.has(t.name)) return true;
      for (const c of b.cells.keys()) if (c.tab === t) return true;
    }
    return false;
  }
  /** 排紧：所有 follow 先在原来的位置上改号，再挪所有的表。 */
  private _doPack(plan: readonly { item: PackItem; map: Int32Array; keep: readonly number[] }[]): void {
    for (const p of plan) for (const r of p.item.follow) { r.tab._remapIndex(r.col, p.map, false); this._noteCur(r.tab.name, "col", r.col); }
    for (const p of plan) { p.item.tab._packForward(p.keep); this._noteCur(p.item.tab.name, "rows"); }
    if (this._devChecks) for (const p of plan) this._rephoto(p.item);
  }
  /** 放回去：反着做——follow 照「新号 → 旧号」改，再把号放回去。 */
  private _doUnpack(items: readonly PackItem[]): void {
    const keeps = items.map((it) => { const keep = new Int32Array(it.oldEnd - it.freed.length); for (let r = 0, k = 0, f = 0; r < it.oldEnd; r++) { if (f < it.freed.length && it.freed[f] === r) { f++; continue; } keep[k++] = r; } return keep; });
    items.forEach((it, i) => { for (const r of it.follow) { r.tab._remapIndex(r.col, keeps[i], false); this._noteCur(r.tab.name, "col", r.col); } });
    for (const it of items) { it.tab._putBack(it.freed, it.oldEnd); this._noteCur(it.tab.name, "rows"); }
    if (this._devChecks) for (const it of items) this._rephoto(it);
  }
  /** 填洞是表自己搬家、不进账：照片跟着重拍（这几张表这一步里没有别的写）。 */
  private _rephoto(it: PackItem): void {
    for (const t of new Set([it.tab, ...it.follow.map((r) => r.tab)])) { for (const c of t._cols.values()) this._photo.set(c, { data: c.data.slice(0, t.end * c.w), has: c.has ? c.has.slice(0, t.end) : null }); this._takeAlivePhoto(t); }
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
    for (const b of this._bases()) b.noteAlive(tab, row);
  }
  /** @internal */ _noteCol(tab: Tab, name: string): void {
    for (const b of this._bases()) {
      let m = b.cols.get(tab); if (!m) b.cols.set(tab, (m = new Map())); if (!m.has(name)) m.set(name, tab._cols.get(name));
      if (!b.colOrder.has(tab)) b.colOrder.set(tab, [...tab._cols.keys()]);
    }
  }
  /** @internal */ _noteCell(col: Col, row: number): void {
    for (const b of this._bases()) b.noteCell(col, row);
  }
  /** @internal 写进这一段回到记号用的账（只有这一步里的写才记）。 */
  _noteSeg(col: Col, row: number): void { this._segs[this._segs.length - 1].noteCell(col, row); }
  private _bases(): Base[] { return this._wp.open ? [this._step, this._pub] : [this._pub]; }

  private _setTable(name: string, tab: Tab | undefined, order: string[] | null): void {
    this._noteTable(name); this._noteTableOrder(); this._noteCur(name, "whole");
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
  /** @internal 交出一个成批改的视图：这些行（不重复）记进三本账（这一步开头的、上一次发布以来的、这一段回到记号用的），每本账一趟。 */
  _touch(col: Col, rows: Int32Array): Touch {
    this._noteCells(col, rows);
    const v = new Touch(this, col, rows);
    this._views.push(v);
    return v;
  }
  /** @internal 一批行（不重复）记进三本账，每本账一趟（成批直接改、普通的一批写都走这里；写紧一刀从 _touch 抽出来，两处共用）。 */
  _noteCells(col: Col, rows: Int32Array): void {
    for (const b of this._bases()) b.noteCells(col, rows);
    this._segs[this._segs.length - 1].noteCells(col, rows);
  }
  /** @internal 视图失效：tab 给了 = 只是那张表的，没给 = 全部。 */
  _dropViews(tab?: Tab): void {
    if (!this._views.length) return;
    const keep: Touch[] = [];
    for (const v of this._views) { if (tab && v._col.tab !== tab) keep.push(v); else { v._valid = false; this._noteCur(v._col.tab.name, "col", v._col.spec.name); } }
    this._views = keep;
  }

  markRefusal(): string | null { return null; }
  mark(): void { this._dropViews(); this._marks.push(this._log.length); this._segs.push(this._book(K_SEG)); }
  rewindTo(k: number): void {
    this._dropViews();
    const to = k === 0 ? 0 : this._marks[k - 1];
    if (to === undefined) throw new Error(`arrays ${this.name}: no mark ${k}`);
    // 从最后一段往回：先把这一段账上的格放回去，再倒着撤这一段的结构
    while (this._segs.length > k) {
      const i = this._segs.length - 1, seg = this._segs.pop()!;
      // 写紧一刀：一本账上的行不重复 = 先把这一批在这一步、发布两本账上一趟记完，再整批写回（和一行一行 writeRaw 记成一样、写成一样）
      for (const b of seg.cells.values()) {
        if (!b.n) continue;
        const col = b.col, w = col.w, rows = b.rows.subarray(0, b.n), v = b.vals, h = col.has;
        this._noteCur(col.tab.name, "col", col.spec.name);
        let max = 0;
        for (let x = 0; x < b.n; x++) if (rows[x] > max) max = rows[x];
        col.tab._fit(max + 1, col);
        for (const base of this._bases()) base.noteCells(col, rows);
        const d = col.data;
        for (let x = 0; x < b.n; x++) { const r = rows[x]; for (let j = 0; j < w; j++) d[r * w + j] = v[x * w + j]; if (h) h[r] = b.hasBefore(x); }
      }
      const start = i === 0 ? 0 : this._marks[i - 1];
      while (this._log.length > start) this._undoOne(this._log.pop()!);
    }
    this._segs.push(this._book(K_SEG));
    this._marks.length = k;
  }
  private _undoOne(e: LogEntry): void {
    switch (e.t) {
      case "addRows": this._noteCur(e.tab.name, "rows"); for (const r of e.rows) e.tab._setAlive(r, 0); return;
      // 撤加行 = 这几个号回到「没发过」（0），末尾退回去；撤删行 = 活回来（1）。第五十七刀：发号只看末尾，没有别的账要跟着退。
      case "removeRows": this._noteCur(e.tab.name, "rows"); for (const r of e.rows) e.tab._setAlive(r, 1); return;
      case "addCol": e.tab._putCol(e.col.spec.name, undefined, null); return;
      case "removeCol": e.tab._putCol(e.col.spec.name, e.col, e.order); return;
      case "addTable": this._setTable(e.name, undefined, null); return;
      case "removeTable": this._setTable(e.name, e.tab, e.order); return;
      case "pack": {
        this._doUnpack(e.done.items);
        for (const it of e.done.items) { this._frozen.delete(it.tab.name); for (const r of it.follow) this._frozen.delete(r.tab.name); }
        this._packsStep.splice(this._packsStep.indexOf(e.done), 1);
        const i = this._packsPub.indexOf(e.done);
        if (i >= 0) this._packsPub.splice(i, 1); else this._packsPub.push({ items: e.done.items, packed: false });
        return;
      }
    }
  }

  seal(): { readonly rec: Rec } | null {
    this._dropViews();
    // 成批改写进去的不是有限的数 = 落定失败（核心取消整步：回到开头之后这里再被叫一次，那时都回到原值了）。
    // 照这一步旧值的账查：碰过的 f64 格每格只记一次；经表写的进门就查过，再查一遍也过。
    for (const b of this._step.cells.values()) {
      const col = b.col;
      if (col.spec.type !== "f64" || col.tab._a_tables() !== col.tab || col.tab._cols.get(col.spec.name) !== col) continue;
      for (let i = 0; i < b.n; i++) {
        const r = b.rows[i];
        if (!col.tab.alive(r) || (col.has && !col.has[r])) continue;
        for (let j = 0; j < col.w; j++) { const x = col.data[r * col.w + j]; if (!Number.isFinite(x)) throw new Error(`arrays ${this.name}.${col.tab.name}.${col.spec.name}: row ${r} holds ${x}, not a finite number (written through touch)`); }
      }
    }
    const base = this._step;
    const ch = diff(this, base), packs = this._packsStep;
    // 乙：填过洞 = 有记录（没别的变也有）；对调时倒着放回去
    const rec = ch || packs.length ? buildRec(this, base) : null;
    if (rec) rec.packs = packs.slice().reverse().map((d) => ({ items: d.items, packed: false }));
    // 甲（第五十八刀）：一行的数据只有一个住处——活着在表里，不活着在让它不活的那条记录里（buildRec 已经把这一步里从活变不活的行搬进记录）。
    // 这一步碰过的每张表（挂着的、被拿掉的）现在不活的行每格清 0，照片里这几行同一下清 0：是表自己搬家，不进发布的账、不报「这一列变了」。
    const zeroed = this._zeroDead(base);
    if (this._devChecks) for (const [tab, z] of zeroed) this._checkDeadZero(tab, z.cols, z.rows);
    // 不变量（第五十七刀）：没留撤销记录的一步，不许在表里留下任何改变，连末尾也不许——否则就是记录之外的状态（和第五十六刀那本小账同一类）。
    // 会留下的只有一种：这一步里发的号又在这一步里删掉（开头 0、现在 2；要是有一个还活着，上面就不是「没变」）。这些号都在开头的末尾之后、
    // 这一步之外谁都没见过，收回来（标回 0、末尾退回开头）。只在「什么都没留下」时收：留了记录的一步里生了又死的行照旧是 2——
    // 它上面可能有这一步留下来的活行，标回 0 会破「0 只出现在末尾之后」；撤销这一步时记录会把它还成 0。
    if (!rec) for (const [tab, ab] of base.alive) for (let i = 0; i < ab.n; i++) if (ab.bits[i] === 0 && tab._alive[ab.rows[i]] === 2) tab._unissue(ab.rows[i]);
    if (this._devChecks) { if (!rec) this._checkAliveAsAtStart(); this._takeAlivePhoto(); }
    this._log = []; this._marks = []; this._segs = [this._book(K_SEG)]; this._step = this._book(K_STEP); this._frozen.clear(); this._packsStep = [];
    return rec ? { rec } : null;
  }
  swap(rec: Rec): Rec {
    const back: Rec = { tables: [], tableOrder: rec.tableOrder ? this.names().slice() : null, per: [], packs: [] };
    for (const { name } of rec.tables) back.tables.push({ name, tab: this._tables.get(name) });
    for (const p of rec.per) {
      const bp: Rec["per"][number] = { tab: p.tab, cols: p.cols.map(({ name }) => ({ name, col: p.tab._cols.get(name) })), colOrder: p.colOrder ? [...p.tab._cols.keys()] : null, cells: [], alive: null };
      back.per.push(bp);
    }
    for (const { name, tab } of rec.tables) this._setTable(name, tab, null);
    if (rec.tableOrder) { this._noteTableOrder(); this._reorderTables(rec.tableOrder); }
    const checked: [Tab, Set<Col>, number[]][] = [];
    rec.per.forEach((p, k) => {
      const bp = back.per[k];
      // 甲（第五十八刀）：这一下里从活变不活的行——现在挂着的每一列的格子搬进交回的那条、表里清 0（在换列之前做：交回的那条恢复的是现在这些列）；
      // 从不活变活的行——格子从记录写回表，交回的那条里不带它们（它恢复的是「不活」）。
      const leaving: number[] = [], arriving = new Set<number>();
      if (p.alive) p.alive.rows.forEach((r, i) => { const cur = p.tab._alive[r] ?? 0, to = p.alive!.bits[i]; if (cur === 1 && to !== 1) leaving.push(r); else if (cur !== 1 && to === 1) arriving.add(r); });
      const seen = new Set<Col>(p.tab._cols.values());
      if (leaving.length) for (const col of p.tab._cols.values()) {
        const w = col.w, vals = TYPES[col.spec.type].make(leaving.length * w), has = col.has ? new Uint8Array(leaving.length) : null;
        leaving.forEach((r, i) => { for (let j = 0; j < w; j++) vals[i * w + j] = col.data[r * w + j]; if (has) has[i] = col.has![r]; });
        this._zeroRows(col, leaving);
        bp.cells.push({ col, rows: Int32Array.from(leaving), vals, has });
      }
      for (const { name, col } of p.cols) p.tab._putCol(name, col, null);
      if (p.colOrder) p.tab._reorderCols(p.colOrder);
      for (const c of p.cells) {
        this._noteCur(c.col.tab.name, "col", c.col.spec.name);
        const col = c.col, w = col.w;
        let n = c.rows.length;
        if (arriving.size) for (const r of c.rows) if (arriving.has(r)) n--;
        const rows = n === c.rows.length ? c.rows : new Int32Array(n), cur = TYPES[col.spec.type].make(n * w), curHas = c.has ? new Uint8Array(n) : null;
        let m = 0;
        c.rows.forEach((r, i) => {
          col.tab._fit(r + 1, col);
          if (!arriving.has(r)) {
            for (let j = 0; j < w; j++) cur[m * w + j] = col.data[r * w + j];
            if (curHas) curHas[m] = col.has ? col.has[r] : 1;
            if (rows !== c.rows) rows[m] = r;
            m++;
          }
          writeRaw(this, col, r, c.vals, i * w, c.has ? c.has[i] : 1, false);
        });
        if (m) bp.cells.push({ col, rows, vals: cur, has: curHas });
      }
      if (this._devChecks) { for (const c of p.tab._cols.values()) seen.add(c); checked.push([p.tab, seen, leaving]); }
      if (p.alive) {
        this._noteCur(p.tab.name, "rows");
        const cur = new Uint8Array(p.alive.rows.length);
        p.alive.rows.forEach((r, i) => { cur[i] = p.tab._alive[r] ?? 0; p.tab._setAlive(r, p.alive!.bits[i]); });
        bp.alive = { rows: p.alive.rows, bits: cur };
      }
    });
    // 乙：填洞照先后做（排紧 = 照现在的样子重新算一遍；放回去 = 照记着的号），交回的那条倒着、方向反过来
    for (const d of rec.packs) {
      if (d.packed) this._doPack(d.items.map((item) => { const { map, keep } = liveRenumber(item.tab); if (keep.length !== item.oldEnd - item.freed.length) throw new Error(`arrays ${this.name}.${item.tab.name}: packing again gives ${keep.length} rows, the record says ${item.oldEnd - item.freed.length}`); return { item, map, keep }; }));
      else this._doUnpack(d.items);
      const now: PackDone = { items: d.items, packed: d.packed };
      back.packs.unshift({ items: d.items, packed: !d.packed }); this._packsPub.push(now);
    }
    if (this._devChecks) { for (const [tab, cols, rows] of checked) this._checkDeadZero(tab, cols, rows); this._takeAlivePhoto(); }
    return back;
  }
  bytes(rec: Rec): number {
    let n = 64;
    for (const t of rec.tables) n += 32 + (t.tab ? t.tab._bytes() : 0);
    for (const p of rec.per) {
      n += 48;
      for (const c of p.cols) n += 32 + (c.col ? c.col.data.byteLength + (c.col.has?.byteLength ?? 0) : 0);
      for (const c of p.cells) n += c.rows.byteLength + c.vals.byteLength + (c.has?.byteLength ?? 0) + 16;
      if (p.alive) n += p.alive.rows.byteLength + p.alive.bits.byteLength;
    }
    for (const d of rec.packs) { n += 32; for (const it of d.items) n += 24 + it.freed.byteLength + 16 * it.follow.length; }
    return n;
  }
  dispose(_rec: Rec): void { /* 记录里只有数组和对象的引用，交给垃圾回收 */ }
  changes(since: "step" | "publish"): ArraysChanges | null {
    const base = since === "step" ? this._step : this._pub;
    if (since === "publish" && this._devChecks) { this._checkPhoto(); for (const t of this._tables.values()) t._checkZerosAtTail(); }
    const ch = withPacks(this, diff(this, base), since === "step" ? this._packsStep : this._packsPub);
    if (since === "publish") { this._dropViews(); this._pub = this._book(K_PUB); this._packsPub = []; if (this._devChecks) this._takePhoto(); }
    return ch;
  }
}

/** 写一格：先把要写的那一格记进账（这一步开头的、上一次发布以来的；seg = 这一步里的写，再记进这一段回到记号用的账），再写。 */
const byStr = (x: string, y: string) => (x < y ? -1 : x > y ? 1 : 0);
function noteAcc(acc: CurAcc, table: string, what: "whole" | "rows" | "cols" | "col", column?: string): void {
  let a = acc.get(table);
  if (!a) acc.set(table, (a = { whole: false, rows: false, cols: false, names: new Set() }));
  if (what === "whole") a.whole = true;
  else if (what === "rows") a.rows = true;
  else { if (what === "cols") a.cols = true; if (column !== undefined) a.names.add(column); }
}
function writeRaw(a: Arrays, col: Col, row: number, src: ArrayLike<number>, off: number, has: number, seg: boolean): void {
  col.tab._fit(row + 1, col);
  a._noteCell(col, row);
  if (seg) a._noteSeg(col, row);
  for (let j = 0; j < col.w; j++) col.data[row * col.w + j] = src[off + j];
  if (col.has) col.has[row] = has;
}
/** 账上第 i 格和现在：有没有不一样；两边都是「没有」= 一样。 */
function bookDiffers(b: CellBook, i: number): boolean {
  const col = b.col, w = col.w, r = b.rows[i], hb = b.hasBefore(i), hn = col.has ? col.has[r] : 1;
  if (hb !== hn) return true;
  if (hb === 0) return false;
  // 「有没有」两边一样且都是「有」：逐个数比（和 rawDiffers 同一个比法，「有没有」不再比第二遍；第二十五刀第 2 段）
  for (let j = 0; j < w; j++) if (b.vals[i * w + j] !== col.data[r * w + j]) return true;
  return false;
}
/** 账上第 i 格和现在逐个数比（连「有没有」）。 */
function rawDiffers(b: CellBook, i: number): boolean {
  const col = b.col, w = col.w, r = b.rows[i];
  if (b.hasBefore(i) !== (col.has ? col.has[r] : 1)) return true;
  for (let j = 0; j < w; j++) if (b.vals[i * w + j] !== col.data[r * w + j]) return true;
  return false;
}
/** buf 的前 n 个排好、去重，交回新的一份（刚好这么长）。本来就严格递增 = 不排不去重（第二十五刀第 2 段）；buf 归它，交回的可能就是 buf 本身。 */
function sortedUnique(buf: Int32Array, n: number): Int32Array {
  let up = true;
  for (let i = 1; i < n; i++) if (buf[i] <= buf[i - 1]) { up = false; break; }
  if (up) return n === buf.length ? buf : buf.slice(0, n);
  const a = buf.subarray(0, n).sort();
  let m = 0;
  for (let i = 0; i < n; i++) if (i === 0 || a[i] !== a[i - 1]) a[m++] = a[i];
  return buf.slice(0, m);
}

const byName = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
/** 乙：变动报告加上填洞——被排紧的表：rows = 填之前的末尾以内每个号、每一列都当变了、packed；
 *  added / removed 照这一下之前之后谁活着算（排紧：新末尾以内原来死的号是 added、新末尾之后原来活的是 removed；放回去反过来）。
 *  跟着改号的行号列：进 columns、那张表现在每个活行进 rows、columnsRenumbered。不认识记号的人照这份做也对（多算不漏）。 */
function withPacks(a: Arrays, ch: ArraysChanges | null, packs: readonly PackDone[]): ArraysChanges | null {
  if (!packs.length) return ch;
  const tables = new Map<string, TableChanges>(ch ? ch.tables : []);
  const put = (name: string, x: { rows: number[]; added?: number[]; removed?: number[]; columns: string[]; packed?: boolean; renum?: string[] }) => {
    const p = tables.get(name), u = (o: ArrayLike<number> | undefined, n: number[] | undefined) => { const s = new Set<number>(o ? Array.from(o) : []); for (const v of n ?? []) s.add(v); return Int32Array.from([...s].sort((x, y) => x - y)); };
    const us = (o: readonly string[] | undefined, n: string[] | undefined) => [...new Set([...(o ?? []), ...(n ?? [])])].sort(byName);
    const packed = p?.packed || x.packed, renum = us(p?.columnsRenumbered, x.renum);
    tables.set(name, { rows: u(p?.rows, x.rows), added: u(p?.added, x.added), removed: u(p?.removed, x.removed), columns: us(p?.columns, x.columns), columnsAdded: p?.columnsAdded ?? [], columnsRemoved: p?.columnsRemoved ?? [], ...(packed ? { packed: true as const } : {}), ...(renum.length ? { columnsRenumbered: renum } : {}) });
  };
  for (const d of packs) for (const it of d.items) {
    if (a._tables.get(it.tab.name) !== it.tab) continue;
    const n = it.oldEnd - it.freed.length, fr = new Set(it.freed), lo: number[] = [], hi: number[] = [], all: number[] = [];
    for (const r of it.freed) if (r < n) lo.push(r);
    for (let r = n; r < it.oldEnd; r++) if (!fr.has(r)) hi.push(r);
    for (let r = 0; r < it.oldEnd; r++) all.push(r);
    put(it.tab.name, { rows: all, added: d.packed ? lo : hi, removed: d.packed ? hi : lo, columns: [...it.tab._cols.keys()], packed: true });
    for (const r of it.follow) {
      if (a._tables.get(r.tab.name) !== r.tab) continue;
      const live: number[] = []; for (let i = 0; i < r.tab.end; i++) if (r.tab.alive(i)) live.push(i);
      put(r.tab.name, { rows: live, columns: [r.col], renum: [r.col] });
    }
  }
  return { tables, tablesAdded: ch ? ch.tablesAdded : [], tablesRemoved: ch ? ch.tablesRemoved : [] };
}
/** 底账和现在比：真不一样的地方。没有 = null。 */
function diff(a: Arrays, base: Base): ArraysChanges | null {
  if (base.empty()) return null;
  const tablesAdded: string[] = [], tablesRemoved: string[] = [];
  const tables = new Map<string, TableChanges>();
  for (const [name, before] of base.tables) {
    const now = a._tables.get(name);
    if (before === now) continue;
    if (before) tablesRemoved.push(name);
    if (now) tablesAdded.push(name);
  }
  const touched = new Set<Tab>([...base.alive.keys(), ...base.cols.keys(), ...[...base.cells.keys()].map((c) => c.tab)]);
  for (const tab of touched) {
    if (a._tables.get(tab.name) !== tab) continue;
    const bt = base.tables.get(tab.name);
    if (base.tables.has(tab.name) && bt !== tab) continue;   // 整张换过的不进 tables
    const ab = base.alive.get(tab), added = new Int32Array(ab ? ab.n : 0), removed = new Int32Array(ab ? ab.n : 0);
    let nAdded = 0, nRemoved = 0;
    if (ab) for (let i = 0; i < ab.n; i++) { const r = ab.rows[i], b = ab.bits[i], n = tab._alive[r] ?? 0; if (b === 1 && n !== 1) removed[nRemoved++] = r; else if (b !== 1 && n === 1) added[nAdded++] = r; }
    const colsAdded: string[] = [], colsRemoved: string[] = [];
    const cb = base.cols.get(tab);
    for (const [name, before] of cb ?? []) {
      const now = tab._cols.get(name);
      if (before === now) continue;
      if (before) colsRemoved.push(name);
      if (now) colsAdded.push(name);
    }
    // 真变了的行攒在定长的整数数组里（够装下每本要比的账的全部行；第二十五刀第 2 段）
    const books: CellBook[] = [];
    let cap = 0;
    for (const col of tab._cols.values()) {
      if (cb?.has(col.spec.name) && cb.get(col.spec.name) !== col) continue;
      const bk = base.cells.get(col);
      if (bk) { books.push(bk); cap += bk.n; }
    }
    const rows = new Int32Array(cap), cols: string[] = [];
    let nRows = 0;
    for (const bk of books) {
      let any = false;
      for (let i = 0; i < bk.n; i++) {
        const r = bk.rows[i], wasAlive = ab ? ab.before(r) : (tab._alive[r] ?? 0);
        if (wasAlive !== 1 || tab._alive[r] !== 1) continue;
        if (bookDiffers(bk, i)) { rows[nRows++] = r; any = true; }
      }
      if (any) cols.push(bk.col.spec.name);
    }
    if (!nAdded && !nRemoved && !colsAdded.length && !colsRemoved.length && !nRows) continue;
    tables.set(tab.name, Object.freeze({ rows: sortedUnique(rows, nRows), added: sortedUnique(added, nAdded), removed: sortedUnique(removed, nRemoved), columns: Object.freeze(cols.sort(byName)), columnsAdded: Object.freeze(colsAdded.sort(byName)), columnsRemoved: Object.freeze(colsRemoved.sort(byName)) }));
  }
  if (!tables.size && !tablesAdded.length && !tablesRemoved.length) return null;
  return Object.freeze({ tables, tablesAdded: Object.freeze(tablesAdded.sort(byName)), tablesRemoved: Object.freeze(tablesRemoved.sort(byName)) });
}

/** 落定的记录：和开头比真不一样的那几样，存「开头那一边」。 */
/** 这一步开头挂在这张表上的列（现在还挂着、没换过的 + 这一步里被拿掉、被换掉的那几个旧的）。 */
function colsAtStart(tab: Tab, base: Base): Set<Col> {
  const cb = base.cols.get(tab), out = new Set<Col>();
  for (const [n, c] of tab._cols) if (!cb || !cb.has(n) || cb.get(n) === c) out.add(c);
  if (cb) for (const c of cb.values()) if (c) out.add(c);
  return out;
}
function buildRec(a: Arrays, base: Base): Rec {
  const rec: Rec = { tables: [], tableOrder: null, per: [], packs: [] };
  for (const [name, before] of base.tables) if (before !== a._tables.get(name)) rec.tables.push({ name, tab: before });
  if (base.tableOrder && base.tableOrder.join("\u0000") !== a.names().join("\u0000")) rec.tableOrder = base.tableOrder;
  // 每张碰过的表都比（连这一步里被拿掉、被换掉的表也比：它的对象以后可能被对调接回来，接回来时要是开头的样子）
  const touched = new Set<Tab>([...base.alive.keys(), ...base.cols.keys(), ...[...base.cells.keys()].map((c) => c.tab)]);
  for (const tab of touched) {
    const cb = base.cols.get(tab);
    const cols = [...(cb ?? [])].filter(([n, c]) => c !== tab._cols.get(n)).map(([name, col]) => ({ name, col }));
    const ob = base.colOrder.get(tab);
    const colOrder = ob && ob.join("\u0000") !== [...tab._cols.keys()].join("\u0000") ? ob : null;
    const ab = base.alive.get(tab);
    const flips: number[] = [], bits: number[] = [];
    if (ab) for (let i = 0; i < ab.n; i++) { const r = ab.rows[i]; if (ab.bits[i] !== (tab._alive[r] ?? 0)) { flips.push(r); bits.push(ab.bits[i]); } }
    // 甲（第五十八刀）：只有这一步开头活着、现在不活的行，把开头那时这张表上每一列的格子搬进记录；开头不活的行（新加的、生了又死的）记录里只记号
    const leaving = new Set<number>();
    flips.forEach((r, k) => { if (bits[k] === 1) leaving.add(r); });
    const cells: Rec["per"][number]["cells"] = [];
    const startCols = colsAtStart(tab, base);
    // 同样连被拿掉、被换掉的列也比
    const colsHere = new Set<Col>([...tab._cols.values(), ...startCols, ...[...base.cells.keys()].filter((c) => c.tab === tab)]);
    for (const col of colsHere) {
      const atStart = startCols.has(col);
      const bk = base.cells.get(col), w = col.w;
      // 攒在定长的数组里（够装下账上的行 + 搬走的行；第二十五刀第 3 段），最后交刚好这么长的一份
      const cap = (bk ? bk.n : 0) + (atStart ? leaving.size : 0);
      const rows = new Int32Array(cap), vals = TYPES[col.spec.type].make(cap * w), hs = col.has ? new Uint8Array(cap) : null;
      let m = 0;
      const take = (r: number, src: ArrayLike<number>, off: number, h: number) => { rows[m] = r; for (let j = 0; j < w; j++) vals[m * w + j] = src[off + j]; if (hs) hs[m] = h; m++; };
      if (bk) for (let i = 0; i < bk.n; i++) {
        const r = bk.rows[i];
        if ((ab ? ab.before(r) : (tab._alive[r] ?? 0)) !== 1) continue;   // 这一步开头不活：记录里不带它的格子
        if ((atStart && leaving.has(r)) || (tab._alive[r] === 1 && rawDiffers(bk, i))) take(r, bk.vals, i * w, bk.hasBefore(i));
      }
      // 搬走的行：开头那时挂着的每一列（现在挂着的、这一步里被拿掉的）都搬进记录（账上记过的上面已经搬了；没记过 = 现在的就是开头的）
      if (atStart) for (const r of leaving) if (!bk || !bk.noted(r)) take(r, col.data, r * w, col.has ? col.has[r] : 1);
      if (m) cells.push({ col, rows: m === cap ? rows : rows.slice(0, m), vals: m === cap ? vals : vals.slice(0, m * w), has: hs ? (m === cap ? hs : hs.slice(0, m)) : null });
    }
    if (!cols.length && !colOrder && !cells.length && !flips.length) continue;
    rec.per.push({ tab, cols, colOrder, cells, alive: flips.length ? { rows: Int32Array.from(flips), bits: Uint8Array.from(bits) } : null });
  }
  return rec;
}

/** 乙（第五十八刀）：「活行 → 新号」的算法只有这一份，写成字节的那一头和填洞共用（性质：填完的号 = 写出去再读回来的号）。
 *  活行照原来的先后排紧：map[旧号] = 新号（不活的 = -1），keep[新号] = 旧号。随 end 涨。 */
export function liveRenumber(t: Pick<ArrayTable, "end" | "alive">): { readonly map: Int32Array; readonly keep: number[] } {
  const n = t.end, map = new Int32Array(n).fill(-1), keep: number[] = [];
  for (let i = 0; i < n; i++) if (t.alive(i)) { map[i] = keep.length; keep.push(i); }
  return { map, keep };
}

export interface ArrayTable {
  readonly name: string;
  readonly end: number;
  readonly count: number;
  /** 死行数：删掉、号还没让出来的行（第五十七刀：直到填洞之前都留着）。便宜，随时问。 */
  readonly dead: number;
  /** 一行占多少字节（活不活一格 + 每一列宽 × 每格字节 + 可空列的「有没有」一格）。不看容量；随列数涨，不随行数涨。 */
  readonly rowBytes: number;
  alive(row: number): boolean;
  columns(): readonly ColumnSpec[];
  /** 读出来的整列（end × width 个数）。有效期：只保到这张表下一次加行、加列之前；之后重新拿。只读，不许改。 */
  column(name: string): ReadonlyNumbers;
  /** optional 的列的「有没有」（end 个）；不是 optional = null。有效期同 column()。 */
  has(name: string): ReadonlyNumbers | null;
  /** 加 count 行，交回行号（第五十七刀：从 end 往后发，不找洞；删掉的号直到填洞之前都不再发）。values：列名 → 数（长度 = count × 那一列的宽，照交回的行号的先后）。
   *  每一个不是 optional 的列都必须给（count = 0 时不要求）；optional 的列给了 = 有值，没给 = 空着。
   *  缺了、给了不在的列、长度不对、数不合那一列的类型 = 抛，什么都没动。 */
  addRows(pass: WritePass, count: number, values?: Readonly<Record<string, ArrayLike<number>>>): number[];
  removeRows(pass: WritePass, rows: ArrayLike<number>): void;
  set(pass: WritePass, column: string, rows: ArrayLike<number>, values: ArrayLike<number>): void;
  /** 只许标成「没有」（has = false）；给 true = 抛，什么都没动。一格从空着变成有只有 set 这一条路。 */
  setHas(pass: WritePass, column: string, rows: ArrayLike<number>, has: boolean): void;
  /** 不是 optional 的列：表里有行（end > 0）就必须带 data（end × 宽个数），不带 = 抛。optional 的列不带 data = 每一行空着。 */
  addColumn(pass: WritePass, spec: ColumnSpec, data?: ArrayLike<number>): void;
  removeColumn(pass: WritePass, name: string): void;
  /** 成批直接改：先说要碰哪些行，表把这些行现在的值记进账，交出可以直接写的整列。只给 f64 的列。
   *  进门：这一列是 f64；每一行活着；optional 的列每一行得是「有」。写之前和 set 一样先经工件问一次（这一列的写的口，第八刀第 2 节）。 */
  touch(pass: WritePass, column: string, rows: ArrayLike<number>): TouchView;
}

/** 成批改的视图。 */
class Touch implements TouchView {
  /** @internal */ readonly _a: Arrays;
  /** @internal */ readonly _col: Col;
  private readonly _rows: Int32Array;
  private readonly _data: Float64Array;
  /** @internal */ _valid = true;
  constructor(a: Arrays, col: Col, rows: Int32Array) {
    this._a = a; this._col = col; this._rows = rows;
    this._data = (col.data as Float64Array).subarray(0, col.tab.end * col.w);
  }
  get column(): string { return this._col.spec.name; }
  get width(): number { return this._col.w; }
  get rows(): Int32Array { return this._rows; }
  get valid(): boolean { return this._valid; }
  get data(): Float64Array {
    if (!this._valid) throw new Error(`arrays ${this._a.name}.${this._col.tab.name} touch ${this._col.spec.name}: this view is no longer valid (a mark, a rewind, a publish, the end of the step, or rows / columns added or removed); touch again`);
    return this._data;
  }
}

class Tab implements ArrayTable {
  readonly name: string;
  private readonly _a: Arrays;
  /** @internal */ _alive: Uint8Array;
  /** @internal */ _cols = new Map<string, Col>();
  private _cap: number;
  private _end: number;
  private _count: number;
  /** 死行数（活不活那一格 = 2 的行；第五十七刀）。 */
  private _dead = 0;
  /** @internal 活不活的账：按行的号和在那本账里的位置，一种账一条。 */ readonly _aliveStamps = new Stamps();
  /** @internal */ readonly _alivePos = new Stamps();
  /** @internal 按行的号现在是哪一代。 */ _gen(): number { return this._a._gen; }
  /** @internal */ _capacity(): number { return this._cap; }
  /** @internal 写之前交给核心的 where（表那一级：column = null）。 */ readonly _site: ArraysWriteSite;
  constructor(a: Arrays, name: string, rows: number) {
    this._a = a; this.name = name; this._cap = Math.max(4, rows); this._site = Object.freeze({ table: name, column: null });
    this._alive = new Uint8Array(this._cap); this._alive.fill(1, 0, rows);
    this._end = rows; this._count = rows;
  }
  get end(): number { return this._end; }
  get count(): number { return this._count; }
  /** 死行数：删掉、号还没让出来的行（第五十七刀：直到填洞之前都留着）。 */
  get dead(): number { return this._dead; }
  /** 一行占多少字节：活不活一格 + 每一列（宽 × 每格字节，可以空着的列多一格「有没有」）。不看容量。 */
  get rowBytes(): number { let n = 1; for (const c of this._cols.values()) n += c.w * ELEM_BYTES[c.spec.type] + (c.has ? 1 : 0); return n; }
  alive(row: number): boolean { return this._alive[row] === 1 && row < this._end; }
  columns(): readonly ColumnSpec[] { return [...this._cols.values()].map((c) => c.spec); }
  column(name: string): ReadonlyNumbers { const c = this._col(name); return c.data.subarray(0, this._end * c.w); }
  has(name: string): ReadonlyNumbers | null { const c = this._col(name); return c.has ? c.has.subarray(0, this._end) : null; }

  private _col(name: string): Col { const c = this._cols.get(name); if (!c) throw new Error(`arrays ${this._a.name}.${this.name}: no column ${name}`); return c; }
  /** @internal 现在挂在 arrays 里叫这个名字的那张表（落定时查用）。 */
  _a_tables(): Tab | undefined { return this._a._tables.get(this.name); }
  private _live(what: string): void { if (this._a._tables.get(this.name) !== this) throw new Error(`arrays ${this._a.name}.${this.name}: ${what} on a table that has been taken out of arrays ${this._a.name}`); }
  /** 写之前：交核心这一下写在哪（表那一级的 = 表自己那一份；对着一列的 = 那一列自己那一份）。 */
  private _before(pass: WritePass, site: ArraysWriteSite, what: string): void { this._a._wp.beforeWrite(this._a, pass, site, `arrays ${this._a.name}.${this.name} ${what}`); this._a._checkFrozen(this.name, what); }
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

  /** 行号只增（第五十七刀，定义稿 ai-docs/20261127-rows-only-grow-central-compaction-definition.md）：新行的号 = 末尾往后，不找洞；
   *  删掉的号不让出来，直到填洞（换成排紧的新表）。新行的格 = values 给的；optional 的列没给 = 空着（第二十六刀）。 */
  addRows(pass: WritePass, count: number, values?: Readonly<Record<string, ArrayLike<number>>>): number[] {
    this._live("addRows");
    const where = `arrays ${this._a.name}.${this.name} addRows`;
    if (!Number.isInteger(count) || count < 0) throw new Error(`${where}: ${count} is not a non-negative integer`);
    // 先查完再动（第二十六刀）：给的列都在、长度和数对；count > 0 时每个不是 optional 的列都给了
    if (values !== undefined && (values === null || typeof values !== "object")) throw new Error(`${where}: values must be an object of column name → numbers, got ${show(values)}`);
    const given = values ?? {};
    for (const name of Object.keys(given)) {
      const col = this._cols.get(name);
      if (!col) throw new Error(`${where}: values for ${show(name)}, which is not a column of this table`);
      checkValues(col.spec, given[name], count * col.w, `${where} ${name}`);
    }
    if (count > 0) for (const col of this._cols.values()) if (!col.has && !Object.prototype.hasOwnProperty.call(given, col.spec.name)) throw new Error(`${where}: column ${col.spec.name} is not optional, so its values must come with the new rows (no default)`);
    this._before(pass, this._site, "addRows");
    // 代价只随要加的行数涨
    if (!count) return [];
    const rows: number[] = new Array(count);
    for (let i = 0; i < count; i++) rows[i] = this._end + i;
    this._a._dropViews(this);
    this._fit(rows[rows.length - 1] + 1);
    this._a._logPush({ t: "addRows", tab: this, rows });
    this._a._noteCur(this.name, "rows");
    for (const col of this._cols.values()) {
      const v = Object.prototype.hasOwnProperty.call(given, col.spec.name) ? given[col.spec.name] : null;
      if (v) rows.forEach((r, i) => writeRaw(this._a, col, r, v, i * col.w, 1, true));
      else { const z = new Float64Array(col.w); for (const r of rows) writeRaw(this._a, col, r, z, 0, 0, true); }   // 只有 optional 的列走到这里：空着
    }
    for (const x of rows) this._setAlive(x, 1);
    return rows;
  }
  removeRows(pass: WritePass, rows: ArrayLike<number>): void {
    this._live("removeRows");
    const rs = this._rowsOk(rows, "removeRows", true);
    this._before(pass, this._site, "removeRows");
    if (!rs.length) return;
    this._a._logPush({ t: "removeRows", tab: this, rows: rs });
    this._a._noteCur(this.name, "rows");
    for (const r of rs) this._setAlive(r, 2);
  }
  set(pass: WritePass, column: string, rows: ArrayLike<number>, values: ArrayLike<number>): void {
    this._live("set");
    const col = this._col(column), rs = this._rowsOk(rows, `set ${column}`, false);
    checkValues(col.spec, values, rs.length * col.w, `arrays ${this._a.name}.${this.name}.${column}`);
    this._before(pass, col.site, `set ${column}`);
    this._writeCells(col, rs, (i, buf) => { for (let j = 0; j < col.w; j++) buf[j] = values[i * col.w + j]; return 1; }, values);
  }
  setHas(pass: WritePass, column: string, rows: ArrayLike<number>, has: boolean): void {
    this._live("setHas");
    const col = this._col(column);
    if (!col.has) throw new Error(`arrays ${this._a.name}.${this.name}: column ${column} is not optional`);
    // 只许标成「没有」（第二十六刀）：标成「有」= 那一格是没人写过的 0，等于默认数；从空着变成有只有 set 写值
    if (has !== false) throw new Error(`arrays ${this._a.name}.${this.name} setHas ${column}: only false is allowed (got ${show(has)}); a cell gets a value only through set`);
    const rs = this._rowsOk(rows, `setHas ${column}`, false);
    this._before(pass, col.site, `setHas ${column}`);
    // 「没有」的格里的数永远是 0：清成 0
    this._writeCells(col, rs, (_i, buf) => { for (let j = 0; j < col.w; j++) buf[j] = 0; return 0; });
  }
  touch(pass: WritePass, column: string, rows: ArrayLike<number>): TouchView {
    this._live("touch");
    const col = this._col(column);
    if (col.spec.type !== "f64") throw new Error(`arrays ${this._a.name}.${this.name} touch ${column}: only f64 columns (this one is ${col.spec.type})`);
    const rs = this._rowsOk(rows, `touch ${column}`, false);
    // 去重，照给的先后。严格递增 = 不可能有重复，原样用（_rowsOk 交回的本来就是新的一份；第二十五刀第 1 段）
    let out = rs, up = true;
    for (let i = 1; i < rs.length; i++) if (rs[i] <= rs[i - 1]) { up = false; break; }
    if (!up) {
      const seen = new Set<number>(), o: number[] = [];
      for (const r of rs) if (!seen.has(r)) { seen.add(r); o.push(r); }
      out = Int32Array.from(o);
    }
    if (col.has) for (const r of out) if (!col.has[r]) throw new Error(`arrays ${this._a.name}.${this.name} touch ${column}: row ${r} has no value (set it first)`);
    this._before(pass, col.site, `touch ${column}`);
    return this._a._touch(col, out);
  }
  /** fill 填好这一格的数、交回「有没有」。 */
  /** src 给了 = 每格的数就是 src 里那一段、「有」= 1（set 用）：行号严格递增时直接抄，连着的一段 typed array 整段抄（和逐格赋值同一套转换）。 */
  private _writeCells(col: Col, rs: Int32Array, fill: (i: number, buf: Float64Array, r: number) => number, src?: ArrayLike<number>): void {
    if (!rs.length) return;
    this._a._noteCur(this.name, "col", col.spec.name);
    const buf = new Float64Array(col.w);
    // 写紧一刀：行号严格递增（不会重复）= 三本账一趟记完、再整批写（和一行一行 writeRaw 记成一样、写成一样）；不然照旧一行一行
    let up = true;
    for (let i = 1; i < rs.length; i++) if (rs[i] <= rs[i - 1]) { up = false; break; }
    if (!up) { rs.forEach((r, i) => { const h = fill(i, buf, r); writeRaw(this._a, col, r, buf, 0, h, true); }); return; }
    col.tab._fit(rs[rs.length - 1] + 1, col);
    this._a._noteCells(col, rs);
    const w = col.w, d = col.data, has = col.has, n = rs.length;
    // 交进来的值和这一列共用一块内存（就是列自己的一段）：走原来那条路——每行先读进 buf 再写（一行里错开着重叠时，直接抄会读到刚写过的格）
    const shared = !!src && ArrayBuffer.isView(src) && (src as Typed).buffer === d.buffer;
    if (!src || shared) { for (let i = 0; i < n; i++) { const r = rs[i], h = fill(i, buf, r); for (let j = 0; j < w; j++) d[r * w + j] = buf[j]; if (has) has[r] = h; } return; }
    const typed = ArrayBuffer.isView(src) ? (src as Typed) : null;
    for (let i = 0; i < n; ) {
      let j = i + 1;
      while (j < n && rs[j] === rs[j - 1] + 1) j++;
      const r = rs[i];
      if (typed) d.set(typed.subarray(i * w, j * w), r * w);
      else for (let k = i * w, o = r * w, e = j * w; k < e; k++, o++) d[o] = src[k];
      if (has) has.fill(1, r, r + (j - i));
      i = j;
    }
  }
  addColumn(pass: WritePass, spec: ColumnSpec, data?: ArrayLike<number>): void {
    this._live("addColumn");
    const s = checkSpec(spec, `arrays ${this._a.name}.${this.name}`);
    if (this._cols.has(s.name)) throw new Error(`arrays ${this._a.name}.${this.name}: column ${s.name} is already there`);
    const w = s.width ?? 1;
    if (data !== undefined) checkValues(s, data, this._end * w, `arrays ${this._a.name}.${this.name}.${s.name}`);
    else if (!s.optional && this._end > 0) throw new Error(`arrays ${this._a.name}.${this.name} addColumn ${s.name}: the table has rows and the column is not optional, so it needs data (no default)`);
    this._before(pass, Object.freeze({ table: this.name, column: s.name }), `addColumn ${s.name}`);
    this._a._dropViews(this);
    const col = this._makeCol(s, data ?? new Float64Array(this._end * w), null, data !== undefined);
    this._a._logPush({ t: "addCol", tab: this, col });
    this._putCol(s.name, col, null);
  }
  removeColumn(pass: WritePass, name: string): void {
    this._live("removeColumn");
    const col = this._col(name);
    this._before(pass, col.site, `removeColumn ${name}`);
    this._a._dropViews(this);
    this._a._logPush({ t: "removeCol", tab: this, col, order: [...this._cols.keys()] });
    this._putCol(name, undefined, null);
  }

  /** @internal 造一列：data 的长度 = end × width；optional 的 has 没给 = hasDefault。 */
  _makeCol(spec: ColumnSpec, data: ArrayLike<number>, has: ArrayLike<number> | null, hasDefault: boolean): Col {
    const w = spec.width ?? 1, arr = TYPES[spec.type].make(this._cap * w);
    for (let i = 0; i < data.length; i++) arr[i] = data[i];
    let h: Uint8Array | null = null;
    if (spec.optional) { h = new Uint8Array(this._cap); if (has) for (let i = 0; i < has.length; i++) h[i] = has[i]; else if (hasDefault) h.fill(1, 0, this._end); }
    return { spec, w, data: arr, has: h, tab: this, site: Object.freeze({ table: this.name, column: spec.name }), stamps: new Stamps() };
  }
  /** @internal */ _putCol(name: string, col: Col | undefined, order: string[] | null): void {
    this._a._noteCol(this, name); this._a._noteCur(this.name, "cols", name);
    if (col) { this._fitCol(col); this._cols.set(name, col); } else this._cols.delete(name);
    if (order) this._reorderCols(order);
  }
  /** @internal */ _reorderCols(order: readonly string[]): void {
    const m = new Map<string, Col>();
    for (const n of order) { const c = this._cols.get(n); if (c) m.set(n, c); }
    for (const [n, c] of this._cols) if (!m.has(n)) m.set(n, c);
    this._cols = m;
  }
  /** @internal 活不活那一格（第五十七刀）：0 = 没发过、1 = 活、2 = 死（删掉、号没让出来）。末尾 = 最后一个不是 0 的行之后——
   *  从这一格（真相）和撤销记录（它逐行记这一格的前后值）就算得出来，没有别的账。0 只出现在末尾之后：
   *  0 只由撤掉一次加行写回来，撤销照先后倒着来，撤的总是最后发的那几个号（devChecks 查）。 */
  _setAlive(r: number, v: number): void {
    const was = r < this._cap ? this._alive[r] : 0;
    if (was === v) return;
    this._a._noteAlive(this, r);
    this._fit(r + 1);
    this._alive[r] = v;
    this._count += (v === 1 ? 1 : 0) - (was === 1 ? 1 : 0);
    this._dead += (v === 2 ? 1 : 0) - (was === 2 ? 1 : 0);
    if (v !== 0) { if (r >= this._end) this._end = r + 1; }
    else while (this._end > 0 && this._alive[this._end - 1] === 0) this._end--;
  }
  /** @internal 收回一个没留下记录的号（落定时那一步什么都没留下；见 seal）。不记账：那一步的账随即扔掉。 */
  _unissue(r: number): void {
    this._alive[r] = 0; this._dead--;
    while (this._end > 0 && this._alive[this._end - 1] === 0) this._end--;
  }
  /** @internal 乙（第五十八刀，施工中）：填洞——活行照先后挪到 0..keep.length（keep[新号] = 旧号，liveRenumber 交的），新末尾之后每格清 0、号回到没发过。
   *  不记账：只由 Arrays 的填洞和对调叫，记录里记着让出来的号（甲之后死行每格是 0，退回去只要号）。keep 升序且 keep[i] ≥ i，所以从小往大挪不会盖掉还没挪的。 */
  _packForward(keep: readonly number[]): void {
    const n = keep.length, end = this._end;
    // 末尾以内只有活（1）和死（2）：让出来的号一律是死，记录只记号
    for (let r = 0; r < end; r++) if (this._alive[r] !== 1 && this._alive[r] !== 2) throw new Error(`arrays ${this._a.name}.${this.name}: row ${r} below the end ${end} is ${this._alive[r]}, neither alive nor dead`);
    for (const c of this._cols.values()) {
      const w = c.w, d = c.data, h = c.has;
      for (let i = 0; i < n; i++) { const r = keep[i]; if (r === i) continue; for (let j = 0; j < w; j++) d[i * w + j] = d[r * w + j]; if (h) h[i] = h[r]; }
      d.fill(0, n * w, end * w); if (h) h.fill(0, n, end);
    }
    this._alive.fill(1, 0, n); this._alive.fill(0, n, end);
    this._end = n; this._count = n; this._dead = 0;
    this._shrink();
  }
  /** @internal 填洞挪完行之后（统筹 04:31 插的一件，user 批）：容量比新末尾大出一倍以上（cap > 2n，n = 0 也算）就缩到刚好装下 n 行，
   *  最少 4 行（同造表时的下限）；不另留余量：之后再加行，_fit 照常翻倍长（放回去那一下也是它长回去）。
   *  缩法（统筹 04:35 照 user 改：填洞是趁宽裕时提前做的，换的那一下新旧同时在可以接受）：一个数组一个数组地换，换完一个再换下一个，
   *  同时在的最多是一个数组的新旧两份。能过户就过户：ArrayBuffer.prototype.transfer(新字节数) 把底下那块内存给新长度的数组（旧的当场作废、长度变 0）；
   *  过不了户（环境里没有 transfer，或这个数组不独占自己那块内存——这张表的数组都是 make 现造的，按说不会）就 slice 抄一份新长度的。两条路都缩。
   *  活不活那一列、每一列的数、「有没有」都缩，_cap 跟着改。
   *  拿着旧数组的：成批改的视图填洞时已经扔了（packRows 和撤销、重做都先 _dropViews），照片本来就重拍；column() / has() 交出去的一截本来就是现拿现用。
   *  记号的数组（stampsFor）长度不小于容量就行，缩了之后只是偏长，不用动。 */
  private _shrink(): void {
    const n = this._end, to = Math.max(4, n);
    if (this._cap <= 2 * n || to >= this._cap) return;
    type Movable = ArrayBuffer & { transfer?: (len: number) => ArrayBuffer; readonly resizable?: boolean };
    const move = <T extends Typed>(x: T, len: number): T => {
      const b = x.buffer as Movable;
      if (typeof b.transfer === "function" && !b.resizable && x.byteOffset === 0 && b.byteLength === x.byteLength) return new (x.constructor as new (b: ArrayBuffer) => T)(b.transfer(len * x.BYTES_PER_ELEMENT));
      return x.slice(0, len) as T;
    };
    this._alive = move(this._alive, to);
    for (const c of this._cols.values()) { c.data = move(c.data, to * c.w); if (c.has) c.has = move(c.has, to); }
    this._cap = to;
  }
  /** @internal 乙：填洞的反——把让出来的号（升序）放回去，活行搬回原号（从大往小挪），放回去的号每格是 0、一律是死（2：末尾以内只有活和死，进门断言过）。不记账。 */
  _putBack(freed: Int32Array, oldEnd: number): void {
    const n = this._end;
    if (n !== this._count || n + freed.length !== oldEnd) throw new Error(`arrays ${this._a.name}.${this.name}: putting back ${freed.length} row numbers onto ${n} rows does not give the end ${oldEnd}`);
    this._fit(oldEnd);
    const keep = new Int32Array(n);
    for (let r = 0, k = 0, f = 0; r < oldEnd; r++) { if (f < freed.length && freed[f] === r) { f++; continue; } keep[k++] = r; }
    for (const c of this._cols.values()) {
      const w = c.w, d = c.data, h = c.has;
      for (let i = n - 1; i >= 0; i--) { const r = keep[i]; if (r === i) continue; for (let j = 0; j < w; j++) d[r * w + j] = d[i * w + j]; if (h) h[r] = h[i]; }
      for (const r of freed) { d.fill(0, r * w, r * w + w); if (h) h[r] = 0; }
    }
    this._alive.fill(1, 0, oldEnd);
    for (const r of freed) this._alive[r] = 2;
    this._end = oldEnd; this._count = n; this._dead = freed.length;
  }
  /** @internal 乙：一列行号照对照改（map[旧号] = 新号；不活的行、空着的格不动）。指着的不在对照里 = 抛（是元婴自己的毛病）；先 check = true 只查不改。 */
  _remapIndex(name: string, map: ArrayLike<number>, check: boolean): void {
    const c = this._col(name), w = c.w, d = c.data, h = c.has;
    for (let r = 0; r < this._end; r++) {
      if (this._alive[r] !== 1 || (h && h[r] !== 1)) continue;
      for (let j = 0; j < w; j++) {
        const v = d[r * w + j], to = v >= 0 && v < map.length ? map[v] : -1;
        if (to < 0) throw new Error(`arrays ${this._a.name}.${this.name}.${name}: row ${r} holds ${v}, which is not a live row of the table being packed`);
        if (!check) d[r * w + j] = to;
      }
    }
  }
  /** @internal devChecks：0 只出现在末尾之后。 */
  _checkZerosAtTail(): void {
    for (let r = 0; r < this._end; r++) if (this._alive[r] === 0) throw new Error(`arrays ${this._a.name}.${this.name}: row ${r} was never issued but sits below the end ${this._end} (a 0 must only be after the end)`);
  }
  /** @internal 容量至少 n 行（只长；所有现有的列一起长。缩只在填洞之后，见 _shrink）。 */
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
    const d = TYPES[c.spec.type].make(this._cap * c.w); d.set(c.data);
    if (this._a._devChecks) c.data.fill(c.spec.type === "f64" ? NaN : c.spec.type === "i32" ? 2147483647 : c.spec.type === "index" ? -1 : 255);   // 换下来的旧数组填毒值
    c.data = d;
    if (c.has) { const h = new Uint8Array(this._cap); h.set(c.has); if (this._a._devChecks) c.has.fill(255); c.has = h; }
  }
  /** @internal */ _bytes(): number { let n = this._alive.byteLength; for (const c of this._cols.values()) n += c.data.byteLength + (c.has?.byteLength ?? 0); return n; }
}
