// lib/undo-tables/doc.ts —— 一个文件的全部表 + 一步（令牌）（数据层，第 2 集刀 1）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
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
//   这些都过了，再把这一步碰过的块交给上层的 commitCheck（第三十九节第 5 处：lib/file-format 查名字归谁），它报的一起拒（why = "host"）。
//   查不过 = CommitRefusedError，这一步只剩取消。
//
// 刀 2（施工单第六节、第十二节第 3 条）：
// · 一步进不进栈：写了表（封出来的记录不空），或者上层落定时说这一步算数（counts）。两样都没有 = 不进栈。
// · host：开一步时交来一份、落定时再交一份；撤销交回前一份，重做交回后一份。数据层不看它。
// · 变动清单（changes.ts）：落定、取消、退回、撤销、重做各发一份（onChanges），也是这几个方法的返回值。
// · 撤销、重做整步：组件里一张表一张表地翻，中间出错就把翻过的翻回去，再抛（时间线报 StepFlipError，什么都没动）。
//   只给测试用的出错口子 testFault 就插在每张表翻之前（第 18 条）。
//
// 第二段乙（提案 ai-docs/20261117-episode2-segment-b-proposal.md 第五、八、九节；施工单第二十一、二十五、二十七节）：
// · 记号取代计数和内容号（token.ts）。每一列、每张表的行、每一块、整份工件各一个，同记号 ⇒ 同内容。
//   写的时候表只喊一声 _dirty：这一代第一次碰的列 / 块记进这一段的名单，顺手记下开始时的记号；有人要记号时才铸。
//   一段结束：退回、取消 = 名单上的全换回开始时的；落定 = 照封出来的记录定——真变了的（记录里有它的格，或者这张表「活着」真变了）
//   标记还在就铸新的、不在就留着这一段里铸过的那个，并把开始时的那个记进记录；写过又写回去的换回开始时的。新生的列 / 表 / 块标记在就铸。
//   块：它的哪张表真变了（格或者列的名单）就同上，不然换回开始时的。撤销、重做和值一起对调记号，翻到一半出错也一起翻回去。
// · 整份工件的记号：碰了工件（工作台以外的块）的步落定时铸新的；撤销、重做换成时间线上记着的那个。一步开着、这一段写过工件时，
//   每次问都铸一个新的（内容在变）；改过了 = 现在的 ≠ markSaved 记下的。装载一块不是改动，记号不动。
// · 修改锁（家族标准；施工单第二十一节第 2 条）：只有 Doc 一处回答。锁着时写工件的表、加删换工件的块 = 那一下抛 LockedError，表没动、这一步照旧开着；
//   撤销、重做翻到碰了工件的步 = LockedError、游标不动。工作台的块照常。装载（loadBlock）不在这里拦：拦不拦归上层（ProjectFile 打开时锁着也要装 common）。
//
// 索引（施工单第二十六节；表那一边在 table.ts）：Doc 只管三件。① 分段：开一步、退回一次、每次撤销 / 重做各换一段（_ixEpoch），表按段清
// 「这一段碰过的（被指着的行，栏）」。② 落定前查：这一步里两行活着的写着同一个身份 = 拒（why = "dup-guid"；只看这一段动过身份的表）。
// ③ 和笨办法比：selfCheck() 整份比；开发模式装载完整块比、每一步结束（落定、取消、退回、撤销、重做）只比这一段碰过的行。正式运行不比。
// 第 ④ 段（施工单第二十六节 QI-3、第二十九节；edited by Claude Opus 5.5 2026-11-18）：
// · 落定时变动清单先算一次，交给上层的落定前查；落定成了就发这一份（表的那部分是同一个对象，记号是封步之后才定的、加在外面），不再算第二遍。
//   查的人只看不改：开发模式查之前、查之后各算一个指纹比，变了 = 程序的毛病，抛。
// · 换段时（开一步、退回、撤销、重做，还有落定、取消收尾时），上一段「碰过的」记录超过门槛的放掉
//   （一步接了很多格之后不一直攥着那份大数组；表那一边 Table._ixRelease）。

import { Workpiece, WriteRefusedError, type CollectorComponent, type WriteToken } from "../../src/paint/kernel/src/backend/workpiece/workpiece.ts";
import { HostedSteps } from "../../src/paint/kernel/src/backend/workpiece/hosted-steps.ts";
import type { NumberArray, TableDecl } from "./decl.ts";
import { Block, CellLog, valsBytes, type Column, type Issue, type LoadColumn, type Table, type TablesHost, type TouchView } from "./table.ts";
import { Timeline, StepFlipError, type Command, type StepMeta, type TimelineDocHooks } from "./timeline.ts";
import { emptyChanges, sameOld, tableChanges, type Changes, type OldCells, type ReferrerChanges, type TableChanges, type TokenChange } from "./changes.ts";
import { LockedError, mintToken, type Token } from "./token.ts";

export { WriteRefusedError };
export type { Command };

/** 数据层只认这一种块的分类：工作台（选区这类）。碰它的步不换整份工件的记号；锁着也能写。 */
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
  /**
   * 上层的落定前查（施工单第三十九节第 5 处）：这一步碰过的块（写过表的、新来的）交过去，返回的毛病和这里自己查的一起拒（why = "host"）。
   * 只在这里自己查的都过了之后才问。只看、不改表；抛 = 上层自己的毛病。不给 = 不查。
   * changes（第二十六节 QI-3）= 这一步的变动清单，落定成了随后发布的就是这一份（tokens、docToken 封步之后才有，这里是空的）。只看、不许改。
   */
  readonly commitCheck?: (blocks: readonly Block[], changes: Changes) => readonly CommitProblem[];
}

export interface CommitProblem {
  readonly block: string;
  readonly table: string;
  readonly row: number;
  /** host = 上层的落定前查（DocOptions.commitCheck）报的；它的话在 detail 里。 */
  /** dup-guid = 这一步里两行活着的写着同一个身份（施工单第二十六节 QI-2）。 */
  readonly why: "still-referenced" | "nan" | "has-but-value" | "dup-guid" | "host";
  readonly column?: string;
  readonly detail?: string;
}

/** 翻到一半出错、已经翻回去了（内部用，时间线换成 StepFlipError）。 */
class FlipRolledBack extends Error { readonly inner: unknown; constructor(inner: unknown) { super("rolled back"); this.inner = inner; } }

/** 落定被拒：这一步删掉的行还被指着，或者经成批改写进了不是数的值、标成「没有」的格里写了值。表原样不动，这一步只剩取消。 */
export class CommitRefusedError extends Error {
  readonly problems: readonly CommitProblem[];
  constructor(problems: readonly CommitProblem[]) {
    const head = problems.slice(0, 3).map((p) => `${p.block}/${p.table} row ${p.row}${p.column ? ` column ${p.column}` : ""}: ${p.detail ?? p.why}`).join("; ");
    super(`commit refused (${problems.length} problem${problems.length === 1 ? "" : "s"}): ${head}${problems.length > 3 ? "; …" : ""} — only cancel() is allowed now`);
    this.name = "CommitRefusedError";
    this.problems = problems;
  }
}

// ── 一步的记录（内核眼里是一条纯数据；对调自反：对调一次 = 撤销，再对调一次 = 重做）──
interface CellRec { col: Column; n: number; rows: Int32Array; num: NumberArray | null; vals: unknown[] | null; has: Uint8Array | null }
/** 记号的另一边：翻的时候和列（含「活着」那一列）现在的记号对调。 */
interface ColTok { col: Column; other: Token }
interface TableRec { table: Table; cols: Column[] | null; cells: CellRec[]; toks: ColTok[] }
/**
 * 块整份进出（刀 3 改：以前记整张名单、对调整张名单，撤销一步会把那一步之后装载进来的块一起换掉——第 66 条）。
 * 现在只记这一步加了哪几份（came）、拿掉了哪几份（gone）。翻 = 拿掉 came、放回 gone，再把两边对调（自反）。
 */
interface BlocksRec { came: Block[]; gone: Block[] }
/** @internal 一步的记录。blockToks = 真变了的块的另一边记号。 */
export interface TablesRecord { blocks: BlocksRec | null; tables: TableRec[]; counts: boolean; cells: number; blockToks: { block: Block; other: Token }[] }

/** 装载一块的数据：每张表几行、每列的数组（Doc.loadBlock）+ 这张表「有哪些行」的记号（文件的戳）。 */
export interface LoadTable { readonly rows: number; readonly columns: ReadonlyMap<string, LoadColumn>; readonly rowsToken: Token }

