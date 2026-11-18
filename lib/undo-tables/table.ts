// lib/undo-tables/table.ts —— 内存里的表（数据层，第 2 集刀 1）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 接口提案 ai-docs/20261117-base-interface-proposal.md 1.2 / 1.3；扣旧值的做法 = 刀 0 回答第 5 问；施工单第十二节第 1、5 条。
//
// 一张表 = 一份声明 + 一组等长的列 + 一列藏着的「活着」。
// · 行不挪：删一行把「活着」写成 0，整行的格都扣进记录（施工单第十三节红一）。死掉的行里留着的值没有意义：
//   复活一行时（撤销让删掉的行回来、重做让加的行回来）值全从记录里来；存盘不写。
//   所以加行时也把那个空位整行扣下：扣下的旧值本身没有意义，只是让这一行在记录里占着位置，重做时新值从记录里回来。
// · 新行取最靠前的空位（两层位图）。空位 = 死了 ∧ 没人指着：还被指着的死行不给新行用，所以空位被用上时不可能还有引用指着它。
// · 被几处指着：被指着的表每行一个 32 位数，跟着写走（活着、有没有、引用列的值，任何一样变了都改它）；自检从头数一遍对。
// · lib/undo-tables 不认识「占位」（第十三节红二）：「没有」和 0 是两回事——可以没有的列写 0 = 有、值是 0；引用列写 0 = 指着第 0 行。
// · 扣旧值：每行常驻两样（这一行在哪一代被扣过、扣过哪几列的位图），每列一份日志（行号 + 旧值），只在第一次碰一格时扣。
//   一代 = 开一步、或者退回一次。新的一代里位图自动作废，日志的缓冲区复用。
// · 这一代新加的列、新加的块里的表：不扣（退回时整个拿掉）。
// · 撤销 / 重做 / 退回 / 取消 都走 _swapCells / _swapStructure：把记录里的值和表里的值对调，被几处指着、空位、end、count 跟着改。
// · 记号（第二段乙，提案第八节；取代刀 2 只增的计数）：每一列、每张表的行（=「活着」那一列）、每一块各一个记号，同记号 ⇒ 同内容。
//   写的时候只打一个「写过、还没铸」的标记（交给 Doc 记账：这一段第一次碰时记下开始时的记号），有人要记号时才铸新的；
//   一段结束时由 Doc 定：真变了的铸新的，写过又写回去的换回开始时的；退回、取消换回开始时的；撤销、重做和值一起对调。
//   「活着」变了（加行、删行）= 这张表每一列都算变了。可写的视图有效的期间，每次要记号都铸新的（经视图的写不走任何钩子）。
// · 视图（第十四节红四）：拿了可写的视图之后，这张表只许经这个视图写；经别的路写了任何东西（加行、删行、单格写、设成没有、
//   一次交一批值、加列、删列、再拿一个视图），之前交出去的视图全部失效。写之前查不过、当场抛的那一下没写，视图不失效。
// 本文件只 import ./decl.ts、./token.ts；和 doc.ts 之间只经 TablesHost 这个接口（不互相 import）。

import { mintToken, type Token } from "./token.ts";
import {
  type CellValue, type ColumnDecl, type ColumnType, type Grid, type TableDecl,
  allColumns, checkColumnDecl, checkBlockDecls, gridProblem, hasLoneSurrogate, isGuidText, isNumeric, numberProblem, widthOf,
} from "./decl.ts";

/** 只读的一串数：只有下标读和长度（答 4 第 2 层：没有下标赋值、没有 set / fill）。 */
export interface Numbers { readonly length: number; readonly [i: number]: number }
export type Guid = string;
type Store = Float64Array | Int32Array | Uint8Array;

/** 自检报的一条。code 是固定的英文短名，攻击清单按它预期。 */
export interface Issue {
  readonly code: "dangling-ref" | "ref-count" | "dup-guid" | "nan" | "range" | "has-but-value" | "bad-text" | "free-set" | "column-length";
  readonly block: string;
  readonly table: string;
  readonly row?: number;
  readonly column?: string;
  readonly detail: string;
}

/** Doc 交给表的那几样（table.ts 不 import doc.ts）。 */
export interface TablesHost {
  /** 现在是第几代（开一步、退回一次各加一；0 永远不是一代）。 */
  readonly _gen: number;
  readonly _devChecks: boolean;
  /** 写之前问：有没有开着的那一步、这张表所在的块还在不在文件里。不让 = 抛。 */
  _gate(step: unknown, table: Table): void;
  /** 这一代第一次动这张表。 */
  _noteTable(t: Table): void;
  /** 成批改交出了一个视图（落定时查 NaN、发布时失效）。 */
  _noteTouch(v: TouchView): void;
  /** 开发模式：表长大时换下的数组（下一次发布时查有没有人还往里写）。 */
  _retire(t: Table, column: string, arr: Store): void;
  /** 记号：这一列（c = null：只是这张表的列表换了）写过了，还没铸新的。这一段第一次碰时 Doc 记下开始时的记号。 */
  _dirty(t: Table, c: Column | null): void;
}

const EMPTY_INTS: readonly number[] = Object.freeze([] as number[]);
const EMPTY_BYTES: Uint8Array = Object.freeze(new Uint8Array(0)) as Uint8Array;
/** @internal 一列（或一段旧值）的格子大概占多少字节：每格按 16 算，bytes 的格再加它自己的长度。 */
export function valsBytes(vals: readonly unknown[]): number {
  let n = vals.length * 16;
  for (const v of vals) if (v instanceof Uint8Array) n += v.byteLength;
  return n;
}
const makeStore = (t: ColumnType, n: number): Store => (t === "f64" ? new Float64Array(n) : t === "i32" ? new Int32Array(n) : new Uint8Array(n));
const zeroVal = (t: ColumnType): unknown => (t === "ints" ? EMPTY_INTS : t === "bytes" ? EMPTY_BYTES : "");
const MIN_CAP = 8;

/** 一列（内部；不在公开接口里）。数组住在列对象上：删列 = 把整个对象交给记录，撤销时原样放回来。 */
export class Column {
  readonly decl: ColumnDecl;
  readonly name: string;
  readonly type: ColumnType;
  readonly width: number;
  readonly numeric: boolean;
  readonly optional: boolean;
  readonly isRef: boolean;
  /** 在表的「扣过哪几列」位图里的位置。一张表里只增不复用（删掉的列可能被撤销放回来）。 */
  readonly bit: number;
  readonly bornGen: number;
  data: Store | null = null;
  vals: unknown[] | null = null;
  has: Uint8Array | null = null;
  target: Table | null = null;
  active = true;
  cap = 0;
  /** 整数格的列：这一列自己的格子（新建 = 声明里的；装进来 = 文件里的）。别的列 = null。 */
  grid: Grid | null;
  /** 记号（同记号 ⇒ 同内容）。新列生下来铸一个；装载进来的由装的人给。 */
  tok: Token = mintToken();
  /** 写过、还没铸新的记号。 */
  dirty = false;
  /** 这一段开始时的记号（listGen 那一代第一次碰时记下）。 */
  segTok: Token = "";
  listGen = 0;
  // 这一代的日志（第一次碰一格时的旧值）。缓冲区跨代复用，只把长度归零。
  logGen = 0;
  logLen = 0;
  logRows: Int32Array = new Int32Array(0);
  logNum: Store | null = null;
  logVals: unknown[] | null = null;
  logHas: Uint8Array | null = null;

