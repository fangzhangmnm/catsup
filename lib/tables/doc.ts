// lib/tables/doc.ts —— 一个文件的全部表 + 一步（令牌）（底座，第 2 集刀 1）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 接口提案 ai-docs/20261117-base-interface-proposal.md 1.4 / 1.5；施工单第三、五节、第十二节。
//
// 令牌借画画内核（src/paint/kernel/.../workpiece.ts，那份拷贝不改）：
// · 整个文件的表合成内核的一个组件（kind "tables"）；内核的 Workpiece 子类只注册这一个。
// · 内核封好的步交给它的 HostedSteps，时间线（timeline.ts）当宿主；内核自带的栈不用。
// · 「退回」做在我们自己这边：把这一代的日志对调回去、换一代，内核的令牌一直开着。取消也走同一段对调，然后告诉内核取消（内核那边封出来是空的）。
// · Doc 一直强持有开着的那一步，所以内核「泄漏的令牌被回收后、下一次开令牌时悄悄回滚」那条路在这里走不到。
//
// 「忘了记账」四层（刀 0 回答第 4 问）：① 写只经表的方法，第一句问 _gate；② 读出去的整列类型上只读（Numbers）；
// ③ 成批改的视图是句柄，一段结束就失效；④ 开发模式：每次发布和每次开新的一步时和影子逐格比（这里），表长大时换下的数组也查。
//
// 落定前查（第十二节第 1、5 条；第十四节红四）：这一步死掉的行没人指着；经成批改碰过的格不是 NaN，标成「没有」的值是 0。
//   查不过 = CommitRefusedError，这一步只剩取消。
//
// 刀 2（施工单第六节、第十二节第 3 条）：
// · 计数：文件的钟（_clock）。表的每次写、每次对调拨一格，记到列、表、加工件上；整个文件那一个（version）不算工作台。
// · 一步进不进栈：写了表（封出来的记录不空），或者上层落定时说这一步算数（counts）。两样都没有 = 不进栈。
// · 内容号：只有碰过工作台以外的加工件的步才换一个新的；撤销回到那一步之前的、重做回到那一步之后的。改过了 = 现在的 ≠ 存盘时记下的。
// · host：开一步时交来一份、落定时再交一份；撤销交回前一份，重做交回后一份。底座不看它。
// · 变动清单（changes.ts）：落定、取消、退回、撤销、重做各发一份（onChanges），也是这几个方法的返回值。
// · 撤销、重做整步：组件里一张表一张表地翻，中间出错就把翻过的翻回去，再抛（时间线报 StepFlipError，什么都没动）。
//   只给测试用的出错口子 testFault 就插在每张表翻之前（第 18 条）。

import { Workpiece, WriteRefusedError, type CollectorComponent, type WriteToken } from "../../src/paint/kernel/src/backend/workpiece/workpiece.ts";
import { HostedSteps } from "../../src/paint/kernel/src/backend/workpiece/hosted-steps.ts";
import type { TableDecl } from "./decl.ts";
import { Piece, type Column, type Issue, type Table, type TablesHost, type TouchView } from "./table.ts";
import { Timeline, StepFlipError, type Command, type StepMeta, type TimelineDocHooks } from "./timeline.ts";
import { emptyChanges, piecesDiff, sameOld, tableChanges, type Changes, type OldCells, type TableChanges } from "./changes.ts";

export { WriteRefusedError };
export type { Command };

/** 底座只认这一种加工件的分类：工作台（选区这类）。碰它的步不换内容号，整个文件的计数也不算它。 */
export const WORKBENCH_KIND = "workbench";

export interface DocOptions {
  /** 开发和测试：每次发布、每次开新的一步时做影子比对（答 4 第 4 层）。正式运行关。 */
  readonly devChecks: boolean;
  /** 内核的令牌泄漏报警（令牌没落定 / 取消就被回收）。不给 = 内核默认（console.error）。 */
  readonly onTokenLeak?: (label?: string) => void;
  /** 撤销记录的配额（字节）。不给 = 128 MB（三维现在的数）。 */
  readonly quotaBytes?: number;
  /** 只给测试用的出错口子（第 18 条）：撤销 / 重做时，每张表翻之前调；抛 = 「这张表出错了」。正式运行永远不给。 */
  readonly testFault?: (where: { kind: "undo" | "redo"; table: string; nth: number }) => void;
}

export interface CommitProblem {
  readonly piece: string;
  readonly table: string;
  readonly row: number;
  readonly why: "still-referenced" | "nan" | "has-but-value";
  readonly column?: string;
}