/** 装载的数据过不了自检：整份不要，文件里什么都没多。 */
export class LoadRejectedError extends Error {
  readonly issues: readonly Issue[];
  constructor(block: string, issues: readonly Issue[]) {
    const head = issues.slice(0, 3).map((i) => `${i.table}${i.row !== undefined ? ` row ${i.row}` : ""}${i.column ? ` column ${i.column}` : ""}: ${i.code} (${i.detail})`).join("; ");
    super(`block ${block}: loaded data does not pass the self-check (${issues.length} issue${issues.length === 1 ? "" : "s"}): ${head}${issues.length > 3 ? "; …" : ""}`);
    this.name = "LoadRejectedError";
    this.issues = issues;
  }
}

class TablesWorkpiece extends Workpiece {
  constructor(comp: CollectorComponent, sink: HostedSteps, onTokenLeak?: (label?: string) => void) {
    super({ undo: sink, onTokenLeak });
    this.register(comp, { undo: "recorded" });
  }
  /** 挂一个别的容器（Doc.attach）。 */
  add(comp: CollectorComponent): void { this.register(comp, { undo: "recorded" }); }
}

/**
 * 别的容器（定义第四稿第三节第 13 条；刀一（工件），edited by Claude Opus 5.5 2026-11-19）：挂进同一步、同一条撤销线。
 * 写之前调 Doc.containerWrite(step, c, …)（问锁、问这一步还开着）；退回、取消时 Doc 叫 rollback（把这一段对调回去）；
 * 落定时 Doc 叫 seal（null = 这一段没变，不进栈）；撤销、重做时内核调 swapRecord（自反）。估大小、放掉资源照内核的组件。
 */
export interface WorkpieceComponent {
  readonly kind: string;
  /** 碰它算不算碰了工件（false = 工作台那一类：锁着照常、不换整份工件的记号）。 */
  readonly workpiece: boolean;
  sealRecord(): unknown | null;
  rollback(): void;
  swapRecord(rec: unknown): unknown;
  recordBytes(rec: unknown): number;
  disposeRecord(rec: unknown): void;
  /**
   * 保存点的四个口（第六刀之三，created 2026-11-21 by Claude Opus 5.5（Catsup小弟））。**每一样挂上来的数据都要填这四个**：
   * 有一个容器没填，立保存点 = 抛、什么都没动。Doc 只在一步开着时叫它们；保存点从 1 数起，0 = 这一步开始（那是 rollback 的事）。
   *  · savepointRefusal：现在能不能立；不能 = 原因（比如嵌着的画里面还开着一步）。Doc 先问完所有容器，再叫 savepoint。
   *  · savepoint：立下一个（第 n 个 = 已经立过的个数 + 1）。从这一刻起，这一段第一次写某样东西时记下它那时的值。不许失败。
   *  · rewindToSavepoint(k)：回到第 k 个刚立好时（1 ≤ k ≤ 立过的个数）：之后写的全换回去，比 k 晚的作废、第 k 个留着（段的账清空）；
   *    步一级的账（rollback、sealRecord 照的那一本）也回到那一刻。只改自己的数据，不发布什么。
   *  · dropSavepoints：落定、取消、退到开头之前叫：段的账丢掉，步一级的账不动。
   */
  savepointRefusal?(): string | null;
  savepoint?(): void;
  rewindToSavepoint?(k: number): void;
  dropSavepoints?(): void;
}

/** 立保存点那一刻步一级的账（退到它时截回到这里）+ 从它到下一个保存点（或者到现在）这一段的账（第六刀之三）。 */
interface SavePoint {
  readonly tables: number;                                                     // 这一代碰过几张表（_touchedTables 的长度）
  readonly marks: readonly { readonly cols: number; readonly lens: Int32Array; readonly struct: boolean }[];   // 那几张表各自：碰过几列、各列日志多长、动没动过结构
  readonly segCols: number;                                                    // 这一代碰过几列、几块（记号的名单）
  readonly segBlocks: number;
  readonly docTouchedGen: number;
  readonly came: ReadonlySet<Block>;
  readonly gone: ReadonlySet<Block>;
  readonly ixLens: Int32Array;                                                 // 这一段碰过索引的表各自的记录长度
  readonly touches: number;                                                    // 交出去过几个成批改的视图
  readonly containers: number;                                                 // 这一代写过几个容器
  cells: { readonly t: Table; readonly log: CellLog }[];                       // 这一段：每格第一次碰时的值（一列一份）
  structs: Map<Table, Column[]>;                                               // 这一段：第一次动结构之前的列表
  events: { readonly came: boolean; readonly b: Block }[];                     // 这一段：块的来去，按先后
  toks: { readonly c: Column; readonly tok: Token; readonly dirty: boolean }[];   // 这一段：每列、每块第一次写之前那一刻的记号（立好之后有人读过会铸新的：内容回到那时，记号也回到那时）
  btoks: { readonly b: Block; readonly tok: Token; readonly dirty: boolean }[];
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
  /** 立一个保存点。交回它是第几个：第一个是 1（0 指这一步开始时）。不改数据。挂着的容器有一个没有保存点的口、或者说现在不能立 = 抛，什么都没动。 */
  savepoint(): number { return this._doc._savepoint(this); }
  /** 现在有几个保存点。 */
  get savepoints(): number { return this._doc._savepointCount(this); }
  /**
   * 退回，令牌还开着（拖动的每一帧）。不给 / 0 = 退到这一步开始时（照旧）。给 k = 退到第 k 个保存点刚立好时的样子：比 k 晚的保存点作废，第 k 个留着。
   * k 不在 0 到 savepoints 之间、不是整数 = 抛，什么都没动。返回（也发布）这一下的变动清单（退到 k：只有这一下真变了的）。
   */
  rewind(to?: number): Changes { return to === undefined ? this._doc._rewind(this) : this._doc._rewindTo(this, to); }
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

type Store = NumberArray;
interface ColShadow { num: Store | null; vals: unknown[] | null; has: Uint8Array | null }
interface TableShadow { cap: number; cols: Map<Column, ColShadow> }

export class Doc<H = unknown> implements TablesHost, TimelineDocHooks {
  /** @internal 现在是第几代（开一步、退回一次各加一）。 */ _gen = 1;
  /** @internal */ readonly _devChecks: boolean;
  readonly timeline: Timeline<H>;
  /** 写门：照画画内核，按指令名问。返回原因 = 不让。修改锁不走这里（setLocked）。 */
  writeGate: ((commandName: string) => string | null) | null = null;

  private _blocks = new Map<string, Block>();
  private _wp: TablesWorkpiece;
  private _comp: CollectorComponent;
  private _open: Step<H> | null = null;
  // 这一代动过的
  private _touchGen = 0;
  private _touchedTables: Table[] = [];
  private _genCame = new Set<Block>();
  private _genGone = new Set<Block>();
  private _touches: TouchView[] = [];
  private _sealed: TablesRecord | null = null;
  // 开发模式
  private _shadow = new Map<Table, TableShadow>();
  private _retired: { t: Table; column: string; arr: Store; copy: Store }[] = [];
  // 记号（第二段乙）：这一段碰过的列（含「活着」那一列）和块；整份工件的；存盘时记下的
  private _segCols: { t: Table; c: Column }[] = [];
  private _segBlocks: Block[] = [];
  private _docTok: Token = mintToken();
  private _savedTok: Token = this._docTok;
  /** 这一代写过工件（工作台以外的块）：= _gen。 */
  private _docTouchedGen = 0;
  private _locked = false;
  private _listeners: ((c: Changes) => void)[] = [];
  private _testFault: DocOptions["testFault"];
  private readonly _hostCheck: DocOptions["commitCheck"];
  // 开发模式：只有一份字节的块交进来时的样子（每次发布逐字节比，拦交进来之后还在改那份字节的）。
  private _bytesShadow = new WeakMap<Block, Uint8Array>();
  private _flipDir: "undo" | "redo" | null = null;
  private _flipChanges: Changes | null = null;
  /** @internal 索引的一段（见文件头）。 */ _ixEpoch = 1;
  /** 这一段索引动过的表。 */
  private _ixTables: Table[] = [];
  /** 写过几次（只增；9.12 第 3 段）。 */
  private _writes = 0;
  // 保存点（第六刀之三）：一步开着时立的那几个；_spGen = 现在这一段的段号（立、退到保存点各换一个新的，只增）；这一段扣过格的表。
  /** @internal */ _spGen = 0;
  private _sps: SavePoint[] = [];
  private _spTables: Table[] = [];
  /** @internal */ get _spOn(): boolean { return this._sps.length > 0; }
  /** 装载过几块（只增；9.12 第 3 段）。 */
  private _loads = 0;
  // 挂上来的别的容器（WorkpieceComponent）：内核那边的组件、这一代写过的、落定时封好等内核来取的
  private _containers = new Map<WorkpieceComponent, CollectorComponent>();
  private _containerGen = 0;
  private _genContainers: WorkpieceComponent[] = [];
  private _sealedExtra = new Map<WorkpieceComponent, unknown>();