  constructor(decl: ColumnDecl, bit: number, bornGen: number) {
    this.decl = decl;
    this.name = decl.name;
    this.type = decl.type;
    this.width = widthOf(decl);
    this.numeric = isNumeric(decl.type);
    this.optional = !!decl.optional;
    this.isRef = decl.ref !== undefined;
    this.bit = bit;
    this.bornGen = bornGen;
    this.grid = decl.grid ? Object.freeze({ unit: decl.grid.unit, step: decl.grid.step, bits: decl.grid.bits }) : null;
  }

  /** 长到 cap（新的格 = 0 / 空 / 没有）。返回换下来的数组（开发模式要查）。 */
  ensure(cap: number): Store[] {
    if (cap <= this.cap) return [];
    const old: Store[] = [];
    if (this.numeric) {
      const d = makeStore(this.type, cap * this.width);
      if (this.data) { d.set(this.data as never); old.push(this.data); }
      this.data = d;
    } else {
      const v = new Array<unknown>(cap);
      const z = zeroVal(this.type);
      const n = this.vals ? this.vals.length : 0;
      for (let i = 0; i < n; i++) v[i] = this.vals![i];
      for (let i = n; i < cap; i++) v[i] = z;
      this.vals = v;
    }
    if (this.optional) {
      const h = new Uint8Array(cap);
      if (this.has) { h.set(this.has); old.push(this.has); }
      this.has = h;
    }
    this.cap = cap;
    return old;
  }

  /** 把第 r 行现在的值记进这一代的日志。 */
  logPush(r: number): void {
    const n = this.logLen;
    if (n === this.logRows.length) this._growLog(Math.max(16, n * 2));
    this.logRows[n] = r;
    if (this.numeric) {
      const w = this.width, src = this.data!, dst = this.logNum!;
      for (let k = 0; k < w; k++) dst[n * w + k] = src[r * w + k];
    } else this.logVals![n] = this.vals![r];
    if (this.has) this.logHas![n] = this.has[r];
    this.logLen = n + 1;
  }

  private _growLog(cap: number): void {
    const rows = new Int32Array(cap); rows.set(this.logRows); this.logRows = rows;
    if (this.numeric) { const d = makeStore(this.type, cap * this.width); if (this.logNum) d.set(this.logNum as never); this.logNum = d; }
    else { const v = new Array<unknown>(cap); if (this.logVals) for (let i = 0; i < this.logVals.length; i++) v[i] = this.logVals[i]; this.logVals = v; }
    if (this.optional) { const h = new Uint8Array(cap); if (this.logHas) h.set(this.logHas); this.logHas = h; }
  }

  /** 日志缓冲区占的字节（第 9 条看它；不是进程内存）。 */
  logBytes(): number {
    return this.logRows.byteLength + (this.logNum ? this.logNum.byteLength : 0) + (this.logVals ? this.logVals.length * 8 : 0) + (this.logHas ? this.logHas.byteLength : 0);
  }
}

/** 一格的值，查过、规整过：数值列 = num（width 个数）+ has；别的 = val + has。 */
interface Norm { num: number[] | null; val: unknown; has: number }

/** 成批改的视图（答 4 第 3 层）。这一段结束（退回、落定、取消）、这张表加了行或删了行（含长大）/ 加列 / 删列 / 又拿了一个视图之后失效（第十三节红三）。 */
export class TouchView {
  /** 声明的行，去过重，照给的先后。 */
  readonly rows: Int32Array;
  readonly width: number;
  readonly column: string;
  /** @internal */ readonly _table: Table;
  /** @internal */ readonly _col: Column;
  /** @internal */ readonly _stamp: number;
  private _valid = true;

  constructor(table: Table, col: Column, rows: Int32Array, stamp: number) {
    this._table = table; this._col = col; this.rows = rows; this.width = col.width; this.column = col.name; this._stamp = stamp;
  }
  get valid(): boolean { return this._valid; }
  /** 可以直接写的整列数组，只许写 rows 里的行（写到别的行 = 最晚在下一次发布时被开发模式的比对抓到）。失效之后取它 = 抛。 */
  get data(): Float64Array {
    if (!this._valid) throw new Error(`touch view of ${this._table.name}.${this.column} is no longer valid (the segment ended, or the table added / deleted rows or changed columns, or a newer view was taken); touch again`);
    return this._col.data as Float64Array;
  }
  /** 经句柄写一行（当场查：视图还有效、这一行声明过）。不查 NaN（发布时查，第十二节第 5 条）。 */
  set(row: number, values: number | ArrayLike<number>): void {
    const d = this.data;
    const st = this._table._stampArr;
    if (!(row >= 0 && row < this._table._cap && st !== null && st[row] === this._stamp)) throw new Error(`touch view of ${this._table.name}.${this.column}: row ${row} was not declared in this touch`);
    const w = this.width;
    if (typeof values === "number") { if (w !== 1) throw new Error(`touch view of ${this._table.name}.${this.column}: width ${w} needs ${w} numbers`); d[row] = values; return; }
    if (values.length !== w) throw new Error(`touch view of ${this._table.name}.${this.column}: width ${w} needs ${w} numbers, got ${values.length}`);
    for (let k = 0; k < w; k++) d[row * w + k] = values[k];
  }
  /** @internal */ _invalidate(): void { this._valid = false; }
}

/** 一块里的表都在这；表的 ref 只指同一块里的表。 */
export class Block {
  readonly id: string;
  readonly kind: string;
  readonly tables: ReadonlyMap<string, Table>;
  /**
   * 只有一份字节的块（一张画、一份几何的包；第 2 集刀 3、施工单第十九节第 1 条）：没有表。
   * 交进来就归数据层，谁都不许再改（开发模式在每次发布时逐字节比，改了 = 抛）；要换 = Doc.replaceBytes，是一步。
   * 一组表的块 = null。
   */
  readonly bytes: Uint8Array | null;
  /** @internal 在不在文件里（撤销把它拿掉 / 放回来时改）。 */ _live = false;
  /** @internal 0 = 装载进来的（不是哪一步加的，每一代都要扣旧值）。 */ readonly _bornGen: number;
  /** @internal 记号：一组表的块 = 任何一列、任何一张表的行变了就换；整块字节的块 = 递进来的那个，永远不变（换字节 = 换一个块对象）。 */ _tok: Token;
  /** @internal */ _dirty = false;
  /** @internal */ _segTok: Token = "";
  /** @internal */ _listGen = 0;
  /** 记号（同记号 ⇒ 同内容）。写过、还没铸 → 现在铸一个新的；这一块的表上有可写的视图开着时，每次都铸新的。存盘时「没变的块从来源抄」看它。 */
  get token(): Token {
    if (this._dirty) {
      this._tok = mintToken();
      let views = false;
      for (const t of this.tables.values()) if (t._views.length) { views = true; break; }
      if (!views) this._dirty = false;
    }
    return this._tok;
  }