/** 翻到一半出错、已经翻回去了（内部用，时间线换成 StepFlipError）。 */
class FlipRolledBack extends Error { readonly inner: unknown; constructor(inner: unknown) { super("rolled back"); this.inner = inner; } }

/** 落定被拒：这一步删掉的行还被指着，或者经成批改写进了不是数的值、标成「没有」的格里写了值。表原样不动，这一步只剩取消。 */
export class CommitRefusedError extends Error {
  readonly problems: readonly CommitProblem[];
  constructor(problems: readonly CommitProblem[]) {
    const head = problems.slice(0, 3).map((p) => `${p.piece}/${p.table} row ${p.row}${p.column ? ` column ${p.column}` : ""}: ${p.why}`).join("; ");
    super(`commit refused (${problems.length} problem${problems.length === 1 ? "" : "s"}): ${head}${problems.length > 3 ? "; …" : ""} — only cancel() is allowed now`);
    this.name = "CommitRefusedError";
    this.problems = problems;
  }
}

// ── 一步的记录（内核眼里是一条纯数据；对调自反：对调一次 = 撤销，再对调一次 = 重做）──
interface CellRec { col: Column; n: number; rows: Int32Array; num: Float64Array | Int32Array | Uint8Array | null; vals: unknown[] | null; has: Uint8Array | null }
interface TableRec { table: Table; cols: Column[] | null; cells: CellRec[] }
/** @internal 一步的记录。 */
export interface TablesRecord { pieces: Map<string, Piece> | null; tables: TableRec[]; counts: boolean; cells: number }

class TablesWorkpiece extends Workpiece {
  constructor(comp: CollectorComponent, sink: HostedSteps, onTokenLeak?: (label?: string) => void) {
    super({ undo: sink, onTokenLeak });
    this.register(comp, { undo: "recorded" });
  }
}

export class Step<H = unknown> {
  /** @internal */ readonly _doc: Doc<H>;
  /** @internal */ readonly _token: WriteToken;
  /** @internal */ _kernelTouched = false;
  /** @internal */ _state: "open" | "refused" | "closed" = "open";
  readonly command: Command;
  readonly hostBefore: H | undefined;
  /** 这一步里跑过的指令（第一条 = begin 时给的）。 */
  readonly commands: Command[];

  constructor(doc: Doc<H>, token: WriteToken, command: Command, host: H | undefined) {
    this._doc = doc; this._token = token; this.command = command; this.hostBefore = host; this.commands = [command];
  }
  /** open = 能写；refused = 落定被拒、只剩取消；closed = 落定或取消过了。 */
  get state(): "open" | "refused" | "closed" { return this._state; }
  /** 一步里的又一条指令（描述）。 */
  note(command: Command): void { this._doc._mustOpen(this, "note"); checkCommand(command); this.commands.push(command); }
  /** 退回这一步开始时的样子，令牌还开着（拖动的每一帧）。返回（也发布）这一下的变动清单。 */
  rewind(): Changes { return this._doc._rewind(this); }
  /**
   * 落定，进时间线。写了表、或者 counts（上层明说这一步算数，比如选区变了）→ 进栈；都没有 → 不进栈。
   * hostAfter = 撤销之后再重做时交回去的那一份。返回（也发布）这一步的变动清单。
   */
  commit(opts?: { counts?: boolean; label?: string; hostAfter?: H }): Changes { return this._doc._commit(this, opts); }
  /** 取消：退回去，不留痕迹，令牌关掉。落定被拒之后也走这里。返回（也发布）这一下的变动清单。 */
  cancel(): Changes { return this._doc._cancel(this); }
}

function checkCommand(c: Command): void {
  if (!c || typeof c.name !== "string" || !c.name) throw new Error("a command needs a non-empty name");
}

type Store = Float64Array | Int32Array | Uint8Array;
interface ColShadow { num: Store | null; vals: unknown[] | null; has: Uint8Array | null }
interface TableShadow { cap: number; cols: Map<Column, ColShadow> }

export class Doc<H = unknown> implements TablesHost, TimelineDocHooks {
  /** @internal 现在是第几代（开一步、退回一次各加一）。 */ _gen = 1;
  /** @internal */ readonly _devChecks: boolean;
  readonly timeline: Timeline<H>;
  /** 写门：照画画内核，按指令名问（以后修改锁接这里）。返回原因 = 不让。 */
  writeGate: ((commandName: string) => string | null) | null = null;