  constructor(opts: DocOptions) {
    this._devChecks = !!opts.devChecks;
    this._testFault = opts.testFault;
    this._hostCheck = opts.commitCheck;
    this.timeline = new Timeline<H>(this, opts.quotaBytes ?? 128 * 1024 * 1024);
    const hosted = new HostedSteps(this.timeline);
    this.timeline._bind(hosted);
    this._comp = {
      kind: "tables",
      sealRecord: () => { const r = this._sealed; this._sealed = null; return r; },
      swapRecord: (rec) => this._applyRecord(rec as TablesRecord),
      recordBytes: (rec) => recordBytes(rec as TablesRecord),
      disposeRecord: () => { /* 记录里只有数组，交给 GC */ },
    };
    this._wp = new TablesWorkpiece(this._comp, hosted, opts.onTokenLeak);
    this._wp.writeGate = (label) => (this.writeGate ? this.writeGate(label ?? "") : null);
  }

  // ───────────── 别的容器 ─────────────

  /** 挂一个别的容器（只在没有一步开着时）。 */
  attach(c: WorkpieceComponent): void {
    if (this._open) throw new Error("attach: a step is open");
    if (this._containers.has(c)) throw new Error(`container ${c.kind} attached twice`);
    const comp: CollectorComponent = {
      kind: c.kind,
      sealRecord: () => { if (!this._sealedExtra.has(c)) return null; const r = this._sealedExtra.get(c); this._sealedExtra.delete(c); return r as never; },
      swapRecord: (rec) => c.swapRecord(rec),
      recordBytes: (rec) => c.recordBytes(rec),
      disposeRecord: (rec) => c.disposeRecord(rec),
    };
    this._wp.add(comp);
    this._containers.set(c, comp);
  }
  /** 容器写之前问这里：这一步还开着；锁着时碰工件的容器 = LockedError（什么都没动）。 */
  containerWrite(step: Step<H>, c: WorkpieceComponent, what: string): void {
    const comp = this._containers.get(c);
    if (!comp) throw new Error(`container ${c.kind} is not attached to this doc`);
    if (!(step instanceof Step)) throw new Error("tokenless write rejected: begin() a step and pass it to the write");
    this._mustOpen(step, what);
    if (this._locked && c.workpiece) throw new LockedError(what);
    this._wp._componentWrite(comp);
    if (this._containerGen !== this._gen) { this._containerGen = this._gen; this._genContainers = []; }
    if (!this._genContainers.includes(c)) this._genContainers.push(c);
  }
  private _containersThisGen(): WorkpieceComponent[] { return this._containerGen === this._gen ? this._genContainers : []; }

  // ───────────── 块 ─────────────

  get blocks(): ReadonlyMap<string, Block> { return this._blocks; }
  block(id: string): Block | undefined { return this._blocks.get(id); }

  /** 加一块：一组表（比如新建一棵树），走那一步、能撤销。声明不合 / id 重了 = 抛，什么都没动。 */
  addBlock(step: Step<H>, id: string, kind: string, tables: readonly TableDecl[]): Block {
    this._gate(step, null, kind, `adding block ${id}`);
    if (this._blocks.has(id)) throw new Error(`block ${id} already exists`);
    const p = new Block(id, kind, tables, this, this._gen);
    this._came(p);
    return p;
  }
  /** 加一块：只有一份字节（一张画、一份几何的包），走那一步、能撤销。bytes 交进来就归数据层，不许再改。token = 这份字节的戳（lib/file-format 算好递进来）。 */
  addBytesBlock(step: Step<H>, id: string, kind: string, bytes: Uint8Array, token: Token): Block {
    this._gate(step, null, kind, `adding block ${id}`);
    if (this._blocks.has(id)) throw new Error(`block ${id} already exists`);
    const p = new Block(id, kind, null, this, this._gen, bytes, token);
    this._noteBytes(p);
    this._came(p);
    return p;
  }
  /**
   * 换掉一整块字节（施工单附二第 48 条、第十九节第 1 条）：是一步。旧的那一份整份留在记录里，撤销之后逐字节是原来的。
   * 换上来的是一个新的块对象（id、kind 不变）。还没有这个 id、或者它是一组表 = 抛，什么都没动。
   */
  replaceBytes(step: Step<H>, id: string, bytes: Uint8Array, token: Token): Block {
    const old = this._blocks.get(id);
    this._gate(step, null, old?.kind ?? null, `replacing block ${id}`);
    if (!old) throw new Error(`no block ${id} to replace`);
    if (!old.bytes) throw new Error(`block ${id} is made of tables; only a bytes block is replaced whole`);
    const p = new Block(id, old.kind, null, this, this._gen, bytes, token);
    this._noteBytes(p);
    this._gone(old);
    this._came(p);
    return p;
  }
  /** 删一块：整份交给记录（不拷）。 */
  removeBlock(step: Step<H>, id: string): void {
    const p0 = this._blocks.get(id);
    this._gate(step, null, p0?.kind ?? null, `removing block ${id}`);
    const p = this._blocks.get(id);
    if (!p) throw new Error(`no block ${id} to remove`);
    this._gone(p);
  }

  /**
   * 装载一块表（第 2 集刀 3、施工单第十六节「统筹先定的几处」）：从现成的数组直接建，不是一步——不进撤销栈、
   * 整份工件的记号和「改过了」都不变（第 66 条）。有没有一步开着都行：它不属于那一步，退回、取消都不拿掉它。
   * 装进来的行号 0..n-1 全活着。整份跑一遍自检，不过 = LoadRejectedError，文件里什么都没多。id 重了 = 抛。
   * token = 这一块的戳；每列、每张表的行的戳在 data 里（第二段乙：装进来那一下和只读的路算好的对得上）。
   * 修改锁不在这里拦（归上层）。
   */
  loadBlock(id: string, kind: string, decls: readonly TableDecl[], data: ReadonlyMap<string, LoadTable>, token: Token): Block {
    const p = this._buildLoaded(id, kind, decls, data, token, 0);
    this._loadIn(p);
    return p;
  }
  /**
   * 在一步里加一块带着行的表（第 3 集刀 1c：整块换的口子要的）：建法、记号、自检和 loadBlock 一样（行号 0..n-1 全活着，每列、每张表的行的戳在 data 里，
   * 整块的戳 = token），但它是那一步加进来的——撤销拿掉、重做放回、取消 / 退回不留痕迹；落定前照常查（这一步加的块里死行没人指着、上层的查）。
   * 自检不过 = LoadRejectedError，什么都没动。不认文件格式：只是一组表加上行。created by Claude Opus 5.5 2026-11-18
   */
  addLoadedBlock(step: Step<H>, id: string, kind: string, decls: readonly TableDecl[], data: ReadonlyMap<string, LoadTable>, token: Token): Block {
    this._gate(step, null, kind, `adding block ${id}`);
    const p = this._buildLoaded(id, kind, decls, data, token, this._gen);
    this._came(p);
    return p;
  }
  private _buildLoaded(id: string, kind: string, decls: readonly TableDecl[], data: ReadonlyMap<string, LoadTable>, token: Token, bornGen: number): Block {
    if (this._blocks.has(id)) throw new Error(`block ${id} already exists`);
    if (typeof token !== "string" || !token) throw new Error(`block ${id}: load needs the block token`);
    const p = new Block(id, kind, decls, this, bornGen, null, token);
    for (const k of data.keys()) if (!p.tables.has(k)) throw new Error(`block ${id}: load got unknown table ${k}`);
    for (const t of p.tables.values()) {
      const d = data.get(t.name);
      if (!d) throw new Error(`block ${id}: load is missing table ${t.name}`);
      t._load(d.rows, d.columns, d.rowsToken);
    }
    p._recountRefs();
    const issues: Issue[] = [];
    blockSelfCheck(p, issues);
    if (issues.length) throw new LoadRejectedError(id, issues);
    if (this._devChecks) {   // QI-4：只在开发模式比（装出来的索引和从头数的不一样 = 程序的毛病，不是文件的）
      const ix: Issue[] = [];
      blockIndexCheck(p, ix);
      if (ix.length) throw new Error(`block ${id}: the index built at load disagrees with counting from scratch (a program bug, not the file): ${ix.slice(0, 3).map((i) => `${i.table}${i.row !== undefined ? ` row ${i.row}` : ""}: ${i.detail}`).join("; ")}`);
    }
    return p;
  }
  /** 装载只有一份字节的块：同上，不是一步。token = 这份字节的戳。 */
  loadBytesBlock(id: string, kind: string, bytes: Uint8Array, token: Token): Block {
    if (this._blocks.has(id)) throw new Error(`block ${id} already exists`);
    const p = new Block(id, kind, null, this, 0, bytes, token);
    this._noteBytes(p);
    this._loadIn(p);
    return p;
  }
  private _loadIn(p: Block): void {
    this._loads++;
    p._live = true;
    this._blocks.set(p.id, p);
    if (this._devChecks) for (const t of p.tables.values()) this._shadowTable(t);
  }
  private _noteBytes(p: Block): void { if (this._devChecks) this._bytesShadow.set(p, p.bytes!.slice()); }