  constructor(id: string, kind: string, decls: readonly TableDecl[] | null, host: TablesHost, bornGen: number, bytes: Uint8Array | null = null, token?: Token) {
    if (typeof id !== "string" || !id) throw new Error("block id must be a non-empty string");
    if (typeof kind !== "string" || !kind) throw new Error(`block ${id}: kind must be a non-empty string`);
    if (token !== undefined && (typeof token !== "string" || !token)) throw new Error(`block ${id}: token must be a non-empty string`);
    if (bytes !== null && token === undefined) throw new Error(`block ${id}: a bytes block needs its token (lib/file-format computes it from the bytes)`);
    this.id = id; this.kind = kind; this._bornGen = bornGen;
    this._tok = token ?? mintToken();
    if (bytes !== null) {
      if (decls !== null) throw new Error(`block ${id}: a bytes block has no tables`);
      if (!(bytes instanceof Uint8Array)) throw new Error(`block ${id}: bytes must be a Uint8Array`);
      this.bytes = bytes;
      this.tables = new Map();
      return;
    }
    if (decls === null) throw new Error(`block ${id}: give the tables, or the bytes`);
    checkBlockDecls(decls);
    this.bytes = null;
    const m = new Map<string, Table>();
    for (const d of decls) m.set(d.name, new Table(d, this, host, bornGen));
    this.tables = m;
    for (const t of m.values()) t._resolveRefs();
  }
  /** @internal 这一块的表一共占多少字节（撤销记录攥着整份时，配额按它算）。 */
  _heldBytes(): number {
    let n = this.bytes ? this.bytes.byteLength : 0;
    for (const t of this.tables.values()) for (const c of t._allColumns()) n += (c.data ? c.data.byteLength : 0) + (c.vals ? valsBytes(c.vals) : 0) + (c.has ? c.has.byteLength : 0);
    return n;
  }
  /** @internal 装载完：每张被指着的表「被几处指着」从头数一遍，空位跟着定。 */
  _recountRefs(): void {
    const counts = new Map<Table, Int32Array>();
    for (const t of this.tables.values()) t._countRefs(counts);
    for (const t of this.tables.values()) if (t._rc) t._setRc(counts.get(t) ?? new Int32Array(t._cap));
  }
}

/** 装载用：一列现成的数组（数值列 = num，按行连着 width 个；文字 / GUID / 一串数 = vals；可以没有的列另给 has）+ 这一列的记号（文件的戳）
 *  + 整数格的列在文件里的格子（声明了 grid 的列必须给；别的列不许给）。 */
export interface LoadColumn {
  readonly num?: Float64Array | Int32Array | Uint8Array;
  readonly vals?: readonly unknown[];
  readonly has?: Uint8Array;
  readonly token: Token;
  readonly grid?: Grid;
}

export class Table {
  readonly decl: TableDecl;
  readonly name: string;
  readonly block: Block;
  /** @internal */ _host: TablesHost;
  /** @internal */ readonly _bornGen: number;
  /** @internal */ _cap = 0;
  /** @internal */ _end = 0;
  /** @internal */ _count = 0;
  /** @internal */ readonly _aliveCol: Column;
  /** @internal */ _cols: Column[];
  /** @internal */ _byName = new Map<string, Column>();
  /** @internal */ _guidCol: Column | null = null;
  /** @internal */ _refCols: Column[] = [];
  /** @internal 被几处指着；只有被指着的表才有。 */ _rc: Int32Array | null = null;
  // 空位：两层位图，1 = 空位（死了 ∧ 没人指着）。_freeHint = 下界（它前面的字都是 0）。
  private _free0 = new Uint32Array(0);
  private _free1 = new Uint32Array(0);
  private _freeHint = 0;
  // 扣旧值：每行常驻「在哪一代扣过」+「扣过哪几列」。第一次扣时才分配。
  private _nextBit = 1;   // 0 = 活着
  private _maskWords = 1;
  private _genArr: Int32Array | null = null;
  private _mask: Uint32Array | null = null;
  // 这一代动过什么
  /** @internal */ _touchGen = 0;
  /** @internal */ _touchedCols: Column[] = [];
  /** @internal */ _structGen = 0;
  /** @internal */ _colsAtGenStart: Column[] | null = null;
  private _endDirty = false;
  // 成批改
  /** @internal */ _views: TouchView[] = [];
  /** @internal */ _stampArr: Int32Array | null = null;
  private _stampN = 0;
  private _scratch = new Int32Array(4);

  constructor(decl: TableDecl, block: Block, host: TablesHost, bornGen: number) {
    this.decl = decl; this.name = decl.name; this.block = block; this._host = host; this._bornGen = bornGen;
    this._aliveCol = new Column({ name: "alive", type: "bool" }, 0, bornGen);
    this._cols = allColumns(decl).map((d) => new Column(d, this._nextBit++, bornGen));
    this._maskWords = Math.max(1, Math.ceil(this._nextBit / 32));
    if (decl.guid) this._guidCol = this._cols[0];
    this._grow(MIN_CAP);
    this._rebuildIndex();
  }

  /** @internal 一块里的表都建好之后：ref 列找到它指着的表，被指着的表备好「被几处指着」。 */
  _resolveRefs(): void {
    for (const c of this._cols) if (c.isRef) this._bindRef(c);
  }
  private _bindRef(c: Column): void {
    const t = this.block.tables.get(c.decl.ref!);
    if (!t) throw new Error(`table ${this.name} column ${c.name}: ref ${c.decl.ref} is not a table of block ${this.block.id}`);
    c.target = t;
    if (!t._rc) t._rc = new Int32Array(t._cap);
  }
  private _rebuildIndex(): void {
    this._byName.clear();
    for (const c of this._cols) this._byName.set(c.name, c);
    this._refCols = this._cols.filter((c) => c.isRef);
    if (this._scratch.length < this._refCols.length) this._scratch = new Int32Array(this._refCols.length * 2);
  }

  // ───────────── 读 ─────────────