  private _pieces = new Map<string, Piece>();
  private _wp: TablesWorkpiece;
  private _comp: CollectorComponent;
  private _open: Step<H> | null = null;
  // 这一代动过的
  private _touchGen = 0;
  private _touchedTables: Table[] = [];
  private _piecesGen = 0;
  private _piecesAtGenStart: Map<string, Piece> | null = null;
  private _touches: TouchView[] = [];
  private _sealed: TablesRecord | null = null;
  // 开发模式
  private _shadow = new Map<Table, TableShadow>();
  private _retired: { t: Table; column: string; arr: Store; copy: Store }[] = [];
  // 计数、内容号、清单（刀 2）
  private _clock = 0;
  private _version = 0;
  private _contentId = 0;
  private _contentSeq = 0;
  private _savedContent = 0;
  private _listeners: ((c: Changes) => void)[] = [];
  private _testFault: DocOptions["testFault"];
  private _flipDir: "undo" | "redo" | null = null;
  private _flipChanges: Changes | null = null;

  constructor(opts: DocOptions) {
    this._devChecks = !!opts.devChecks;
    this._testFault = opts.testFault;
    this.timeline = new Timeline<H>(this, opts.quotaBytes ?? 128 * 1024 * 1024);
    const hosted = new HostedSteps(this.timeline);
    this.timeline._bind(hosted);
    this._comp = {
      kind: "tables",
      sealRecord: () => { const r = this._sealed; this._sealed = null; return r; },
      swapRecord: (rec) => this._applyRecord(rec as TablesRecord),
      recordBytes: (rec) => recordBytes(rec as TablesRecord, this._pieces),
      disposeRecord: () => { /* 记录里只有数组，交给 GC */ },
    };
    this._wp = new TablesWorkpiece(this._comp, hosted, opts.onTokenLeak);
    this._wp.writeGate = (label) => (this.writeGate ? this.writeGate(label ?? "") : null);
  }

  // ───────────── 加工件 ─────────────

  get pieces(): ReadonlyMap<string, Piece> { return this._pieces; }
  piece(id: string): Piece | undefined { return this._pieces.get(id); }

  /** 加一个一组表的加工件（比如新建一份几何），走那一步、能撤销。声明不合 / id 重了 = 抛，什么都没动。 */
  addPiece(step: Step<H>, id: string, kind: string, tables: readonly TableDecl[]): Piece {
    this._gate(step, null);
    if (this._pieces.has(id)) throw new Error(`piece ${id} already exists`);
    const p = new Piece(id, kind, tables, this, this._gen);
    this._notePieces();
    const m = new Map(this._pieces);
    m.set(id, p);
    this._setPieces(m);
    for (const t of p.tables.values()) t._stampBirth(p._version);
    return p;
  }
  /** 删一个加工件：整份交给记录（不拷）。 */
  removePiece(step: Step<H>, id: string): void {
    this._gate(step, null);
    if (!this._pieces.has(id)) throw new Error(`no piece ${id} to remove`);
    this._notePieces();
    const m = new Map(this._pieces);
    m.delete(id);
    this._setPieces(m);
  }
  private _notePieces(): void {
    if (this._piecesGen !== this._gen) { this._piecesGen = this._gen; this._piecesAtGenStart = this._pieces; }
  }
  private _setPieces(m: Map<string, Piece>): void {
    for (const p of this._pieces.values()) if (!m.has(p.id) || m.get(p.id) !== p) { p._live = false; this._tick(p); for (const t of p.tables.values()) t._invalidateViews(); }
    for (const p of m.values()) if (!p._live) { p._live = true; this._tick(p); }
    this._pieces = m;
  }

  // ───────────── 计数、内容号、清单（刀 2）─────────────

  /** @internal 文件的钟往前拨一格，记到这个加工件上；不是工作台的话整个文件那一个也记。 */
  _tick(p: Piece): number {
    const v = ++this._clock;
    p._version = v;
    if (p.kind !== WORKBENCH_KIND) this._version = v;
    return v;
  }
  /** 整个文件的计数（只增；工作台的加工件不算）。 */
  get version(): number { return this._version; }
  /** 内容号：只有碰过工作台以外的加工件的步才换；撤销、重做回到哪一步就是那一步的内容号。 */
  get contentId(): number { return this._contentId; }
  /** 改过了 = 现在的内容号 ≠ 存盘时记下的。 */
  isDirty(): boolean { return this._contentId !== this._savedContent; }
  /** 存盘之后调：记下现在的内容号。有一步开着 = 抛（开着的那一步还没落定，存下来的不是哪一个内容号）。 */
  markSaved(): void {
    if (this._open) throw new Error(`markSaved while a step is open (${this._open.command.name}); commit or cancel it first`);
    this._savedContent = this._contentId;
  }
  /** 每次发布都发（落定、取消、退回、撤销、重做）。返回 = 不再听。 */
  onChanges(cb: (c: Changes) => void): () => void {
    this._listeners.push(cb);
    return () => { this._listeners = this._listeners.filter((x) => x !== cb); };
  }
  private _publish(c: Changes): void { for (const l of this._listeners.slice()) l(c); }