  // 这一代加进来 / 拿掉的块：同一代里加了又拿掉的不留痕迹。
  private _came(p: Block): void {
    this._writes++;
    if (this._sps.length) this._sps[this._sps.length - 1].events.push({ came: true, b: p });
    this._attach(p);
    this._genCame.add(p);
    if (p.kind !== WORKBENCH_KIND) this._docTouchedGen = this._gen;
  }
  private _gone(p: Block): void {
    this._writes++;
    if (this._sps.length) this._sps[this._sps.length - 1].events.push({ came: false, b: p });
    this._detach(p);
    if (p.kind !== WORKBENCH_KIND) this._docTouchedGen = this._gen;
    if (this._genCame.has(p)) this._genCame.delete(p);
    else this._genGone.add(p);
  }
  private _attach(p: Block): void {
    if (this._blocks.has(p.id)) throw new Error(`block ${p.id} already exists`);
    this._blocks.set(p.id, p);
    p._live = true;
  }
  private _detach(p: Block): void {
    if (this._blocks.get(p.id) !== p) throw new Error(`block ${p.id} is not in the doc`);
    this._blocks.delete(p.id);
    p._live = false;
    for (const t of p.tables.values()) t._invalidateViews();
  }
  /** 翻一份记录里的块：拿掉 came、放回 gone，再对调（自反）。先查完再动：对不上 = 抛，什么都没动。 */
  private _flipBlocks(pr: BlocksRec): void {
    for (const p of pr.came) if (this._blocks.get(p.id) !== p) throw new Error(`undo/redo: block ${p.id} is not the one this step left in the doc`);
    const leaving = new Set(pr.came.map((p) => p.id));
    for (const p of pr.gone) { const cur = this._blocks.get(p.id); if (cur && !leaving.has(p.id)) throw new Error(`undo/redo: block ${p.id} is taken by another block (loaded or added later)`); }
    for (const p of pr.came) this._detach(p);
    for (const p of pr.gone) this._attach(p);
    const c = pr.came; pr.came = pr.gone; pr.gone = c;
  }

  // ───────────── 记号、改过了没有、修改锁、清单（第二段乙）─────────────

  /** @internal 表写过一列（c = null：只是列的名单变了）。这一代第一次碰的记进名单、记下开始时的记号。 */
  _dirty(t: Table, c: Column | null): void {
    this._writes++;
    const g = this._gen;
    const sp = this._sps.length ? this._sps[this._sps.length - 1] : null;
    if (sp && c && c.spTokGen !== this._spGen) { c.spTokGen = this._spGen; sp.toks.push({ c, tok: c.tok, dirty: c.dirty }); }
    if (sp && t.block._spTokGen !== this._spGen) { const b0 = t.block; b0._spTokGen = this._spGen; sp.btoks.push({ b: b0, tok: b0._tok, dirty: b0._dirty }); }
    if (c) {
      if (c.listGen !== g) { c.listGen = g; c.segTok = c.tok; this._segCols.push({ t, c }); }
      c.dirty = true;
    }
    const b = t.block;
    if (b._listGen !== g) { b._listGen = g; b._segTok = b._tok; this._segBlocks.push(b); }
    b._dirty = true;
    if (b.kind !== WORKBENCH_KIND) this._docTouchedGen = g;
  }
  /** 整份工件的记号（工作台不算）。一步开着、这一段写过工件 = 每次问都铸新的（内容在变）。 */
  get token(): Token { return this._open && this._docTouchedGen === this._gen ? mintToken() : this._docTok; }
  /** 改过了 = 现在的记号 ≠ markSaved 记下的。 */
  isDirty(): boolean { return this.token !== this._savedTok; }
  /** 上层确认存好之后调：记下存盘那一刻的记号（lib/file-format 的回执里那个）。有没有一步开着都行。 */
  markSaved(token: Token): void {
    if (typeof token !== "string" || !token) throw new Error("markSaved needs the token of what was saved");
    this._savedTok = token;
  }
  /** 修改锁（工件那一层）。 */
  get locked(): boolean { return this._locked; }
  /** 锁上 / 解开。锁着：写工件的块、加删换工件的块 = LockedError（表没动）；撤销、重做翻到碰了工件的步 = LockedError（游标不动）。
   *  有一步开着、这一段写过工件时锁 = 抛（先落定或取消）。 */
  setLocked(locked: boolean): void {
    if (typeof locked !== "boolean") throw new Error("setLocked takes true or false");
    if (locked && this._open && this._docTouchedGen === this._gen) throw new Error(`cannot lock: the open step (${this._open.command.name}) has written the workpiece; commit or cancel it first`);
    this._locked = locked;
  }
  /**
   * 写过几次（只增）：表上每一次写（写格、成批写、加行删行、加列删列、拿成批改的视图）和一步里加、拿掉一块各 +1。
   * 经成批改的视图写的格数不出来（视图交出去的是裸数组）：所以这一段里还有能写的视图时，每问一次都 +1（当成变了），视图失效之后照常。
   * 读的人看它没变，就不用再拉 openChanges()（提案 9.4 末；9.12 第 3 段，created by Claude Opus 5.5 2026-11-18）。
   */
  get writeCount(): number {
    const v = this._touches;
    for (let i = v.length - 1; i >= 0; i--) if (v[i].valid) { this._writes++; break; }
    return this._writes;
  }
  /**
   * 装载过几块（只增）。装载不是一步、不发布清单（loadBlock 的说明），跟着表的人看它变了，就去 blocks 里找新来的块（9.12 第 3 段，created by Claude Opus 5.5 2026-11-18）。
   */
  get loadCount(): number { return this._loads; }
  /**
   * 一步开着时，这一段（开步或上一次退回之后）到现在的清单，why = "open"；不发布、不清记录、不动记号。没有开着的步 = null。
   * 和退回、落定时算清单的是同一段代码。only 给了 = 只算它点头的表（tables、referrers 都按被算的那张表筛；整块进出照列）：
   * 读的人只看几张表时（展开只看存部件的块和 common 的几张），一步里写别的表（比如雕一份几何）不为它算清单，
   * 花的时间跟着这一段碰过几张表走，不跟着写了多少格（施工单第三十三节 QE-7）。created by Claude Opus 5.5 2026-11-18
   */
  openChanges(only?: (t: Table) => boolean): Changes | null {
    if (!this._open) return null;
    return this._segmentChanges("open", false, only);
  }
  /** 每次发布都发（落定、取消、退回、撤销、重做）。返回 = 不再听。 */
  onChanges(cb: (c: Changes) => void): () => void {
    this._listeners.push(cb);
    return () => { this._listeners = this._listeners.filter((x) => x !== cb); };
  }
  private _publish(c: Changes): void { for (const l of this._listeners.slice()) l(c); }

  /** 这一段（开一步或上一次退回之后，到现在）的清单：旧值 = 这一代的日志。reverse = 退回、取消（先算、再对调回去）。 */
  private _segmentChanges(why: Changes["why"], reverse: boolean, only?: (t: Table) => boolean): Changes {
    const g = this._gen;
    const added = [...this._genCame], removed = [...this._genGone];
    const tables = new Map<Table, TableChanges>();
    for (const t of this._tablesThisGen()) {
      if (!t.block._live || this._genCame.has(t.block)) continue;
      if (only && !only(t)) continue;
      const olds: OldCells[] = [];
      for (const c of t._touchedCols) if (c.logGen === g && c.logLen) olds.push(logOf(c));
      const tc = tableChanges(t, olds, t._structGen === g ? t._colsAtGenStart : null, reverse);
      if (tc) tables.set(t, tc);
    }
    // 退回、取消在对调回去之前算：这时的记录是这一段往前写的那些，旧的、新的两头都在，翻过来还是这些（第三十二节）
    return { why, tables, blocksAdded: reverse ? removed : added, blocksRemoved: reverse ? added : removed, referrers: this._referrerChanges(this._genCame, only), tokens: [], docToken: null };
  }