  get end(): number { return this._end; }
  get count(): number { return this._count; }
  /** 这一列的记号（同记号 ⇒ 同内容）。写过、还没铸 → 现在铸一个新的；这一列上有可写的视图开着时，每次都铸新的。「活着」变了每一列都算变了。 */
  token(name: string): Token { return this._tokOf(this._mustCol(name)); }
  /** 这张表「有哪些行」的记号（加行、删行就换）。 */
  get rowsToken(): Token { return this._tokOf(this._aliveCol); }
  /** 整数格的列：它的格子（新建 = 声明里的；装进来 = 文件里的）。别的列 = null。 */
  grid(name: string): Grid | null { return this._mustCol(name).grid; }
  private _tokOf(c: Column): Token {
    if (c.dirty) {
      c.tok = mintToken();
      let view = false;
      for (const v of this._views) if (v._col === c) { view = true; break; }
      if (!view) c.dirty = false;
    }
    return c.tok;
  }
  alive(row: number): boolean { return row >= 0 && row < this._cap && this._aliveCol.data![row] === 1; }
  hasColumn(name: string): boolean { return this._byName.has(name); }
  get columns(): readonly ColumnDecl[] { return this._cols.map((c) => c.decl); }
  /** 整列，行号 × width + 分量。0 拷贝；表长大以后要重新取。空位那几格的值没有意义。 */
  col(name: string): Numbers {
    const c = this._mustCol(name);
    if (!c.numeric) throw new Error(`table ${this.name} column ${name} is ${c.type}; read it with text() / ints() / guid()`);
    return c.data!;
  }
  /** optional 列的「有没有」（0 / 1）。 */
  has(name: string): Numbers {
    const c = this._mustCol(name);
    if (!c.has) throw new Error(`table ${this.name} column ${name} is not optional`);
    return c.has;
  }
  text(name: string, row: number): string { const c = this._mustCol(name); if (c.type !== "text") throw new Error(`table ${this.name} column ${name} is ${c.type}, not text`); return c.vals![row] as string; }
  ints(name: string, row: number): readonly number[] { const c = this._mustCol(name); if (c.type !== "ints") throw new Error(`table ${this.name} column ${name} is ${c.type}, not ints`); return c.vals![row] as readonly number[]; }
  /** bytes 列的一格（表里的那一份，不拷：不许改它，要换就整格 set）。 */
  bytesAt(name: string, row: number): Uint8Array { const c = this._mustCol(name); if (c.type !== "bytes") throw new Error(`table ${this.name} column ${name} is ${c.type}, not bytes`); return c.vals![row] as Uint8Array; }
  guid(row: number): Guid { if (!this._guidCol) throw new Error(`table ${this.name} has no guid`); return this._guidCol.vals![row] as string; }
  /** 某一列（任何类型）的 guid 值。 */
  guidAt(name: string, row: number): Guid { const c = this._mustCol(name); if (c.type !== "guid") throw new Error(`table ${this.name} column ${name} is ${c.type}, not guid`); return c.vals![row] as string; }
  /** 这一行现在被几处指着（活着、有值的 ref 格才算）。 */
  refCount(row: number): number { return this._rc && row >= 0 && row < this._cap ? this._rc[row] : 0; }

  private _mustCol(name: string): Column {
    const c = this._byName.get(name);
    if (!c) throw new Error(`table ${this.name} has no column ${String(name)}`);
    return c;
  }

  // ───────────── 装载（Doc.loadBlock；不是一步）─────────────

  /**
   * @internal 刚建好的空表一次放进 n 行，行号 0..n-1 全活着。每个声明了的列都要给，数组的种类和长度要对
   * （f64 = Float64Array、i32 = Int32Array、u8 / bool = Uint8Array；不对 = 抛，不悄悄换算）。
   * 值本身在这里不查：整块装好之后跑一遍自检，不过就整份不要（Doc.loadBlock）。
   */
  _load(n: number, given: ReadonlyMap<string, LoadColumn>, rowsToken: Token): void {
    const where = `table ${this.name}`;
    if (!Number.isInteger(n) || n < 0) throw new Error(`${where}: load row count ${n} is not a count`);
    if (typeof rowsToken !== "string" || !rowsToken) throw new Error(`${where}: load needs the rows token`);
    for (const [k, g] of given) if (typeof g.token !== "string" || !g.token) throw new Error(`${where} column ${k}: load needs the column token`);
    if (this._count !== 0 || this._end !== 0) throw new Error(`${where}: load into a table that already has rows`);
    for (const k of given.keys()) if (!this._byName.has(k)) throw new Error(`${where}: load got unknown column ${k}`);
    for (const c of this._cols) {
      const g = given.get(c.name);
      if (!g) continue;
      if (c.decl.grid) {
        if (g.grid === undefined) throw new Error(`${where} column ${c.name}: a grid column loads with its grid from the file`);
        const p = gridProblem(g.grid); if (p) throw new Error(`${where} column ${c.name}: ${p}`);
      } else if (g.grid !== undefined) throw new Error(`${where} column ${c.name}: not a grid column, load got a grid`);
    }
    this._ensureCap(n);
    for (const c of this._cols) {
      const g = given.get(c.name);
      if (!g) throw new Error(`${where}: load is missing column ${c.name}`);
      if (c.numeric) {
        const want = c.type === "f64" ? Float64Array : c.type === "i32" ? Int32Array : Uint8Array;
        if (!(g.num instanceof want)) throw new Error(`${where} column ${c.name}: load wants a ${want.name}`);
        if (g.num.length !== n * c.width) throw new Error(`${where} column ${c.name}: load has ${g.num.length} numbers, ${n} rows × width ${c.width} wants ${n * c.width}`);
        (c.data as Float64Array).set(g.num as Float64Array);
      } else {
        if (!Array.isArray(g.vals) || g.vals.length !== n) throw new Error(`${where} column ${c.name}: load wants ${n} values`);
        for (let i = 0; i < n; i++) c.vals![i] = c.type === "ints" && Array.isArray(g.vals[i]) ? Object.freeze((g.vals[i] as number[]).slice()) : g.vals[i];
      }
      if (c.optional) {
        if (!(g.has instanceof Uint8Array) || g.has.length !== n) throw new Error(`${where} column ${c.name}: load wants a has array of ${n}`);
        c.has!.set(g.has);
      } else if (g.has !== undefined) throw new Error(`${where} column ${c.name}: not optional, load got a has array`);
    }
    const a = this._aliveCol.data!;
    for (let r = 0; r < n; r++) { a[r] = 1; this._setFree(r, false); }
    this._count = n;
    this._end = n;
    this._aliveCol.tok = rowsToken;
    for (const c of this._cols) {
      const g = given.get(c.name)!;
      c.tok = g.token;
      if (g.grid) c.grid = Object.freeze({ unit: g.grid.unit, step: g.grid.step, bits: g.grid.bits });
    }
  }
  /** @internal 装载完：「被几处指着」换成从头数出来的那一份，空位跟着定。 */
  _setRc(counted: Int32Array): void {
    const rc = new Int32Array(this._cap);
    rc.set(counted.subarray(0, this._cap));
    this._rc = rc;
    for (let r = 0; r < this._cap; r++) this._updFree(r);
  }

  // ───────────── 写（都要带着那一步）─────────────