  /** 这一段（开一步或上一次退回之后，到现在）的清单：旧值 = 这一代的日志。reverse = 退回、取消（先算、再对调回去）。 */
  private _segmentChanges(why: Changes["why"], reverse: boolean): Changes {
    const g = this._gen;
    const before = this._piecesGen === g && this._piecesAtGenStart ? this._piecesAtGenStart : this._pieces;
    const pd = piecesDiff(before, this._pieces);
    const was = new Set(before.values());
    const tables = new Map<Table, TableChanges>();
    for (const t of this._tablesThisGen()) {
      if (!t.piece._live || !was.has(t.piece)) continue;
      const olds: OldCells[] = [];
      for (const c of t._touchedCols) if (c.logGen === g && c.logLen) olds.push(logOf(c));
      const tc = tableChanges(t, olds, t._structGen === g ? t._colsAtGenStart : null, reverse);
      if (tc) tables.set(t, tc);
    }
    return { why, tables, piecesAdded: reverse ? pd.removed : pd.added, piecesRemoved: reverse ? pd.added : pd.removed };
  }

  // ───────────── 一步 ─────────────

  get openStep(): Step<H> | null { return this._open; }

  /** 拿令牌。同一个文件同时只有一步开着（第二步 = 当场抛）。写门不让 = WriteRefusedError。 */
  begin(command: Command, host?: H): Step<H> {
    checkCommand(command);
    if (this._open) throw new Error(`a step is already open (${this._open.command.name}); one step at a time per doc`);
    if (this._devChecks) this._devCompare("begin", false);
    const token = this._wp.begin(command.name);
    this._newGen();
    const s = new Step<H>(this, token, command, host);
    this._open = s;
    return s;
  }

  /** @internal 表的写都先问这里。 */
  _gate(step: unknown, table: Table | null): void {
    if (!(step instanceof Step)) throw new Error("tokenless write rejected: begin() a step and pass it to the write");
    if (step._doc !== this) throw new Error("write with a step of another doc");
    if (step._state === "refused") throw new Error("this step was refused at commit; only cancel() is allowed");
    if (step._state !== "open" || this._open !== step) throw new Error("write with a closed step (it was committed or cancelled)");
    if (table && !table.piece._live) throw new Error(`table ${table.name}: its piece ${table.piece.id} is not in the doc`);
    if (!step._kernelTouched) { this._wp._componentWrite(this._comp); step._kernelTouched = true; }
  }
  /** @internal */
  _mustOpen(step: Step<H>, what: string): void {
    if (step._doc !== this) throw new Error(`${what}: step of another doc`);
    if (step._state === "refused") throw new Error(`${what}: this step was refused at commit; only cancel() is allowed`);
    if (step._state !== "open" || this._open !== step) throw new Error(`${what}: the step is closed (committed or cancelled)`);
  }
  /** @internal */ _noteTable(t: Table): void {
    if (this._touchGen !== this._gen) { this._touchGen = this._gen; this._touchedTables = []; }
    this._touchedTables.push(t);
  }
  /** @internal */ _noteTouch(v: TouchView): void { this._touches.push(v); }
  /** @internal */ _retire(t: Table, column: string, arr: Store): void { this._retired.push({ t, column, arr, copy: arr.slice() as Store }); }

  private _newGen(): void {
    this._gen++;
    this._touchGen = this._gen;
    this._touchedTables = [];
    this._touches = [];
    this._piecesAtGenStart = null;
    this._sealed = null;
  }
  private _tablesThisGen(): Table[] { return this._touchGen === this._gen ? this._touchedTables : []; }
  private _endSegment(): void {
    for (const v of this._touches) v._invalidate();
    for (const t of this._tablesThisGen()) t._invalidateViews();
    this._touches = [];
  }

  /** 把这一代的日志对调回去（退回、取消共用）。 */
  private _rollback(): void {
    const g = this._gen;
    const tables = this._tablesThisGen();
    for (const t of tables) {
      if (t._structGen === g && t._colsAtGenStart) t._swapStructure(t._colsAtGenStart);
      for (const c of t._touchedCols) if (c.logGen === g) { t._swapCells(c, c.logRows, c.logNum, c.logVals, c.logHas, c.logLen); c.logLen = 0; }
    }
    if (this._piecesGen === g && this._piecesAtGenStart) this._setPieces(this._piecesAtGenStart);
    for (const t of tables) t._fixEnd();
    this._endSegment();
  }