  /** 退回、取消：这一段碰过的记号全换回开始时的。 */
  private _restoreTokens(): void {
    for (const { c } of this._segCols) { c.tok = c.segTok; c.dirty = false; }
    for (const b of this._segBlocks) { b._tok = b._segTok; b._dirty = false; }
  }

  /** 落定：照封出来的记录定每个碰过的记号（见文件头）；真变了的把另一边记进记录。返回这一下要发布的记号变化。 */
  private _resolveCommit(rec: TablesRecord | null): TokenChange[] {
    const g = this._gen;
    const recOf = new Map<Table, TableRec>();
    const realCols = new Set<Column>(), aliveReal = new Set<Table>(), realBlocks = new Set<Block>();
    if (rec) for (const tr of rec.tables) {
      recOf.set(tr.table, tr);
      realBlocks.add(tr.table.block);
      for (const cr of tr.cells) { realCols.add(cr.col); if (cr.col === tr.table._aliveCol) aliveReal.add(tr.table); }
    }
    const out: TokenChange[] = [];
    const shown = (b: Block): boolean => b._live && !this._genCame.has(b);
    for (const { t, c } of this._segCols) {
      if (t._bornGen === g || c.bornGen === g) { if (c.dirty) c.tok = mintToken(); c.dirty = false; continue; }
      if (!realCols.has(c) && !aliveReal.has(t)) { c.tok = c.segTok; c.dirty = false; continue; }
      if (c.dirty) c.tok = mintToken();
      c.dirty = false;
      if (c.tok === c.segTok) continue;
      recOf.get(t)!.toks.push({ col: c, other: c.segTok });
      const wasActive = t._structGen === g && t._colsAtGenStart ? t._colsAtGenStart.includes(c) || c === t._aliveCol : true;
      if (shown(t.block) && (c === t._aliveCol || (c.active && wasActive))) out.push({ block: t.block, table: t.name, column: c === t._aliveCol ? null : c.name, from: c.segTok, to: c.tok });
    }
    for (const b of this._segBlocks) {
      if (b._bornGen === g) { if (b._dirty) b._tok = mintToken(); b._dirty = false; continue; }
      if (!realBlocks.has(b)) { b._tok = b._segTok; b._dirty = false; continue; }
      if (b._dirty) b._tok = mintToken();
      b._dirty = false;
      if (b._tok === b._segTok) continue;
      rec!.blockToks.push({ block: b, other: b._segTok });
      if (shown(b)) out.push({ block: b, table: null, column: null, from: b._segTok, to: b._tok });
    }
    return out;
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

  /** @internal 表的写、块的加删换都先问这里。块的口子另给块的种类（kind = null：没有这一块，后面自己报）和说法。 */
  _gate(step: unknown, table: Table | null, kind?: string | null, what?: string): void {
    if (!(step instanceof Step)) throw new Error("tokenless write rejected: begin() a step and pass it to the write");
    if (step._doc !== this) throw new Error("write with a step of another doc");
    if (step._state === "refused") throw new Error("this step was refused at commit; only cancel() is allowed");
    if (step._state !== "open" || this._open !== step) throw new Error("write with a closed step (it was committed or cancelled)");
    if (table && !table.block._live) throw new Error(`table ${table.name}: its block ${table.block.id} is not in the doc`);
    if (this._locked) {
      if (table && table.block.kind !== WORKBENCH_KIND) throw new LockedError(`writing ${table.block.id}/${table.name}`);
      if (!table && kind != null && kind !== WORKBENCH_KIND) throw new LockedError(what ?? "changing a block");
    }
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
  /** @internal 这一段第一次动这张表的索引（表自己按段去重）。 */ _noteIx(t: Table): void { this._ixTables.push(t); }
  private _newIxEpoch(): void { for (const t of this._ixTables) t._ixRelease(); this._ixEpoch++; this._ixTables = []; }
  /** 这一段索引的记录收成清单里的 referrers（施工单第三十二节、提案 9.5）：按被指着的表分；整块进出的块（没接着的、这一段才来的）不列。代价 = 这一段碰过的引用格。 */
  private _referrerChanges(came: ReadonlySet<Block>, only?: (t: Table) => boolean): Map<Table, ReferrerChanges> {
    const out = new Map<Table, ReferrerChanges>();
    for (const t of this._ixTables) {
      if (!t.block._live || came.has(t.block)) continue;
      if (only && !only(t)) continue;
      const rc = t._ixSegment();
      if (rc) out.set(t, rc);
    }
    return out;
  }
  /** 开发模式每一步结束：这一段碰过的行，索引和表对得上（只看碰过的，代价跟着它走）。 */
  private _devIndexCheck(when: string): void {
    const out: Issue[] = [];
    for (const t of this._ixTables) if (t.block._live) t._ixCheckTouched(out, false);
    if (out.length) throw new Error(`ref index check (${when}): ${out.slice(0, 3).map((i) => `${i.block}/${i.table}${i.row !== undefined ? ` row ${i.row}` : ""}: ${i.detail}`).join("; ")}${out.length > 3 ? "; …" : ""}`);
  }
  /** @internal */ _retire(t: Table, column: string, arr: Store): void { this._retired.push({ t, column, arr, copy: arr.slice() as Store }); }

  private _newGen(): void {
    this._gen++;
    this._newIxEpoch();
    this._touchGen = this._gen;
    this._touchedTables = [];
    this._touches = [];
    this._genCame = new Set();
    this._genGone = new Set();
    this._sealed = null;
    this._segCols = [];
    this._segBlocks = [];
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
    for (const p of this._genCame) this._detach(p);
    for (const p of this._genGone) this._attach(p);
    this._genCame = new Set();
    this._genGone = new Set();
    for (const t of tables) t._fixEnd();
    const cs = this._containersThisGen();
    for (let i = cs.length - 1; i >= 0; i--) cs[i].rollback();
    this._genContainers = [];
    this._endSegment();
  }

  // ───────────── 保存点（第六刀之三；施工单 ai-docs/20261121-knife6c-savepoint-workorder.md；created 2026-11-21 by Claude Opus 5.5（Catsup小弟））─────────────
  // 步一级的账原样不动（_gen 不因保存点而变）。另记一本「从最近的保存点到现在」的账，可以摞；退到第 k 个 = 照段的账把值换回去（同一格取最早那一段的），
  // 再把步一级的清单截回立第 k 个那一刻的长度。落定、取消、退到 0 先把段的账丢掉，然后走原来的路。

  /** @internal */ _spNoteTable(t: Table): void { this._spTables.push(t); }
  /** @internal */ _spNoteStruct(t: Table, cols: Column[]): void { const sp = this._sps[this._sps.length - 1]; if (!sp.structs.has(t)) sp.structs.set(t, cols); }
  /** @internal */ _savepointCount(step: Step<H>): number { return step._doc === this && this._open === step ? this._sps.length : 0; }

  /** 这一段每列的日志收进最近那个保存点的账（立下一个、退回之前）。代价 = 这一段碰过的列。 */
  private _spFreeze(): void {
    const sp = this._sps[this._sps.length - 1], s = this._spGen;
    if (sp) for (const t of this._spTables) for (const c of t._spCols) if (c.spGen === s && c.spLog) { sp.cells.push({ t, log: c.spLog }); c.spLog = null; }
    this._spTables = [];
  }
  /** 段的账全丢掉（落定、取消、退到 0）。步一级的账不动。 */
  private _spDrop(): void {
    if (!this._sps.length) return;
    for (const t of this._spTables) for (const c of t._spCols) c.spLog = null;
    this._spTables = [];
    this._sps = [];
    for (const c of this._containers.keys()) c.dropSavepoints!();
  }

  /** @internal */
  _savepoint(step: Step<H>): number {
    this._mustOpen(step, "savepoint");
    const cs = [...this._containers.keys()];
    for (const c of cs) if (!c.savepointRefusal || !c.savepoint || !c.rewindToSavepoint || !c.dropSavepoints) throw new Error(`savepoint: container ${c.kind} has no savepoint ports (savepointRefusal / savepoint / rewindToSavepoint / dropSavepoints)`);
    for (const c of cs) { const why = c.savepointRefusal!(); if (why) throw new Error(`savepoint: ${c.kind}: ${why}`); }
    this._spFreeze();
    const g = this._gen, tables = this._tablesThisGen();
    const marks = tables.map((t) => {
      const cols = t._touchGen === g ? t._touchedCols : [], lens = new Int32Array(cols.length);
      for (let i = 0; i < cols.length; i++) lens[i] = cols[i].logGen === g ? cols[i].logLen : 0;
      return { cols: cols.length, lens, struct: t._structGen === g };
    });
    const ixLens = new Int32Array(this._ixTables.length);
    for (let i = 0; i < ixLens.length; i++) ixLens[i] = this._ixTables[i]._ixLogLen;
    const sp: SavePoint = {
      tables: tables.length, marks,
      segCols: this._segCols.length, segBlocks: this._segBlocks.length,
      docTouchedGen: this._docTouchedGen,
      came: new Set(this._genCame), gone: new Set(this._genGone),
      ixLens, touches: this._touches.length,
      containers: this._containerGen === g ? this._genContainers.length : 0,
      cells: [], structs: new Map(), events: [], toks: [], btoks: [],
    };
    // 定义第 10 条：之前交出去的可写视图全部失效（名单留到落定：落定前查 NaN 用它）
    for (const v of this._touches) { v._invalidate(); v._table._invalidateViews(); }   // 表上的名单也清：名单里还有视图 = 记号当它还能写、每次问都铸新的
    for (const c of cs) c.savepoint!();
    this._spGen++;
    this._sps.push(sp);
    return this._sps.length;
  }

  /** @internal 退到第 k 个保存点（k = 0 走 _rewind）。 */
  _rewindTo(step: Step<H>, k: number): Changes {
    this._mustOpen(step, "rewind");
    const n = this._sps.length;
    if (typeof k !== "number" || !Number.isInteger(k) || k < 0 || k > n) throw new Error(`rewind: there is no savepoint ${String(k)} (this step has ${n}; 0 = the start of the step)`);
    if (k === 0) return this._rewind(step);
    this._spFreeze();
    const sp = this._sps[k - 1], segs = this._sps.slice(k - 1);
    // ① 并段：同一格只留最早那一段的值（= 立第 k 个时的值）。代价 = 那之后碰过的格。
    const merged = new Map<Column, { t: Table; log: CellLog }>(), seen = new Map<Column, Set<number>>();
    const order: Table[] = [], inOrder = new Set<Table>(), structAt = new Map<Table, Column[]>(), firstCame = new Map<Block, boolean>();
    const note = (t: Table): void => { if (!inOrder.has(t)) { inOrder.add(t); order.push(t); } };
    for (const s of segs) {
      for (const { t, log } of s.cells) {
        let m = merged.get(log.col), sn = seen.get(log.col);
        if (!m) { m = { t, log: new CellLog(log.col) }; merged.set(log.col, m); seen.set(log.col, (sn = new Set())); note(t); }
        for (let i = 0; i < log.n; i++) { const r = log.rows[i]; if (sn!.has(r)) continue; sn!.add(r); m.log.pushFrom(log, i); }
      }
      for (const [t, cols] of s.structs) { if (!structAt.has(t)) structAt.set(t, cols); note(t); }
      for (const e of s.events) if (!firstCame.has(e.b)) firstCame.set(e.b, e.came);
    }
    const liveAt = (b: Block): boolean => { const f = firstCame.get(b); return f === undefined ? b._live : !f; };
    const byTable = new Map<Table, OldCells[]>();
    for (const [c, m] of merged) { let a = byTable.get(m.t); if (!a) byTable.set(m.t, (a = [])); a.push({ col: c, n: m.log.n, rows: m.log.rows, num: m.log.num, vals: m.log.vals, has: m.log.has }); }
    // ② 清单：对调之前算（这时日志里是那一刻的值，表里是现在的）。整块进出的块的表不列（和退到开头一样）。
    const tables = new Map<Table, TableChanges>();
    for (const t of order) {
      if (!t.block._live || !liveAt(t.block)) continue;
      const tc = tableChanges(t, byTable.get(t) ?? [], structAt.get(t) ?? null, true);
      if (tc) tables.set(t, tc);
    }
    const added: Block[] = [], removed: Block[] = [];
    for (const b of firstCame.keys()) { const at = liveAt(b); if (at && !b._live) added.push(b); else if (!at && b._live) removed.push(b); }
    const referrers = new Map<Table, ReferrerChanges>();
    for (let i = 0; i < this._ixTables.length; i++) {
      const t = this._ixTables[i];
      if (!t.block._live || !liveAt(t.block)) continue;
      const rc = t._ixSegment(i < sp.ixLens.length ? sp.ixLens[i] : 0);
      if (rc) referrers.set(t, rc);
    }
    // ③ 换回去：每张表先换结构、再换格子（和 _rollback 一样）；块倒着做反的那一下
    for (const t of order) {
      const cols = structAt.get(t);
      if (cols) t._swapStructure(cols);
      for (const o of byTable.get(t) ?? []) t._swapCells(o.col, o.rows, o.num, o.vals, o.has, o.n);
    }
    for (let j = segs.length - 1; j >= 0; j--) { const ev = segs[j].events; for (let i = ev.length - 1; i >= 0; i--) { const e = ev[i]; if (e.came) this._detach(e.b); else this._attach(e.b); } }
    this._genCame = new Set(sp.came); this._genGone = new Set(sp.gone);
    for (const t of order) t._fixEnd();
    if (this._devChecks) this._devIndexCheck("rewind");
    // ④ 步一级的账截回那一刻
    const g = this._gen, now = this._tablesThisGen();
    for (let i = 0; i < now.length; i++) { if (i < sp.marks.length) { const m = sp.marks[i]; now[i]._spTruncate(m.cols, m.lens, m.struct); } else now[i]._spTruncate(-1, null, false); }
    if (this._touchGen === g) this._touchedTables.length = sp.tables;
    for (let i = sp.segCols; i < this._segCols.length; i++) this._segCols[i].c.listGen = 0;
    this._segCols.length = sp.segCols;
    for (let i = sp.segBlocks; i < this._segBlocks.length; i++) this._segBlocks[i]._listGen = 0;
    this._segBlocks.length = sp.segBlocks;
    for (let j = segs.length - 1; j >= 0; j--) {   // 新的段先换：同一样东西最后留下的是最早那一段的（= 立第 k 个之后第一次写之前）
      for (const e of segs[j].toks) { e.c.tok = e.tok; e.c.dirty = e.dirty; }
      for (const e of segs[j].btoks) { e.b._tok = e.tok; e.b._dirty = e.dirty; }
    }
    this._docTouchedGen = sp.docTouchedGen;
    for (let i = 0; i < this._ixTables.length; i++) { if (i < sp.ixLens.length) this._ixTables[i]._ixTruncate(sp.ixLens[i], false); else this._ixTables[i]._ixTruncate(0, true); }
    this._ixTables.length = sp.ixLens.length;
    for (let i = sp.touches; i < this._touches.length; i++) { this._touches[i]._invalidate(); this._touches[i]._table._invalidateViews(); }
    this._touches.length = sp.touches;
    if (this._containerGen === g) this._genContainers.length = sp.containers;
    for (const c of this._containers.keys()) c.rewindToSavepoint!(k);
    // ⑤ 比 k 晚的作废，第 k 个留着、段的账清空，换一个新段号
    this._sps.length = k;
    sp.cells = []; sp.structs = new Map(); sp.events = []; sp.toks = []; sp.btoks = [];
    this._spGen++;
    this._writes++;
    const ch: Changes = { why: "rewind", tables, blocksAdded: added, blocksRemoved: removed, referrers, tokens: [], docToken: null };
    this._publish(ch);
    return ch;
  }

  /** @internal */
  _rewind(step: Step<H>): Changes {
    this._mustOpen(step, "rewind");
    this._spDrop();
    const ch = this._segmentChanges("rewind", true);
    this._rollback();
    if (this._devChecks) this._devIndexCheck("rewind");
    this._restoreTokens();
    this._newGen();
    if (this._devChecks) this._devCompare("rewind", false);
    this._publish(ch);
    return ch;
  }

  /** @internal */
  _cancel(step: Step<H>): Changes {
    if (step._doc !== this || this._open !== step || step._state === "closed") throw new Error("cancel: the step is closed (committed or cancelled)");
    this._spDrop();
    const ch = this._segmentChanges("cancel", true);
    this._rollback();
    if (this._devChecks) this._devIndexCheck("cancel");
    this._newIxEpoch();
    this._restoreTokens();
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
    // 变动清单只算这一次：落定前查看它，落定成了发它（第 ④ 段）
    const base = this._segmentChanges("commit", false);
    const problems = this._commitProblems(base);
    if (problems.length) { step._state = "refused"; throw new CommitRefusedError(problems); }
    this._spDrop();
    if (this._devChecks) this._devCompare("commit", true);
    const label = opts?.label ?? step.command.name;
    const rec = this._seal(!!opts?.counts);
    const extra: WorkpieceComponent[] = [];
    for (const c of this._containersThisGen()) { const r = c.sealRecord(); if (r !== null) { this._sealedExtra.set(c, r); extra.push(c); } }
    // 记号在交给内核之前定好（定的时候把另一边记进记录）。内核封步不会失败到半截：它抛 = 程序自己的毛病。
    const tokens = this._resolveCommit(rec);
    const before = this._docTok;
    let after = before;
    if (rec || extra.length) {
      const touches = (rec ? recordTouchesDoc(rec) : false) || extra.some((c) => c.workpiece);
      if (touches) after = mintToken();
      const meta: StepMeta<H> = { label, commands: step.commands.slice(), hostBefore: step.hostBefore, hostAfter: opts?.hostAfter, touchesDoc: touches, tokenBefore: before, tokenAfter: after };
      this.timeline._expect(meta);
      if (rec && !step._kernelTouched) { this._wp._componentWrite(this._comp); step._kernelTouched = true; }
    }
    this._sealed = rec;
    try { step._token.commit({ label }); }
    finally { this._sealed = null; this._sealedExtra.clear(); this._genContainers = []; this.timeline._expect(null); }
    this._docTok = after;
    this._endSegment();
    step._state = "closed";
    this._open = null;
    if (this._devChecks) { this._devIndexCheck("commit"); this._devRefresh(); }
    this._newIxEpoch();   // 这一步完了，「这一段碰过的」没人再读：超过门槛的这就放掉，不攥到下一步（第 ④ 段）
    const ch: Changes = { ...base, tokens, docToken: after !== before ? { from: before, to: after } : null };
    this._publish(ch);
    return ch;
  }

  /** 落定前查：这一步死掉的行没人指着（第十二节第 1 条）；经成批改写过的格不是 NaN（第 5 条）。代价只随这一步碰过的涨。 */
  private _commitProblems(changes: Changes): CommitProblem[] {
    const g = this._gen, out: CommitProblem[] = [];
    for (const t of this._tablesThisGen()) {
      if (t._bornGen === g) continue;
      const ac = t._aliveCol;
      if (ac.logGen !== g) continue;
      const a = ac.data!;
      for (let i = 0; i < ac.logLen; i++) { const r = ac.logRows[i]; if (a[r] !== 1 && t.refCount(r) > 0) out.push({ block: t.block.id, table: t.name, row: r, why: "still-referenced" }); }
    }
    for (const p of this._genCame) {
      if (p._bornGen !== g) continue;
      for (const t of p.tables.values()) for (let r = 0; r < t._cap; r++) if (!t.alive(r) && t.refCount(r) > 0) out.push({ block: p.id, table: t.name, row: r, why: "still-referenced" });
    }
    // 经成批改碰过的格（第十二节第 5 条、第十四节红四）：不是 NaN；标成「没有」的值必须是 0（拦手里留着裸数组绕过去写的）。
    for (const v of this._touches) {
      const t = v._table, c = v._col;
      if (!c.active || !t.block._live) continue;
      const d = c.data!, w = c.width, has = c.has;
      for (const r of v.rows) {
        if (!t.alive(r)) continue;
        if (has && has[r] !== 1) {
          for (let k = 0; k < w; k++) if (!Object.is(d[r * w + k], 0)) { out.push({ block: t.block.id, table: t.name, row: r, column: c.name, why: "has-but-value" }); break; }
          continue;
        }
        for (let k = 0; k < w; k++) if (!Number.isFinite(d[r * w + k])) { out.push({ block: t.block.id, table: t.name, row: r, column: c.name, why: "nan" }); break; }
      }
    }
    // 同一个身份两行活着（施工单第二十六节 QI-2）：重了的只会是这一步碰过的，表上那份「重了的」平时是空的
    for (const t of this._ixTables) {
      if (!t.block._live) continue;
      for (const d of t.duplicateGuids()) for (const r of d.rows) out.push({ block: t.block.id, table: t.name, row: r, column: "guid", why: "dup-guid", detail: `GUID ${d.guid} is on rows ${d.rows.join(", ")}` });
    }
    // 上层的（第三十九节第 5 处）：这一步碰过的块交过去，只在这里自己查的都过了之后
    if (this._hostCheck && !out.length) {
      const blocks = new Set<Block>();
      for (const t of this._tablesThisGen()) if (t.block._live) blocks.add(t.block);
      for (const p of this._genCame) blocks.add(p);
      if (blocks.size) {
        const fp = this._devChecks ? changesPrint(changes) : "";
        for (const x of this._hostCheck([...blocks], changes)) out.push({ ...x, why: "host" });
        if (this._devChecks && changesPrint(changes) !== fp) throw new Error("commitCheck changed the change list it was handed; it is to be read, not written (it is the one published after the commit)");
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
      if (cols || crs.length) recs.push({ table: t, cols, cells: crs, toks: [] });
    }
    const blocks = this._genCame.size || this._genGone.size ? { came: [...this._genCame], gone: [...this._genGone] } : null;
    if (!recs.length && !blocks && !counts) return null;
    return { blocks, tables: recs, counts, cells, blockToks: [] };
  }

  /**
   * 内核翻步时调（撤销 = 对调一次，重做 = 再对调一次）。整步：一张表一张表地翻，中间出错就把翻过的按相反的顺序再对调一次
   * （对调自反 = 翻回去），然后抛 FlipRolledBack——内核的游标不动，时间线报 StepFlipError。翻完算这一下的变动清单。
   */
  private _applyRecord(rec: TablesRecord): TablesRecord {
    const dir = this._flipDir;
    const done: TableRec[] = [];
    let blocksSwapped = false;
    try {
      if (rec.blocks) { this._flipBlocks(rec.blocks); blocksSwapped = true; }
      for (let i = 0; i < rec.tables.length; i++) {
        const tr = rec.tables[i];
        if (dir && this._testFault) this._testFault({ kind: dir, table: `${tr.table.block.id}/${tr.table.name}`, nth: i });
        flipTable(tr, false);
        done.push(tr);
      }
      swapBlockToks(rec);   // 不会抛：放在最后，出错的那条路上不用翻回去
    } catch (e) {
      try {
        for (let i = done.length - 1; i >= 0; i--) flipTable(done[i], true);
        if (blocksSwapped) this._flipBlocks(rec.blocks!);
      } catch (e2) {
        throw new Error(`undo/redo failed part way and rolling it back failed too; the tables are not trustworthy (${e2 instanceof Error ? e2.message : String(e2)})`);
      }
      throw new FlipRolledBack(e);
    }
    if (dir) this._flipChanges = this._recordChanges(dir, rec);
    return rec;
  }

  /** 翻完一份记录之后：记录里放的是翻之前的值（同形的旧值）和翻之前的记号，拿它对现在。 */
  private _recordChanges(why: "undo" | "redo", rec: TablesRecord): Changes {
    // 翻过之后 rec.blocks.came = 这一下放回来的，gone = 这一下拿掉的。
    const added = rec.blocks ? rec.blocks.came.slice() : [], removed = rec.blocks ? rec.blocks.gone.slice() : [];
    const justCame = new Set(added);
    const tables = new Map<Table, TableChanges>();
    const tokens: TokenChange[] = [];
    for (const tr of rec.tables) {
      const t = tr.table;
      if (!t.block._live || justCame.has(t.block)) continue;
      const tc = tableChanges(t, tr.cells, tr.cols, false);
      if (tc) tables.set(t, tc);
      for (const x of tr.toks) {
        const c = x.col, alive = c === t._aliveCol;
        // 这一下加上、拿掉的列不列（只在 columnsAdded / columnsRemoved）：tr.cols 翻过之后 = 翻之前的列的名单
        if (!alive && (!c.active || (tr.cols !== null && !tr.cols.includes(c)))) continue;
        tokens.push({ block: t.block, table: t.name, column: alive ? null : c.name, from: x.other, to: c.tok });
      }
    }
    for (const x of rec.blockToks) if (x.block._live && !justCame.has(x.block)) tokens.push({ block: x.block, table: null, column: null, from: x.other, to: x.block._tok });
    return { why, tables, blocksAdded: added, blocksRemoved: removed, referrers: this._referrerChanges(justCame), tokens, docToken: null };
  }

  // ───────────── 时间线要的 ─────────────

  /** @internal */ _assertNoOpenStep(what: "undo" | "redo"): void {
    if (this._open) throw new Error(`${what} while a step is open (${this._open.command.name}); commit or cancel it first`);
  }
  /** @internal 锁着时碰了工件的步不翻（家族修改锁标准第三½节第 7 条：翻到内容那一步就停）。 */
  _assertMayFlip(what: "undo" | "redo", touchesDoc: boolean): void {
    if (this._locked && touchesDoc) throw new LockedError(`${what} of a step that changed the workpiece`);
  }
  /** @internal */
  _flip(dir: "undo" | "redo", run: () => void): Changes {
    if (this._devChecks) this._devCompare(dir, false);
    this._newIxEpoch();
    this._flipDir = dir;
    this._flipChanges = null;
    try { run(); }
    catch (e) {
      if (e instanceof FlipRolledBack) {
        if (this._devChecks) { this._devCompare(`${dir} rolled back`, false); this._devIndexCheck(`${dir} rolled back`); }
        this._newIxEpoch();
        throw new StepFlipError(dir, e.inner);
      }
      throw e;
    } finally { this._flipDir = null; }
    if (this._devChecks) this._devIndexCheck(dir);
    this._newIxEpoch();   // 翻完了，这一段的记录没人再读（第 ④ 段）
    const ch = this._flipChanges ?? emptyChanges(dir);
    this._flipChanges = null;
    return ch;
  }
  /** @internal */
  _afterFlip(token: Token, changes: Changes): Changes {
    const before = this._docTok;
    this._docTok = token;
    const ch: Changes = { ...changes, docToken: token !== before ? { from: before, to: token } : null };
    if (this._devChecks) this._devRefresh();
    this._publish(ch);
    return ch;
  }

  // ───────────── 开发模式的影子比对（答 4 第 4 层）─────────────

  private _liveTables(): Table[] { const out: Table[] = []; for (const p of this._blocks.values()) for (const t of p.tables.values()) out.push(t); return out; }

  private _devRefresh(): void {
    this._shadow = new Map();
    for (const t of this._liveTables()) this._shadowTable(t);
  }
  private _shadowTable(t: Table): void {
    const cols = new Map<Column, ColShadow>();
    for (const c of t._allColumns()) cols.set(c, { num: c.data ? (c.data.slice() as Store) : null, vals: c.vals ? c.vals.slice() : null, has: c.has ? c.has.slice() : null });
    this._shadow.set(t, { cap: t._cap, cols });
  }

  /** 表和上一次发布时的影子逐格比。allowCaptured = 这一代扣过的格可以变（落定时）；其余一律不许变（死行的格也一样：加行、删行都整行扣过）。 */
  private _devCompare(when: string, allowCaptured: boolean): void {
    const retired = this._retired;
    this._retired = [];
    for (const x of retired) {
      for (let i = 0; i < x.arr.length; i++) if (!Object.is(x.arr[i], x.copy[i])) throw new Error(`unrecorded write (${when}): block ${x.t.block.id} table ${x.t.name} column ${x.column} was written through an array the table replaced when it grew (index ${i}); fetch col() / touch again after the table grows`);
    }
    for (const p of this._blocks.values()) {
      if (!p.bytes) continue;
      const copy = this._bytesShadow.get(p);
      if (!copy) continue;
      const b = p.bytes;
      if (b.length !== copy.length) throw new Error(`unrecorded write (${when}): bytes block ${p.id} changed length after it was handed over; replace it with replaceBytes()`);
      for (let i = 0; i < b.length; i++) if (b[i] !== copy[i]) throw new Error(`unrecorded write (${when}): bytes block ${p.id} was changed in place at byte ${i}; its bytes belong to the doc once handed over, replace them with replaceBytes()`);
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
          throw new Error(`unrecorded write (${when}): block ${t.block.id} table ${t.name} column ${c.name} row ${r} changed without going through the table (a raw array write?)`);
        }
      }
    }
  }

  // ───────────── 自检、调试 ─────────────

  /** 完整自检（开发和测试用；正式运行不在热路径上调）。 */
  selfCheck(): Issue[] {
    const out: Issue[] = [];
    for (const p of this._blocks.values()) { blockSelfCheck(p, out); blockIndexCheck(p, out); }
    return out;
  }

  /** 第 9 条用：现在记账的日志缓冲区占多少字节（不是进程内存）。 */
  debugLogBytes(): number {
    let sum = 0;
    for (const t of this._liveTables()) for (const c of t._allColumns()) sum += c.logBytes();
    return sum;
  }

  /** 测试用：下一次撤销 / 重做要翻的那一步的记录里有多少（格数、几张表、几处换了列）。没有 = null。 */
  debugRecordStats(dir: "undo" | "redo"): { cells: number; tables: number; structure: number; blocks: boolean; counts: boolean } | null {
    const s = this.timeline._peekKernel(dir);
    if (!s) return null;
    const rec = s.entries.find((e) => e.c === this._comp)?.data as TablesRecord | undefined;
    if (!rec) return null;
    return { cells: rec.cells, tables: rec.tables.length, structure: rec.tables.filter((t) => t.cols).length, blocks: !!rec.blocks, counts: rec.counts };
  }
}

// ───────────── 小工具 ─────────────

/** 一块的完整自检（Doc.selfCheck、装载时共用）。 */
function blockSelfCheck(p: Block, out: Issue[]): void {
  const counts = new Map<Table, Int32Array>();
  for (const t of p.tables.values()) t._countRefs(counts);
  for (const t of p.tables.values()) t._selfCheck(out, t._rc ? (counts.get(t) ?? new Int32Array(t._cap)) : null);
}

/** 一块的索引和笨办法从头数的比（提案 8.4；selfCheck、开发模式装载时用）。 */
function blockIndexCheck(p: Block, out: Issue[]): void {
  for (const t of p.tables.values()) { t._ixSelfCheck(out); t._gSelfCheck(out); }
}

function sameList(a: readonly Column[], b: readonly Column[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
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
  for (const x of tr.toks) { const v = x.col.tok; x.col.tok = x.other; x.other = v; }   // 自反：两个方向一样
  t._fixEnd();
}
function swapBlockToks(rec: TablesRecord): void {
  for (const x of rec.blockToks) { const v = x.block._tok; x.block._tok = x.other; x.other = v; }
}
/** 这一步碰没碰工件（写了工作台以外某一块的表，或者加了 / 删了这样的块）。 */
function recordTouchesDoc(rec: TablesRecord): boolean {
  for (const tr of rec.tables) if (tr.table.block.kind !== WORKBENCH_KIND) return true;
  if (rec.blocks) for (const p of [...rec.blocks.came, ...rec.blocks.gone]) if (p.kind !== WORKBENCH_KIND) return true;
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
 * 一份记录占多少字节（配额看它）。块整份进出的：记录手里攥着整份（删掉的那份只活在记录里；加进来的那份撤销之后也是），
 * 按两边不一样的那几份的全部列算——不算的话删一大份几何在配额眼里是白拿的（刀 2 补的）。
 */
function recordBytes(rec: TablesRecord): number {
  let sum = 0;
  if (rec.blocks) for (const p of [...rec.blocks.came, ...rec.blocks.gone]) sum += p._heldBytes();
  for (const tr of rec.tables) {
    for (const cr of tr.cells) sum += cr.rows.byteLength + (cr.num ? cr.num.byteLength : 0) + (cr.vals ? valsBytes(cr.vals) : 0) + (cr.has ? cr.has.byteLength : 0);
    if (tr.cols) for (const c of tr.cols) if (!tr.table._cols.includes(c)) sum += c.data ? c.data.byteLength : (c.vals ? valsBytes(c.vals) : 0);
  }
  return sum;
}

/** 变动清单的指纹（开发模式比「落定前查有没有改它」用；代价随清单的大小）。 */
function changesPrint(c: Changes): string {
  const out: string[] = [c.why];
  for (const [t, tc] of c.tables) out.push(`${t.block.id}/${t.name}:${tc.rows.join()}|${tc.added.join()}|${tc.removed.join()}|${tc.columns.join()}|${tc.columnsAdded.join()}|${tc.columnsRemoved.join()}`);
  for (const [t, rc] of c.referrers) out.push(`ref ${t.block.id}/${t.name}:${rc.rows.join()}|${rc.source.join()}|${rc.sources.map((x) => `${x.table}.${x.column}`).join()}`);
  out.push(c.blocksAdded.map((b) => b.id).join(), c.blocksRemoved.map((b) => b.id).join(), String(c.tokens.length), String(c.docToken !== null));
  return out.join("\n");
}