  /** 加一行，取最靠前的空位。values 里没给的列填 fill；给了不认识的列名 = 当场抛、表没动。GUID 表必须给 guid。返回行号。 */
  addRow(step: unknown, values?: Readonly<Record<string, CellValue>>): number {
    this._host._gate(step, this);
    const given = values ?? {};
    if (typeof given !== "object" || given === null || Array.isArray(given)) throw new Error(`table ${this.name}: addRow values must be an object`);
    for (const k of Object.keys(given)) if (!this._byName.has(k)) throw new Error(`table ${this.name}: addRow got unknown column ${k}`);
    if (this._guidCol && given["guid"] === undefined) throw new Error(`table ${this.name}: addRow on a guid table needs a guid`);
    // 先把每一格都查完、规整好（一格不合 = 抛，表没动）。
    const norms: Norm[] = [];
    for (const c of this._cols) {
      const v = given[c.name];
      norms.push(v !== undefined ? this._norm(c, v) : this._fillNorm(c));
    }
    const r = this._lowestFree();
    this._invalidateViews();
    this._bumpAll();
    this._ensureCap(r + 1);
    this._fixEnd();
    // 整行扣下（旧值没有意义，只是让这一行在记录里占位：重做让它复活时，值从记录里来——第十三节红一）。
    // 先写格、最后才写「活着」（写之前它是死行，引用不算数）。
    for (let i = 0; i < this._cols.length; i++) this._capture(this._cols[i], r);
    this._capture(this._aliveCol, r);
    for (let i = 0; i < this._cols.length; i++) this._writeCell(this._cols[i], r, norms[i]);
    this._writeAlive(r, 1);
    this._fixEnd();
    return r;
  }

  /**
   * 删一行：整行的格都扣进记录（值留在原地，但死掉以后没有意义；复活时从记录里来——第十三节红一），再把「活着」写成 0。
   * 还被指着也可以删，但这一步落定时它必须没人指着（第十二节第 1 条）。这张表交出去的可写视图全部失效（红三）。
   */
  deleteRow(step: unknown, row: number): void {
    this._host._gate(step, this);
    if (!this.alive(row)) throw new Error(`table ${this.name}: row ${row} is not alive`);
    this._invalidateViews();
    this._bumpAll();
    for (let i = 0; i < this._cols.length; i++) this._capture(this._cols[i], row);
    this._capture(this._aliveCol, row);
    this._writeAlive(row, 0);
    this._fixEnd();
  }

  /** 改一格。当场查：行活着、类型对、范围对、不是 NaN、没有落单的代理项、ref 指着活着的行。「没有」只能写 null（可以没有的列）。不合 = 抛，表没动。 */
  set(step: unknown, name: string, row: number, value: CellValue): void {
    this._host._gate(step, this);
    const c = this._mustCol(name);
    if (!this.alive(row)) throw new Error(`table ${this.name}: row ${row} is not alive`);
    if (c === this._guidCol && (value === null || value === undefined)) throw new Error(`table ${this.name}: guid cannot be empty`);
    const n = this._norm(c, value);
    this._invalidateViews();
    this._bump(c);
    this._capture(c, row);
    this._writeCell(c, row, n);
  }

  /** 一次交一批值（整数的列走这条）：先把每一格都查完，全合才写；有一格不合 = 抛，表没动。可以没有的列：写了就是「有」（0 也是有）。 */
  setMany(step: unknown, name: string, rows: ArrayLike<number>, values: ArrayLike<number>): void {
    this._host._gate(step, this);
    const c = this._mustCol(name);
    if (!c.numeric) throw new Error(`table ${this.name} column ${name} is ${c.type}; setMany takes numeric columns`);
    const w = c.width, n = rows.length;
    if (values.length !== n * w) throw new Error(`table ${this.name} column ${name}: ${n} rows × width ${w} needs ${n * w} values, got ${values.length}`);
    for (let i = 0; i < n; i++) {
      const r = rows[i];
      if (!this.alive(r)) throw new Error(`table ${this.name}: row ${r} is not alive`);
      for (let k = 0; k < w; k++) {
        const x = values[i * w + k];
        const p = numberProblem(c.type, x);
        if (p) throw new Error(`table ${this.name} column ${name} row ${r}: ${p}`);
        if (c.isRef && !this._targetAlive(c, x)) throw new Error(`table ${this.name} column ${name} row ${r}: ${x} is not a live row of ${c.decl.ref}`);
      }
    }
    this._invalidateViews();
    this._bump(c);
    for (let i = 0; i < n; i++) {
      const r = rows[i];
      this._capture(c, r);
      const b = c.isRef ? this._contrib(c, r) : -1;
      const d = c.data!;
      for (let k = 0; k < w; k++) d[r * w + k] = values[i * w + k];
      if (c.has) c.has[r] = 1;
      if (c.isRef) this._adjust(c, b, this._contrib(c, r));
    }
  }