  /** @internal */
  _rewind(step: Step<H>): Changes {
    this._mustOpen(step, "rewind");
    const ch = this._segmentChanges("rewind", true);
    this._rollback();
    this._newGen();
    if (this._devChecks) this._devCompare("rewind", false);
    this._publish(ch);
    return ch;
  }

  /** @internal */
  _cancel(step: Step<H>): Changes {
    if (step._doc !== this || this._open !== step || step._state === "closed") throw new Error("cancel: the step is closed (committed or cancelled)");
    const ch = this._segmentChanges("cancel", true);
    this._rollback();
    step._token.cancel();
    step._state = "closed";
    this._open = null;
    if (this._devChecks) this._devCompare("cancel", false);
    this._publish(ch);
    return ch;
  }

  /** @internal */
  _commit(step: Step<H>, opts?: { counts?: boolean; label?: string; hostAfter?: H }): Changes {
    this._mustOpen(step, "commit");
    const problems = this._commitProblems();
    if (problems.length) { step._state = "refused"; throw new CommitRefusedError(problems); }
    if (this._devChecks) this._devCompare("commit", true);
    const ch = this._segmentChanges("commit", false);
    const label = opts?.label ?? step.command.name;
    const before = this._piecesGen === this._gen && this._piecesAtGenStart ? this._piecesAtGenStart : this._pieces;
    const rec = this._seal(!!opts?.counts);
    let contentAfter = this._contentId;
    if (rec) {
      const touches = recordTouchesDoc(rec, before, this._pieces);
      if (touches) contentAfter = ++this._contentSeq;
      const meta: StepMeta<H> = { label, commands: step.commands.slice(), hostBefore: step.hostBefore, hostAfter: opts?.hostAfter, touchesDoc: touches, contentBefore: this._contentId, contentAfter };
      this.timeline._expect(meta);
      if (!step._kernelTouched) { this._wp._componentWrite(this._comp); step._kernelTouched = true; }
    }
    this._sealed = rec;
    try { step._token.commit({ label }); }
    finally { this._sealed = null; this.timeline._expect(null); }
    this._contentId = contentAfter;
    this._endSegment();
    step._state = "closed";
    this._open = null;
    if (this._devChecks) this._devRefresh();
    this._publish(ch);
    return ch;
  }

  /** 落定前查：这一步死掉的行没人指着（第十二节第 1 条）；经成批改写过的格不是 NaN（第 5 条）。代价只随这一步碰过的涨。 */
  private _commitProblems(): CommitProblem[] {
    const g = this._gen, out: CommitProblem[] = [];
    for (const t of this._tablesThisGen()) {
      if (t._bornGen === g) continue;
      const ac = t._aliveCol;
      if (ac.logGen !== g) continue;
      const a = ac.data!;
      for (let i = 0; i < ac.logLen; i++) { const r = ac.logRows[i]; if (a[r] !== 1 && t.refCount(r) > 0) out.push({ piece: t.piece.id, table: t.name, row: r, why: "still-referenced" }); }
    }
    for (const p of this._pieces.values()) {
      if (p._bornGen !== g) continue;
      for (const t of p.tables.values()) for (let r = 0; r < t._cap; r++) if (!t.alive(r) && t.refCount(r) > 0) out.push({ piece: p.id, table: t.name, row: r, why: "still-referenced" });
    }
    // 经成批改碰过的格（第十二节第 5 条、第十四节红四）：不是 NaN；标成「没有」的值必须是 0（拦手里留着裸数组绕过去写的）。
    for (const v of this._touches) {
      const t = v._table, c = v._col;
      if (!c.active || !t.piece._live) continue;
      const d = c.data!, w = c.width, has = c.has;
      for (const r of v.rows) {
        if (!t.alive(r)) continue;
        if (has && has[r] !== 1) {
          for (let k = 0; k < w; k++) if (!Object.is(d[r * w + k], 0)) { out.push({ piece: t.piece.id, table: t.name, row: r, column: c.name, why: "has-but-value" }); break; }
          continue;
        }
        for (let k = 0; k < w; k++) if (!Number.isFinite(d[r * w + k])) { out.push({ piece: t.piece.id, table: t.name, row: r, column: c.name, why: "nan" }); break; }
      }
    }
    return out;
  }

  /**
   * 封这一代（施工单第十三节红一：复活一行时，值全从记录里来）：
   * · 这一步里死掉的行（删行时整行扣过）：扣下的格全留着，没变也留——撤销让它复活时值从记录里来。
   * · 这一步里新生的行（加行时整行扣过）：同样全留着——重做让它复活时值从记录里来，不靠空位里留着的那一份
   *   （撤销之后、重做之前，空位可能被一个取消掉的或不留痕迹的步写过）。
   * · 这一步前后都死着的行：格一律丢掉（死行里的值没有意义；同一步里加了又删的不留痕迹，第 2 条）。
   * · 别的：和日志里一样的格丢掉。
   * 什么都没有、上层也没说算数 → null（不进栈）。
   */
  private _seal(counts: boolean): TablesRecord | null {
    const g = this._gen;
    const recs: TableRec[] = [];
    let cells = 0;
    for (const t of this._tablesThisGen()) {
      if (t._bornGen === g) continue;
      const cols = t._structGen === g && t._colsAtGenStart && !sameList(t._colsAtGenStart, t._cols) ? t._colsAtGenStart : null;
      const alive = t._aliveCol.data!;
      let aliveOld: Map<number, number> | null = null;
      const ac = t._aliveCol;
      if (ac.logGen === g) { aliveOld = new Map(); for (let i = 0; i < ac.logLen; i++) aliveOld.set(ac.logRows[i], ac.logNum![i]); }
      const crs: CellRec[] = [];
      for (const c of t._touchedCols) {
        if (c.logGen !== g || c.logLen === 0) continue;
        const log = logOf(c);
        const keep: number[] = [];
        for (let i = 0; i < c.logLen; i++) {
          const r = c.logRows[i];
          if (c !== ac) {
            const now = alive[r], old = aliveOld?.get(r) ?? now;
            if (old !== 1 && now !== 1) continue;
            if (old !== now) { keep.push(i); continue; }
          }
          if (sameOld(c, log, i, r)) continue;
          keep.push(i);
        }
        if (keep.length) { crs.push(copyEntries(c, keep)); cells += keep.length; }
      }
      if (cols || crs.length) recs.push({ table: t, cols, cells: crs });
    }
    const pieces = this._piecesGen === g && this._piecesAtGenStart && !sameMap(this._piecesAtGenStart, this._pieces) ? this._piecesAtGenStart : null;
    if (!recs.length && !pieces && !counts) return null;
    return { pieces, tables: recs, counts, cells };
  }

  /**
   * 内核翻步时调（撤销 = 对调一次，重做 = 再对调一次）。整步：一张表一张表地翻，中间出错就把翻过的按相反的顺序再对调一次
   * （对调自反 = 翻回去），然后抛 FlipRolledBack——内核的游标不动，时间线报 StepFlipError。翻完算这一下的变动清单。
   */
  private _applyRecord(rec: TablesRecord): TablesRecord {
    const dir = this._flipDir;
    const before = this._pieces;
    const done: TableRec[] = [];
    let piecesSwapped = false;
    try {
      if (rec.pieces) { const cur = this._pieces; this._setPieces(rec.pieces); rec.pieces = cur; piecesSwapped = true; }
      for (let i = 0; i < rec.tables.length; i++) {
        const tr = rec.tables[i];
        if (dir && this._testFault) this._testFault({ kind: dir, table: `${tr.table.piece.id}/${tr.table.name}`, nth: i });
        flipTable(tr, false);
        done.push(tr);
      }
    } catch (e) {
      try {
        for (let i = done.length - 1; i >= 0; i--) flipTable(done[i], true);
        if (piecesSwapped) { const cur = this._pieces; this._setPieces(rec.pieces!); rec.pieces = cur; }
      } catch (e2) {
        throw new Error(`undo/redo failed part way and rolling it back failed too; the tables are not trustworthy (${e2 instanceof Error ? e2.message : String(e2)})`);
      }
      throw new FlipRolledBack(e);
    }
    if (dir) this._flipChanges = this._recordChanges(dir, rec, before);
    return rec;
  }

  /** 翻完一份记录之后：记录里放的是翻之前的值（同形的旧值），拿它对现在。 */
  private _recordChanges(why: "undo" | "redo", rec: TablesRecord, before: ReadonlyMap<string, Piece>): Changes {
    const pd = piecesDiff(before, this._pieces);
    const was = new Set(before.values());
    const tables = new Map<Table, TableChanges>();
    for (const tr of rec.tables) {
      const t = tr.table;
      if (!t.piece._live || !was.has(t.piece)) continue;
      const tc = tableChanges(t, tr.cells, tr.cols, false);
      if (tc) tables.set(t, tc);
    }
    return { why, tables, piecesAdded: pd.added, piecesRemoved: pd.removed };
  }