  /**
   * 成批改，只给 f64 列（第十二节第 5 条）：先声明行，表把旧值扣下（重复的行只扣一次），交出可直接写的视图。
   * 要改的行必须活着、这一列有值（第十三节红三），有一行不满足 = 当场抛、表没动；要给没有值的行写值，用 set / setMany。
   * 不是数的值在落定时查碰过的格。这张表上之前拿的视图同时失效（一帧只拿一次）。
   */
  touch(step: unknown, name: string, rows: ArrayLike<number>): TouchView {
    this._host._gate(step, this);
    const c = this._mustCol(name);
    if (c.type !== "f64") throw new Error(`table ${this.name} column ${name} is ${c.type}; touch is only for f64 columns (use set / setMany)`);
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!this.alive(r)) throw new Error(`table ${this.name}: touch row ${r} is not alive`);
      if (c.has && !c.has[r]) throw new Error(`table ${this.name} column ${name}: touch row ${r} has no value (set it first)`);
    }
    this._invalidateViews();
    this._bump(c);
    if (!this._stampArr || this._stampArr.length < this._cap) { const s = new Int32Array(this._cap); if (this._stampArr) s.set(this._stampArr); this._stampArr = s; }
    const stamp = ++this._stampN;
    const st = this._stampArr;
    const uniq = new Int32Array(rows.length);
    let m = 0;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (st[r] === stamp) continue;
      st[r] = stamp;
      uniq[m++] = r;
      this._capture(c, r);
    }
    const v = new TouchView(this, c, m === uniq.length ? uniq : uniq.slice(0, m), stamp);
    this._views.push(v);
    this._host._noteTouch(v);
    return v;
  }

  /** 加一列：每个活着的行填 fill（空位填 0）。同名 = 当场抛。非 optional 的 ref 列只能加在空表上。 */
  addColumn(step: unknown, decl: ColumnDecl): void {
    this._host._gate(step, this);
    checkColumnDecl(decl, this.name);
    if (this._byName.has(decl.name)) throw new Error(`table ${this.name}: column ${decl.name} already exists`);
    if (decl.ref !== undefined) {
      if (!this.block.tables.has(decl.ref)) throw new Error(`table ${this.name} column ${decl.name}: ref ${decl.ref} is not a table of block ${this.block.id} (across blocks use GUIDs)`);
      if (!decl.optional && this._count > 0) throw new Error(`table ${this.name} column ${decl.name}: a non-optional ref column cannot be added to a table that has rows (no value to fill)`);
    }
    if (decl.type === "guid" && !decl.optional && this._count > 0) throw new Error(`table ${this.name} column ${decl.name}: a non-optional guid column cannot be added to a table that has rows`);
    this._noteStruct();
    const c = new Column(decl, this._nextBit++, this._host._gen);
    this._ensureMaskWords();
    c.ensure(this._cap);
    if (this._count > 0) {
      const f = this._fillNorm(c);
      const alive = this._aliveCol.data!;
      if (!this._normIsZero(c, f)) for (let r = 0; r < this._cap; r++) if (alive[r]) this._store(c, r, f);
    }
    this._cols.push(c);
    this._rebuildIndex();
    if (c.isRef) this._bindRef(c);
    this._invalidateViews();
    this._bump(c);
  }

  /** 删一列：整列交给记录（不拷）。不存在 = 当场抛；guid 删不了。是 ref 列的话，被它指着的行的数跟着减。 */
  removeColumn(step: unknown, name: string): void {
    this._host._gate(step, this);
    const c = this._byName.get(name);
    if (!c) throw new Error(`table ${this.name}: no column ${String(name)} to remove`);
    if (c === this._guidCol) throw new Error(`table ${this.name}: ${name} comes with guid tables and cannot be removed`);
    this._noteStruct();
    this._setActive(c, false);
    this._cols = this._cols.filter((x) => x !== c);
    this._rebuildIndex();
    this._invalidateViews();
    this._host._dirty(this, null);   // 拿掉的列自己的内容没变（撤销放回来时还是那个记号），变的是这一块
  }

  // ───────────── 查值、规整 ─────────────

  private _targetAlive(c: Column, x: number): boolean {
    const t = c.target!;
    return Number.isInteger(x) && x >= 0 && x < t._cap && t._aliveCol.data![x] === 1;
  }

  /** 查一格的值、规整好；不合 = 抛。 */
  private _norm(c: Column, value: CellValue): Norm {
    const where = `table ${this.name} column ${c.name}`;
    if (value === null) {
      if (!c.optional) throw new Error(`${where}: null (no value) needs an optional column`);
      return this._zeroNorm(c);
    }
    if (value === undefined) throw new Error(`${where}: value is missing`);
    if (c.numeric) {
      const w = c.width;
      let nums: number[];
      if (typeof value === "number") { if (w !== 1) throw new Error(`${where}: width ${w} needs ${w} numbers`); nums = [value]; }
      else if (Array.isArray(value)) { if (value.length !== w) throw new Error(`${where}: width ${w} needs ${w} numbers, got ${value.length}`); nums = value.slice(); }
      else throw new Error(`${where}: expected a number${w > 1 ? "s" : ""}`);
      for (const x of nums) { const p = numberProblem(c.type, x); if (p) throw new Error(`${where}: ${p}`); }
      if (c.isRef && !this._targetAlive(c, nums[0])) throw new Error(`${where}: ${nums[0]} is not a live row of ${c.decl.ref}`);
      return { num: nums, val: undefined, has: 1 };
    }
    if (c.type === "text") {
      if (typeof value !== "string") throw new Error(`${where}: expected a string`);
      if (hasLoneSurrogate(value)) throw new Error(`${where}: the text has a lone surrogate (not valid Unicode); it is not changed into another character`);
      return { num: null, val: value, has: 1 };
    }
    if (c.type === "guid") {
      if (!isGuidText(value)) throw new Error(`${where}: ${JSON.stringify(value)} is not a lowercase GUID`);
      return { num: null, val: value, has: 1 };
    }
    if (c.type === "bytes") {
      if (!(value instanceof Uint8Array)) throw new Error(`${where}: expected a Uint8Array`);
      return { num: null, val: value.length ? value.slice() : EMPTY_BYTES, has: 1 };   // 拷一份：交进来之后调的人再改也不影响表
    }
    // ints
    if (!Array.isArray(value)) throw new Error(`${where}: expected an array of integers`);
    for (const x of value) { const p = numberProblem("i32", x); if (p) throw new Error(`${where}: ${p}`); }
    return { num: null, val: Object.freeze((value as number[]).slice()), has: 1 };
  }
  private _zeroNorm(c: Column): Norm {
    return c.numeric ? { num: new Array<number>(c.width).fill(0), val: undefined, has: 0 } : { num: null, val: zeroVal(c.type), has: 0 };
  }
  private _fillNorm(c: Column): Norm {
    const f = c.decl.fill;
    if (c.isRef && !c.optional) throw new Error(`table ${this.name}: column ${c.name} (ref) has no fill; give the row`);
    if (c.type === "guid" && !c.optional && c !== this._guidCol) throw new Error(`table ${this.name}: column ${c.name} (guid) has no fill; give the value`);
    if (f === undefined || f === null) {
      const z = this._zeroNorm(c);
      if (!c.optional) z.has = 1;
      return z;
    }
    if (c.numeric) return { num: new Array<number>(c.width).fill(f as number), val: undefined, has: 1 };
    return { num: null, val: f, has: 1 };
  }
  private _normIsZero(c: Column, n: Norm): boolean {
    if (n.has && c.has) return false;
    if (c.numeric) return n.num!.every((x) => Object.is(x, 0));
    return c.type === "ints" ? (n.val as readonly number[]).length === 0 : c.type === "bytes" ? (n.val as Uint8Array).length === 0 : n.val === "";
  }

  // ───────────── 扣旧值 ─────────────

  private _allocCapture(): void {
    this._genArr = new Int32Array(this._cap);
    this._mask = new Uint32Array(this._cap * this._maskWords);
  }
  private _ensureMaskWords(): void {
    const need = Math.max(1, Math.ceil(this._nextBit / 32));
    if (need <= this._maskWords) return;
    if (this._mask) {
      const m = new Uint32Array(this._cap * need), old = this._mask, ow = this._maskWords;
      for (let r = 0; r < this._cap; r++) for (let k = 0; k < ow; k++) m[r * need + k] = old[r * ow + k];
      this._mask = m;
    }
    this._maskWords = need;
  }
  /** 这一代第一次碰这一格：把现在的值记进日志。这一代新加的列 / 表不扣。 */
  _capture(c: Column, r: number): void {
    const g = this._host._gen;
    if (c.bornGen === g || this._bornGen === g) return;
    if (!this._genArr) this._allocCapture();
    const ga = this._genArr!, m = this._mask!, w = this._maskWords, base = r * w;
    if (ga[r] !== g) { ga[r] = g; for (let k = 0; k < w; k++) m[base + k] = 0; }
    const wi = base + (c.bit >>> 5), b = 1 << (c.bit & 31);
    if ((m[wi] & b) !== 0) return;
    m[wi] |= b;
    this._noteTouched();
    if (c.logGen !== g) { c.logGen = g; c.logLen = 0; this._touchedCols.push(c); }
    c.logPush(r);
  }
  /** @internal 这一格这一代扣过没有（开发模式的比对用：扣过的格变了是记过账的）。 */
  _captured(c: Column, r: number): boolean {
    const g = this._host._gen;
    if (c.bornGen === g || this._bornGen === g) return true;
    if (!this._genArr || r >= this._cap || this._genArr[r] !== g) return false;
    return (this._mask![r * this._maskWords + (c.bit >>> 5)] & (1 << (c.bit & 31))) !== 0;
  }
  private _noteTouched(): void {
    const g = this._host._gen;
    if (this._touchGen !== g) { this._touchGen = g; this._touchedCols = []; this._host._noteTable(this); }
  }
  private _noteStruct(): void {
    this._noteTouched();
    const g = this._host._gen;
    if (this._structGen !== g) { this._structGen = g; this._colsAtGenStart = this._cols.slice(); }
  }

  // ───────────── 写一格（API 和对调共用：被几处指着、空位、end、count 跟着改）─────────────

  private _contrib(c: Column, r: number): number {
    if (!c.active) return -1;
    if (this._aliveCol.data![r] !== 1) return -1;
    if (c.has && c.has[r] !== 1) return -1;
    return c.data![r];
  }
  private _adjust(c: Column, before: number, after: number): void {
    if (before === after) return;
    const t = c.target!;
    if (before >= 0) t._rcAdd(before, -1);
    if (after >= 0) t._rcAdd(after, 1);
  }
  /** @internal */
  _rcAdd(r: number, d: number): void {
    if (r >= this._cap) return;   // 指到表外的垃圾值：两头都不算，自检报 dangling-ref
    if (!this._rc) this._rc = new Int32Array(this._cap);
    const before = this._rc[r], after = before + d;
    this._rc[r] = after;
    if ((before === 0) !== (after === 0)) this._updFree(r);
  }
  /** 写「活着」之前：这一行每个 ref 列现在指着谁。 */
  private _preRow(r: number): void {
    const rc = this._refCols, s = this._scratch;
    for (let i = 0; i < rc.length; i++) s[i] = this._contrib(rc[i], r);
  }
  private _postRow(r: number): void {
    const rc = this._refCols, s = this._scratch;
    for (let i = 0; i < rc.length; i++) this._adjust(rc[i], s[i], this._contrib(rc[i], r));
  }
  private _aliveBook(r: number, was: number, now: number): void {
    if (was === now) return;
    this._count += now - was;
    if (now) { if (r >= this._end) this._end = r + 1; }
    else if (r === this._end - 1) this._endDirty = true;
    this._updFree(r);
  }
  private _writeAlive(r: number, v: number): void {
    const a = this._aliveCol.data!;
    const was = a[r];
    this._preRow(r);
    a[r] = v;
    this._postRow(r);
    this._aliveBook(r, was, v);
  }
  /** 写一格（已经扣过、查过）。 */
  private _writeCell(c: Column, r: number, n: Norm): void {
    const b = c.isRef ? this._contrib(c, r) : -1;
    this._store(c, r, n);
    if (c.isRef) this._adjust(c, b, this._contrib(c, r));
  }
  private _store(c: Column, r: number, n: Norm): void {
    if (c.numeric) { const w = c.width, d = c.data!; for (let k = 0; k < w; k++) d[r * w + k] = n.num![k]; }
    else c.vals![r] = n.val;
    if (c.has) c.has[r] = n.has;
  }

  /**
   * @internal 把记录（或这一代的日志）里的 n 格和表里的对调：之后记录里放的是对调前表里的值。
   * 一份记录里同一格只出现一次，所以先后不要紧。退回 / 取消 = 拿日志对调；撤销 / 重做 = 拿记录对调。
   */
  _swapCells(c: Column, rows: Int32Array, num: Store | null, vals: unknown[] | null, has: Uint8Array | null, n: number): void {
    if (c.cap < this._cap && c.active) c.ensure(this._cap);
    const isAlive = c === this._aliveCol;   // 记号不在这里动：退回 / 取消由 Doc 换回开始时的，撤销 / 重做和记录里的一起对调
    const w = c.width;
    for (let i = 0; i < n; i++) {
      const r = rows[i];
      let b = -1, was = 0;
      if (isAlive) { this._preRow(r); was = c.data![r]; }
      else if (c.isRef) b = this._contrib(c, r);
      if (c.numeric) {
        const d = c.data!;
        for (let k = 0; k < w; k++) { const t = d[r * w + k]; d[r * w + k] = num![i * w + k]; num![i * w + k] = t; }
      } else { const t = c.vals![r]; c.vals![r] = vals![i]; vals![i] = t; }
      if (has) { const t = c.has![r]; c.has![r] = has[i]; has[i] = t; }
      if (isAlive) { this._postRow(r); this._aliveBook(r, was, c.data![r]); }
      else if (c.isRef) this._adjust(c, b, this._contrib(c, r));
    }
  }

  /** @internal 换整份列表（撤销加列 / 删列）。返回换下来的那一份。 */
  _swapStructure(other: Column[]): Column[] {
    const cur = this._cols;
    const keep = new Set(other), had = new Set(cur);
    for (const c of cur) if (!keep.has(c)) this._setActive(c, false);
    this._cols = other;
    for (const c of other) if (!had.has(c)) { c.ensure(this._cap); this._setActive(c, true); if (c.isRef && !c.target) this._bindRef(c); }
    this._rebuildIndex();
    this._invalidateViews();
    return cur;
  }
  private _setActive(c: Column, on: boolean): void {
    if (c.active === on) return;
    if (c.isRef && c.target) {
      if (!on) { for (let r = 0; r < this._cap; r++) { const t = this._contrib(c, r); if (t >= 0) c.target._rcAdd(t, -1); } c.active = false; }
      else { c.active = true; for (let r = 0; r < this._cap; r++) { const t = this._contrib(c, r); if (t >= 0) c.target._rcAdd(t, 1); } }
    } else c.active = on;
  }

  /** @internal 一段写完 / 对调完之后收 end。 */
  _fixEnd(): void {
    if (!this._endDirty) return;
    const a = this._aliveCol.data!;
    while (this._end > 0 && a[this._end - 1] !== 1) this._end--;
    this._endDirty = false;
  }

  /** @internal 这一代结束（退回、落定、取消）：视图失效、成批改的戳作废。 */
  _invalidateViews(): void {
    if (this._views.length) { for (const v of this._views) v._invalidate(); this._views = []; }
  }

  // ───────────── 记号：写的时候只打标记 ─────────────

  /** 这一列（和这一块）写过了。 */
  private _bump(c: Column): void { this._host._dirty(this, c); }
  /** 「活着」变了：这张表每一列都算变了。 */
  private _bumpAll(): void {
    this._host._dirty(this, this._aliveCol);
    for (const c of this._cols) this._host._dirty(this, c);
  }

  /** @internal 变动清单去重用：这一行在第 stamp 次清单里标过没有（标过 = false；没标过 = 标上、true）。 */
  _markRow(r: number, stamp: number): boolean {
    if (!this._markArr || this._markArr.length < this._cap) { const m = new Int32Array(this._cap); if (this._markArr) m.set(this._markArr); this._markArr = m; }
    if (this._markArr[r] === stamp) return false;
    this._markArr[r] = stamp;
    return true;
  }
  private _markArr: Int32Array | null = null;

  // ───────────── 空位、长大 ─────────────

  private _setFree(r: number, f: boolean): void {
    const w = r >>> 5, b = 1 << (r & 31);
    if (f) { this._free0[w] |= b; this._free1[w >>> 5] |= 1 << (w & 31); if (w < this._freeHint) this._freeHint = w; }
    else { this._free0[w] &= ~b; if (this._free0[w] === 0) this._free1[w >>> 5] &= ~(1 << (w & 31)); }
  }
  private _updFree(r: number): void {
    this._setFree(r, this._aliveCol.data![r] !== 1 && (!this._rc || this._rc[r] === 0));
  }
  /** 最靠前的空位；没有 = _cap（要长大）。 */
  private _lowestFree(): number {
    const f1 = this._free1, f0 = this._free0;
    for (let W = this._freeHint >>> 5; W < f1.length; W++) {
      const m = f1[W];
      if (m === 0) continue;
      const w = W * 32 + (31 - Math.clz32(m & -m));
      this._freeHint = w;
      const bits = f0[w];
      return w * 32 + (31 - Math.clz32(bits & -bits));
    }
    this._freeHint = f0.length;
    return this._cap;
  }
  private _ensureCap(need: number): void { if (need > this._cap) this._grow(Math.max(MIN_CAP, this._cap * 2, need)); }
  private _grow(cap: number): void {
    const old = this._cap;
    const retire = (name: string, arrs: Store[]) => { if (this._host._devChecks && old > 0) for (const a of arrs) this._host._retire(this, name, a); };
    retire("alive", this._aliveCol.ensure(cap));
    for (const c of this._cols) retire(c.name, c.ensure(cap));
    if (this._rc) { const x = new Int32Array(cap); x.set(this._rc); this._rc = x; }
    if (this._genArr) { const x = new Int32Array(cap); x.set(this._genArr); this._genArr = x; const m = new Uint32Array(cap * this._maskWords); m.set(this._mask!); this._mask = m; }
    if (this._stampArr) { const x = new Int32Array(cap); x.set(this._stampArr); this._stampArr = x; }
    const f0 = new Uint32Array(Math.ceil(cap / 32)); f0.set(this._free0);
    const f1 = new Uint32Array(Math.ceil(f0.length / 32)); f1.set(this._free1);
    this._free0 = f0; this._free1 = f1;
    this._cap = cap;
    for (let r = old; r < cap; r++) this._setFree(r, true);
    this._invalidateViews();
  }

  // ───────────── 自检 ─────────────

  /** @internal 这张表自己能查的（GUID 重不重复在这里查；被几处指着由 Doc 从头数一遍再比）。 */
  _selfCheck(out: Issue[], counted: Int32Array | null): void {
    const P = this.block.id, T = this.name;
    const push = (code: Issue["code"], detail: string, row?: number, column?: string) => out.push({ code, block: P, table: T, row, column, detail });
    const a = this._aliveCol.data!;
    const cap = this._cap;
    for (const c of [this._aliveCol, ...this._cols]) {
      if (c.numeric ? c.data!.length < cap * c.width : c.vals!.length < cap) push("column-length", `column ${c.name} is shorter than the table`, undefined, c.name);
      if (c.optional && (!c.has || c.has.length < cap)) push("column-length", `column ${c.name} has no has-array of table length`, undefined, c.name);
    }
    let count = 0, end = 0;
    const seen = new Map<string, number>();
    for (let r = 0; r < cap; r++) {
      if (a[r] !== 0 && a[r] !== 1) push("range", `alive is ${a[r]}`, r, "alive");
      if (a[r] === 1) { count++; end = r + 1; }
      const shouldFree = a[r] !== 1 && (!this._rc || this._rc[r] === 0);
      const isFree = (this._free0[r >>> 5] & (1 << (r & 31))) !== 0;
      if (shouldFree !== isFree) push("free-set", `slot ${r}: free bit ${isFree} but alive=${a[r]} refCount=${this._rc ? this._rc[r] : 0}`, r);
      if (this._rc && counted && this._rc[r] !== counted[r]) push("ref-count", `refCount ${this._rc[r]} but counting from scratch gives ${counted[r]}`, r);
      if (a[r] !== 1) continue;
      for (const c of this._cols) {
        const hasV = c.has ? c.has[r] : 1;
        if (c.has && hasV !== 0 && hasV !== 1) push("range", `has is ${hasV}`, r, c.name);
        if (c.numeric) {
          const w = c.width, d = c.data!;
          for (let k = 0; k < w; k++) {
            const x = d[r * w + k];
            if (Number.isNaN(x)) push("nan", `NaN at component ${k}`, r, c.name);
            else { const p = numberProblem(c.type, x); if (p) push("range", p, r, c.name); }
            if (!hasV && !Object.is(x, 0)) push("has-but-value", `value ${x} where there should be none`, r, c.name);
          }
          if (c.isRef && hasV) { const t = d[r]; if (!(t >= 0 && t < c.target!._cap && c.target!._aliveCol.data![t] === 1)) push("dangling-ref", `points at ${c.decl.ref} row ${t}, which is not alive`, r, c.name); }
        } else {
          const v = c.vals![r];
          if (c.type === "text") { if (typeof v !== "string") push("bad-text", `not a string`, r, c.name); else if (hasLoneSurrogate(v)) push("bad-text", `lone surrogate`, r, c.name); }
          else if (c.type === "ints") { if (!Array.isArray(v) || v.some((x) => numberProblem("i32", x) !== null)) push("range", `not a list of i32`, r, c.name); }
          else if (c.type === "guid" && hasV) { if (!isGuidText(v)) push("bad-text", `${JSON.stringify(v)} is not a lowercase GUID`, r, c.name); }
          else if (c.type === "bytes") { if (!(v instanceof Uint8Array)) push("range", `not a Uint8Array`, r, c.name); }
          const empty = c.type === "ints" ? Array.isArray(v) && v.length === 0 : c.type === "bytes" ? v instanceof Uint8Array && v.length === 0 : v === "";
          if (!empty && c !== this._guidCol && !hasV) push("has-but-value", `value where there should be none`, r, c.name);
        }
      }
      if (this._guidCol) {
        const g = this._guidCol.vals![r] as string;
        const prev = seen.get(g);
        if (prev !== undefined) push("dup-guid", `same GUID ${g} as row ${prev}`, r, "guid");
        else seen.set(g, r);
      }
    }
    if (count !== this._count) push("free-set", `count ${this._count} but ${count} rows are alive`);
    if (end !== this._end) push("free-set", `end ${this._end} but the last alive row is ${end - 1}`);
  }

  /** @internal 从头数：这张表的 ref 列各指着谁（加进 counts 里，按目标表分）。 */
  _countRefs(counts: Map<Table, Int32Array>): void {
    for (const c of this._refCols) {
      const t = c.target!;
      let arr = counts.get(t);
      if (!arr) { arr = new Int32Array(t._cap); counts.set(t, arr); }
      for (let r = 0; r < this._cap; r++) { const x = this._contrib(c, r); if (x >= 0 && x < t._cap) arr[x]++; }
    }
  }

  /** @internal 开发模式的比对、规模的数：每列的数组。 */
  _allColumns(): readonly Column[] { return [this._aliveCol, ...this._cols]; }
}