  // ───────────── 时间线要的 ─────────────

  /** @internal */ _assertNoOpenStep(what: "undo" | "redo"): void {
    if (this._open) throw new Error(`${what} while a step is open (${this._open.command.name}); commit or cancel it first`);
  }
  /** @internal */
  _flip(dir: "undo" | "redo", run: () => void): Changes {
    if (this._devChecks) this._devCompare(dir, false);
    this._flipDir = dir;
    this._flipChanges = null;
    try { run(); }
    catch (e) {
      if (e instanceof FlipRolledBack) {
        if (this._devChecks) this._devCompare(`${dir} rolled back`, false);
        throw new StepFlipError(dir, e.inner);
      }
      throw e;
    } finally { this._flipDir = null; }
    const ch = this._flipChanges ?? emptyChanges(dir);
    this._flipChanges = null;
    return ch;
  }
  /** @internal */
  _afterFlip(contentId: number, changes: Changes): void {
    this._contentId = contentId;
    if (this._devChecks) this._devRefresh();
    this._publish(changes);
  }

  // ───────────── 开发模式的影子比对（答 4 第 4 层）─────────────

  private _liveTables(): Table[] { const out: Table[] = []; for (const p of this._pieces.values()) for (const t of p.tables.values()) out.push(t); return out; }

  private _devRefresh(): void {
    this._shadow = new Map();
    for (const t of this._liveTables()) {
      const cols = new Map<Column, ColShadow>();
      for (const c of t._allColumns()) cols.set(c, { num: c.data ? (c.data.slice() as Store) : null, vals: c.vals ? c.vals.slice() : null, has: c.has ? c.has.slice() : null });
      this._shadow.set(t, { cap: t._cap, cols });
    }
  }

  /** 表和上一次发布时的影子逐格比。allowCaptured = 这一代扣过的格可以变（落定时）；其余一律不许变（死行的格也一样：加行、删行都整行扣过）。 */
  private _devCompare(when: string, allowCaptured: boolean): void {
    const retired = this._retired;
    this._retired = [];
    for (const x of retired) {
      for (let i = 0; i < x.arr.length; i++) if (!Object.is(x.arr[i], x.copy[i])) throw new Error(`unrecorded write (${when}): piece ${x.t.piece.id} table ${x.t.name} column ${x.column} was written through an array the table replaced when it grew (index ${i}); fetch col() / touch again after the table grows`);
    }
    for (const t of this._liveTables()) {
      const sh = this._shadow.get(t);
      if (!sh) continue;
      for (const c of t._allColumns()) {
        const s = sh.cols.get(c);
        if (!s) continue;
        const n = Math.min(sh.cap, c.cap), w = c.width;
        for (let r = 0; r < n; r++) {
          let diff = false;
          if (s.num) { for (let k = 0; k < w; k++) if (!Object.is(s.num[r * w + k], c.data![r * w + k])) { diff = true; break; } }
          else if (s.vals && s.vals[r] !== c.vals![r]) diff = true;
          if (!diff && s.has && s.has[r] !== c.has![r]) diff = true;
          if (!diff) continue;
          if (allowCaptured && t._captured(c, r)) continue;
          throw new Error(`unrecorded write (${when}): piece ${t.piece.id} table ${t.name} column ${c.name} row ${r} changed without going through the table (a raw array write?)`);
        }
      }
    }
  }

  // ───────────── 自检、调试 ─────────────

  /** 完整自检（开发和测试用；正式运行不在热路径上调）。 */
  selfCheck(): Issue[] {
    const out: Issue[] = [];
    for (const p of this._pieces.values()) {
      const counts = new Map<Table, Int32Array>();
      for (const t of p.tables.values()) t._countRefs(counts);
      for (const t of p.tables.values()) t._selfCheck(out, t._rc ? (counts.get(t) ?? new Int32Array(t._cap)) : null);
    }
    return out;
  }

  /** 第 9 条用：现在记账的日志缓冲区占多少字节（不是进程内存）。 */
  debugLogBytes(): number {
    let sum = 0;
    for (const t of this._liveTables()) for (const c of t._allColumns()) sum += c.logBytes();
    return sum;
  }

  /** 测试用：下一次撤销 / 重做要翻的那一步的记录里有多少（格数、几张表、几处换了列）。没有 = null。 */
  debugRecordStats(dir: "undo" | "redo"): { cells: number; tables: number; structure: number; pieces: boolean; counts: boolean } | null {
    const s = this.timeline._peekKernel(dir);
    if (!s) return null;
    const rec = s.entries.find((e) => e.c === this._comp)?.data as TablesRecord | undefined;
    if (!rec) return null;
    return { cells: rec.cells, tables: rec.tables.length, structure: rec.tables.filter((t) => t.cols).length, pieces: !!rec.pieces, counts: rec.counts };
  }
}

// ───────────── 小工具 ─────────────

function sameList(a: readonly Column[], b: readonly Column[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
function sameMap(a: Map<string, Piece>, b: Map<string, Piece>): boolean {
  if (a.size !== b.size) return false;
  const ia = a.entries(), ib = b.entries();
  for (;;) {
    const x = ia.next(), y = ib.next();
    if (x.done || y.done) return !!x.done && !!y.done;
    if (x.value[0] !== y.value[0] || x.value[1] !== y.value[1]) return false;
  }
}
/** 一列这一代的日志，当成一串旧值。 */
function logOf(c: Column): OldCells { return { col: c, n: c.logLen, rows: c.logRows, num: c.logNum, vals: c.logVals, has: c.logHas }; }
/** 翻一张表的记录；back = 按相反的顺序再翻一次（翻回去）。 */
function flipTable(tr: TableRec, back: boolean): void {
  const t = tr.table;
  if (!back) {
    if (tr.cols) tr.cols = t._swapStructure(tr.cols);
    for (const cr of tr.cells) t._swapCells(cr.col, cr.rows, cr.num, cr.vals, cr.has, cr.n);
  } else {
    for (let i = tr.cells.length - 1; i >= 0; i--) { const cr = tr.cells[i]; t._swapCells(cr.col, cr.rows, cr.num, cr.vals, cr.has, cr.n); }
    if (tr.cols) tr.cols = t._swapStructure(tr.cols);
  }
  t._fixEnd();
}
/** 这一步碰没碰工作台以外的加工件（写了它的表，或者加了 / 删了它）。 */
function recordTouchesDoc(rec: TablesRecord, before: ReadonlyMap<string, Piece>, after: ReadonlyMap<string, Piece>): boolean {
  for (const tr of rec.tables) if (tr.table.piece.kind !== WORKBENCH_KIND) return true;
  if (rec.pieces) { const pd = piecesDiff(before, after); for (const p of [...pd.added, ...pd.removed]) if (p.kind !== WORKBENCH_KIND) return true; }
  return false;
}
function copyEntries(c: Column, keep: number[]): CellRec {
  const n = keep.length, w = c.width;
  const rows = new Int32Array(n);
  let num: Store | null = null, vals: unknown[] | null = null, has: Uint8Array | null = null;
  if (c.numeric) num = new (c.logNum!.constructor as { new (n: number): Store })(n * w);
  else vals = new Array<unknown>(n);
  if (c.has) has = new Uint8Array(n);
  for (let j = 0; j < n; j++) {
    const i = keep[j];
    rows[j] = c.logRows[i];
    if (num) for (let k = 0; k < w; k++) num[j * w + k] = c.logNum![i * w + k];
    else vals![j] = c.logVals![i];
    if (has) has[j] = c.logHas![i];
  }
  return { col: c, n, rows, num, vals, has };
}
/**
 * 一份记录占多少字节（配额看它）。加工件整份进出的：记录手里攥着整份（删掉的那份只活在记录里；加进来的那份撤销之后也是），
 * 按两边不一样的那几份的全部列算——不算的话删一大份几何在配额眼里是白拿的（刀 2 补的）。
 */
function recordBytes(rec: TablesRecord, live: ReadonlyMap<string, Piece>): number {
  let sum = 0;
  if (rec.pieces) {
    const a = new Set(rec.pieces.values()), b = new Set(live.values());
    for (const p of a) if (!b.has(p)) sum += p._heldBytes();
    for (const p of b) if (!a.has(p)) sum += p._heldBytes();
  }
  for (const tr of rec.tables) {
    for (const cr of tr.cells) sum += cr.rows.byteLength + (cr.num ? cr.num.byteLength : 0) + (cr.vals ? cr.vals.length * 16 : 0) + (cr.has ? cr.has.byteLength : 0);
    if (tr.cols) for (const c of tr.cols) if (!tr.table._cols.includes(c)) sum += c.data ? c.data.byteLength : (c.vals ? c.vals.length * 16 : 0);
  }
  return sum;
}
