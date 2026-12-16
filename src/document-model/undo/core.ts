// src/document-model/undo/core.ts —— 撤销系统的核心：一步、记号、历史、发布、门（大刀第一刀「底盘」，施工单 ai-docs/20261121-big-knife-workorder.md 第一刀第 1、2 节）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，大刀第一刀）；第八刀第 1 节：门拿掉，换成三个不带意思的口（edited 2026-11-23 by Claude Opus 5.5）。
// 第五十一刀⑤（edited 2026-11-26 by Claude Opus 5.5）：通行证上多一个只读的数 editVersionCounter（写过几下，beforeWrite 里加），给登记那一层问「这条命令写过没有」。
// 大刀第四十六刀开头（edited 2026-11-26 by Claude Opus 5.5）：发布多一个内部口子 _onAfterListeners —— 全部订阅叫完之后再叫（文档的开发检查挂它）。
// 不认识任何具体的数据：数据住在组件里（合同 = WorkpieceComponent），核心只管通行证、记号的次数、历史的游标和额度、发布的时刻、
//   和三个口（写之前、撤销重做之前、落定时补写）——口里交的是核心自己认识的东西，原样带着的值核心不看。
// undo history 和额度照老的 lib/undo-tables/timeline.ts 搬过来（不是 import）：按字节，整条驱逐，最老的先走，最新的一条一直在；
//   游标在栈底还超（把额度调小时会有）= 从等着重做那一头最远的丢起。丢掉的每条记录都叫一次组件的 dispose。
// 本文件不 import 任何东西。
// 参与者（绘制返工工单第 1 刀，2026-12-16 Claude Fable 5.2；user 12-16：「让钟来管」「甚至只用一个口就是登记一个参与者」「这个模型可以」）：
//   一步是一条能倒回去的时间轴；活在这段时间里的东西，不管是不是真相，都向开着的这一步登记。交记录的 = 组件（WorkpieceComponent，attach，和历史一样久）；
//   不交记录的 = StepParticipant（Step.register，一步当中来、这一步结束走）。核心只拿着它、照名字交出去、在四个时刻叫它，不看里面。
//   发布分两栏：reports（组件报的，真相）、participants（不交记录的参与者报的：看得见、不是真相）。onChanges 只在真相那一栏不空时叫（和以前一样）；
//   onVisibleChanges 两栏有一栏不空就叫。落定之前先问每个参与者「收尾了吗」：有一个没收 = 这一步不落定、整步取消、抛 UnfinishedParticipantError。
// 收尾的路上再出错（第五刀之二第 5 节）：落定失败的取消、撤销重做往回对调又抛 = 别的照样收、后来的错挂在 suppressed、回不去 = 整条历史作废；落定之前的门 / 补写的口把这一步关了 = 说清是谁。edited 2026-11-22 by Claude Opus 5.5（大刀第五刀之二）

/** 组件的合同（只有一份）。 */
export interface WorkpieceComponent<R = unknown> {
  /** 在这份工件里的名字，不重。「变了什么」按它分。 */
  readonly name: string;
  /** 现在能不能立记号。能 = null；不能 = 原因。 */
  markRefusal(): string | null;
  /** 立一个记号。记号从 1 数；0 指这一步的开头。不许失败。 */
  mark(): void;
  /** 回到第 k 个记号刚立好时的样子（0 = 开头）。比 k 晚的记号作废，第 k 个留着。 */
  rewindTo(k: number): void;
  /** 落定：开头到现在封成一条记录，记号全部作废。真没变 = null。 */
  seal(): { readonly rec: R } | null;
  /** 把记录和现在对调，交回反过来的那一条。对调两次 = 没动。 */
  swap(rec: R): R;
  /** 估这条记录占多少字节。 */
  bytes(rec: R): number;
  /** 这条记录不要了。 */
  dispose(rec: R): void;
  /** 变了什么。"step" = 这一步开头到现在（只在一步开着时问，不清账）；"publish" = 上一次发布到现在（问完清账）；
   *  "mark" = 最近一个记号到现在（没立过记号 = 这一步开头到现在；只在一步开着时问，不清账；可以多报，不许漏。
   *  上岸表第 112 件，2026-11-30：规矩在每条指令之后查的就是这一份）。
   *  只报真不一样的：写了又写回原值的不算。什么都没变 = null。样子由组件自己定，核心不看。 */
  changes(since: "step" | "publish" | "mark"): object | null;
}

/** 不交记录的参与者的合同（绘制返工工单第 1 刀）。活在一步里面：一步当中登记，这一步结束（落定、取消）或者回到登记它之前的记号时离开名册。
 *  它不是真相：不进历史、撤销重做看不到它、组件的 changes 里没有它。回调里不许写组件、不许动这一步（立记号、回到记号、落定、取消）。 */
export interface StepParticipant {
  /** 在这一步的名册里的名字，不重。「看得见的变了」那一栏按它分。 */
  readonly name: string;
  /** 声明：不交记录。（交记录的参与者 = 组件，走 Workpiece.attach。） */
  readonly records: false;
  /** 立了第 k 个记号：记下自己这一刻的样子。不许失败。 */
  marked(k: number): void;
  /** 回到了第 k 个记号：回到那一刻的样子（k 不小于登记它之后的第一个记号；更早 = 不叫这个，叫 left("rewind")）。 */
  rewound(k: number): void;
  /** 这一步要落定了：收尾了吗。收了 = null；没收 = 一句原因（这一步不落定、整步取消）。只问，不许在里面收尾。 */
  unfinished(): string | null;
  /** 它不在名册里了：这一步落定了 / 取消了 / 回到了登记它之前的记号。拿着的东西在这里放掉。之后核心还会问一次 visibleChanges。 */
  left(why: "commit" | "cancel" | "rewind"): void;
  /** 上一次问到现在，看得见的变了什么（问完清账）。没变 = null。样子由它自己定，核心不看。 */
  visibleChanges(): object | null;
}

/** 落定时有参与者没收尾：整步取消了（这一步关了，历史没动）。who = 没收尾的每一个和它说的原因；changes = 取消时发布的那一份。
 *  取消的路上又抛了的在 suppressed。 */
export class UnfinishedParticipantError extends Error {
  readonly who: readonly { readonly name: string; readonly why: string }[];
  readonly changes: Changes;
  readonly suppressed: readonly unknown[];
  constructor(who: readonly { readonly name: string; readonly why: string }[], changes: Changes, suppressed: readonly unknown[] = []) {
    super(`commit: ${who.map((w) => `${w.name} is not finished (${w.why})`).join("; ")}; the step was cancelled, history unchanged`);
    this.name = "UnfinishedParticipantError"; this.who = Object.freeze(who.map((w) => Object.freeze({ ...w }))); this.changes = changes; this.suppressed = frozenList(suppressed);
  }
}

/** 装在口上的函数（writeHook、turnHook）用它说「不让」：什么都没动。核心自己不抛它。 */
export class RefusedError extends Error {
  readonly reason: string;
  constructor(what: string, reason: string) { super(`refused: ${what}: ${reason}`); this.name = "RefusedError"; this.reason = reason; }
}
// 收尾的路上再出错（第五刀之二第 5 节）：库已经在处理一个错的时候，收尾的路上再出的错不盖掉第一个错——
// 抛出去的还是第一个错（或者包着它的那一个），后来的挂在 suppressed 上；收尾照样做完；收尾本身没做成（组件回不去）= 整条历史作废。
const frozenList = (xs: readonly unknown[]): readonly unknown[] => Object.freeze([...xs]);

/** 撤销、重做对调到一半有组件抛了（或者在自己的 swap 里叫了作废）：对调过的对调回去，游标没动。cause = 那个组件抛的。
 *  往回对调的路上又有组件抛了 = 别的照样往回对调，整条历史作废（voided），后来的错在 suppressed。 */
export class FlipError extends Error {
  /** 这一次对调失败的同时，整条历史作废了。 */
  readonly voided: boolean;
  /** 作废时 onVoided 的人抛了的（没有 = 空）。 */
  readonly listenerErrors: readonly unknown[];
  /** 往回对调的路上又抛了的（没有 = 空）。 */
  readonly suppressed: readonly unknown[];
  constructor(dir: "undo" | "redo", who: string, cause: unknown, voided = false, listenerErrors: readonly unknown[] = [], suppressed: readonly unknown[] = []) {
    super(!voided ? `${dir}: ${who} failed to swap; nothing changed`
      : suppressed.length ? `${dir}: ${who} failed to swap; swapping the others back also failed (${suppressed.length}), so the whole history was voided`
      : `${dir}: ${who} failed to swap; the others were swapped back and the whole history was voided`, { cause });
    this.name = "FlipError"; this.voided = voided; this.listenerErrors = frozenList(listenerErrors); this.suppressed = frozenList(suppressed);
  }
}

/** 落定时有组件在 seal / bytes 里抛了：整步取消（封了的对调回去、没封的回到开头），这一步关了。who = 那个组件，cause = 它抛的，changes = 取消时发布的那一份。
 *  取消的路上又有组件抛了 = 别的组件照样收，后来的错在 suppressed；有组件回不去 = 整条历史作废（voided）。 */
export class CommitError extends Error {
  readonly who: string;
  readonly changes: Changes;
  /** 取消那一份发布时订阅的人又抛了的，和作废时 onVoided 的人抛的（没有 = 空）。 */
  readonly listenerErrors: readonly unknown[];
  /** 取消的路上组件又抛了的（没有 = 空）。作废时 onVoided 的人抛的在 listenerErrors 里（第七刀第 5 节）。 */
  readonly suppressed: readonly unknown[];
  /** 取消的路上有组件回不去，整条历史作废了。 */
  readonly voided: boolean;
  constructor(who: string, cause: unknown, changes: Changes, listenerErrors: readonly unknown[] = [], suppressed: readonly unknown[] = [], voided = false) {
    super(voided ? `commit: ${who} failed; cancelling the step also failed (${suppressed.length}), so the whole history was voided` : `commit: ${who} failed; the step was cancelled, history unchanged`, { cause });
    this.name = "CommitError"; this.who = who; this.changes = changes; this.listenerErrors = frozenList(listenerErrors); this.suppressed = frozenList(suppressed); this.voided = voided;
  }
}
/** 订阅的人抛了：那一下已经做完、不回头；别的订阅的人照样叫到了。changes = 那一份，errors = 各个订阅的人抛的。 */
export class ListenerError extends Error {
  readonly changes: Changes;
  readonly errors: readonly unknown[];
  constructor(changes: Changes, errors: readonly unknown[]) { super(`a listener threw (${errors.length}); the ${changes.why} itself is done`, { cause: errors[0] }); this.name = "ListenerError"; this.changes = changes; this.errors = errors; }
}

const PASS_KEY = Symbol("pass");
let countWrite: (p: WritePass) => void;   // 下面 WritePass 的 static 里装上；只有 beforeWrite 叫
/** 一步的通行证。只有核心造得出来；只在它那一步开着时有用。 */
export class WritePass {
  #editVersionCounter = 0;
  /** 用这张通行证写过几下（第五十一刀⑤；名字 user 定的：先批 writes，又改叫这个）：哪个组件每写一下（beforeWrite 查过、写之前的口没拦）加一，只增不减。
   *  拿来比前后两个数：没变 = 这中间一格没写。保守的读法：写了又写回去也算写过（数变了就是写过）。 */
  get editVersionCounter(): number { return this.#editVersionCounter; }
  /** @internal */
  constructor(key: symbol) { if (key !== PASS_KEY) throw new Error("WritePass: only a Step makes one"); }
  static { countWrite = (p) => { p.#editVersionCounter++; }; }
}

/** 历史里的一条。meta = 落定时交的；note = 落定时补写的口交回的（没装 = undefined）。两样核心都不看。 */
export interface Entry { readonly id: number; readonly meta: unknown; readonly note: unknown }
export interface Changes {
  readonly why: "commit" | "cancel" | "undo" | "redo" | "frame" | "step";   // frame = flush；step = changed()
  /** 组件的名字 → 那个组件报的（没变的组件不在里面）。真相那一栏。 */
  readonly reports: ReadonlyMap<string, object>;
  /** 不交记录的参与者的名字 → 它报的（看得见、不是真相）。只有发布的那一份里有（"step" 那两种问法里是空的）。 */
  readonly participants: ReadonlyMap<string, object>;
}

const DEFAULT_QUOTA = 128 * 1024 * 1024;

interface Rec { readonly c: WorkpieceComponent; rec: unknown; bytes: number }
/** 一条历史 = 一串笔（丙）：recs 顺着排，前 first 份是第一笔，后面是接在后面的几笔。撤销倒着逐份对调、重做顺着（= 倒着逐笔、每笔里倒着）。 */
interface Item { readonly pub: Entry; recs: Rec[]; bytes: number; first: number }

export class Workpiece {
  /** 写之前的口。组件每一次写之前叫 beforeWrite；通行证查过之后、任何东西动之前，核心把三样原样交给它：
   *  组件的名字；组件交来的 where（一个值，样子由组件自己定，核心不看、不留）；what（给人看的一句）。
   *  它抛 = 这一下不写，什么都没动，它抛的原样抛出去。没装 = 不叫。 */
  writeHook: ((name: string, where: unknown, what: string) => void) | null = null;
  /** 撤销、重做之前的口。不管谁叫的 undo / redo：对调任何组件之前叫它，交方向和那一条。
   *  它抛 = 不撤不做，游标没动，没有组件对调过，它抛的原样抛出去。没装 = 不叫。 */
  turnHook: ((dir: "undo" | "redo", entry: Entry) => void) | null = null;
  /** 落定之前的门（规矩以后装在这里；大刀第三刀第 1 节）。Step.commit 在封任何组件之前叫它，交「这一步开头到现在变了什么」。
   *  它抛 = 不让落定：这一步照旧开着，什么都没动（记号也在），它抛的原样抛出去。
   *  这一步什么都没变（清单是空的）= 不叫。没装（null）= 不问，也不为它算清单。取消、撤销、重做不问它。
   *  和 writeHook 不一样：那个在写的那一下叫，它在落定的那一下叫。 */
  commitGate: ((changes: Changes) => void) | null = null;
  /** 落定时补写的口（大刀第四刀第 3 节；三维的工件用它换戳）。Step.commit 在落定之前的门让了之后、封任何组件之前叫它，
   *  交这一步的通行证和「这一步开头到现在变了什么」（和交给门的是同一份）。它经通行证写的东西算这一步的。
   *  这一步什么都没变 = 不叫。没装 = 不叫。取消、撤销、重做不叫。
   *  它抛 = 原样抛出去，这一步照旧开着（它已经写了的留在这一步里，由调的人取消）。只写，不拦：拦是 commitGate 的事。
   *  它交回的值原样记在这一步落成的那一条上（Entry.note），核心不看。 */
  beforeSeal: ((pass: WritePass, changes: Changes) => unknown) | null = null;
  readonly history: History;
  private readonly _attached: WorkpieceComponent[] = [];
  private readonly _byName = new Map<string, WorkpieceComponent>();
  private _open: Step | null = null;
  private readonly _listeners = new Set<(c: Changes) => void>();
  private readonly _afterListeners = new Set<(c: Changes) => void>();
  private readonly _visibleListeners = new Set<(c: Changes) => void>();
  /** 已经离开名册的参与者最后报的，等下一次发布带出去。 */
  private readonly _leftVisible = new Map<string, object>();

  constructor(opts: { quotaBytes?: number } = {}) {
    const q = opts.quotaBytes ?? DEFAULT_QUOTA;
    if (!(q > 0) || !Number.isFinite(q)) throw new Error(`quota must be a positive number of bytes, got ${q}`);
    this.history = new History(this, q);
  }

  /** 挂一个组件。只许在没有一步开着、历史是空的时候。名字重了 = 抛。 */
  attach(c: WorkpieceComponent): void {
    if (this._open) throw new Error(`attach ${c.name}: a step is open`);
    if (this.history.entries().length) throw new Error(`attach ${c.name}: the history is not empty`);
    if (typeof c.name !== "string" || !c.name) throw new Error("attach: it needs a name");
    if (this._byName.has(c.name)) throw new Error(`attach: the name ${c.name} is already taken`);
    this._byName.set(c.name, c);
    this._attached.push(c);
  }

  /** 组件叫：我在历史里的记录不能再用了（状态不可信）。整条历史作废。c 要挂在这份工件上，不然抛。
   *  什么时候叫都行：一步开着照旧开着（落定之后是历史里唯一的一条）；在撤销重做的 swap 里叫 = 这一次 swap 算失败（见 FlipError.voided）。
   *  作废不发布、不叫口；onVoided 的人有抛的 = 别人照样叫到，最后抛 AggregateError。 */
  voidHistory(c: WorkpieceComponent, why: string): void {
    if (!c || this._byName.get(c.name) !== c) throw new Error(`voidHistory: ${c?.name} is not attached to this workpiece`);
    this.history._void(c.name, String(why));
  }

  /** 组件写之前叫：挂没挂、通行证对不对，然后叫写之前的口（where 原样交过去）。 */
  beforeWrite(c: WorkpieceComponent, pass: WritePass, where: unknown, what: string): void {
    if (this._byName.get(c.name) !== c) throw new Error(`${what}: ${c.name} is not attached to this workpiece`);
    if (!this._open || this._open.pass !== pass) throw new Error(`${what}: ${this._open ? "this pass is not the open step's" : "no step is open"}`);
    const h = this.writeHook;
    if (h) h(c.name, where, what);
    countWrite(pass);
  }

  /** 开一步。已经有一步开着 = 抛。 */
  /** joinTopHistoryStep（丙，名字暂定）= 这一步落定时接在最上面那一条后面，不另起一条；
   *  不在历史最上面、或者历史空着 = 抛，什么都没动（手势那一层先问 history._joinRefusal()，拒了不开）。 */
  begin(opts?: { readonly joinTopHistoryStep?: boolean }): Step {
    if (this._open) throw new Error("begin: a step is already open");
    const join = opts?.joinTopHistoryStep === true;
    if (join) { const why = this.history._joinRefusal(); if (why) throw new Error(`begin: cannot join the top history step (${why})`); }
    const s = new Step(this, STEP_KEY, join);
    this._open = s;
    return s;
  }
  get open(): Step | null { return this._open; }

  /** 订阅「变了什么」。交回退订的函数。空的清单不叫。 */
  onChanges(fn: (c: Changes) => void): () => void {
    this._listeners.add(fn);
    return () => { this._listeners.delete(fn); };
  }

  /** 订阅「看得见的变了」：发布的两栏（reports、participants）有一栏不空就叫，排在 onChanges 的人全部叫完之后。交回退订的函数。
   *  给显示用（两次合流的第一次：一步里的东西在这里合成一个来源）。派生数据不订这个，订 onChanges。 */
  onVisibleChanges(fn: (c: Changes) => void): () => void {
    this._visibleListeners.add(fn);
    return () => { this._visibleListeners.delete(fn); };
  }

  /** @internal 大刀第四十六刀开头：「这一次发布的订阅全叫完之后」再叫的（只给文档的开发检查用：对照的前提是发布做完了）。不对外。 */
  _onAfterListeners(fn: (c: Changes) => void): () => void {
    this._afterListeners.add(fn);
    return () => { this._afterListeners.delete(fn); };
  }
  /** @internal */ _members(): readonly WorkpieceComponent[] { return this._attached; }
  /** @internal */ _close(s: Step): void { if (this._open === s) this._open = null; }
  /** @internal 离开名册的参与者最后报的那一份。 */
  _leftSaid(name: string, x: object): void { this._leftVisible.set(name, x); }
  /** @internal 发布：每个组件交「上一次发布到现在」，参与者交「上一次问到现在看得见的」；两栏都空 = 不叫订阅的。
   *  真相那一栏空 = 不叫 onChanges 的人（和有参与者之前一样）。 */
  _publish(why: Changes["why"]): Changes {
    const c = this._collect(why, "publish");
    if (!c.reports.size && !c.participants.size) return c;
    const errors: unknown[] = [];
    if (c.reports.size) {
      for (const fn of [...this._listeners]) { try { fn(c); } catch (e) { errors.push(e); } }
      for (const fn of [...this._afterListeners]) { try { fn(c); } catch (e) { errors.push(e); } }   // 订阅全叫完之后；抛了收进同一个 ListenerError
    }
    for (const fn of [...this._visibleListeners]) { try { fn(c); } catch (e) { errors.push(e); } }
    if (errors.length) throw new ListenerError(c, errors);
    return c;
  }
  /** @internal */
  _collect(why: Changes["why"], since: "step" | "publish" | "mark"): Changes {
    const by = new Map<string, object>();
    for (const c of this._attached) {
      const x = c.changes(since);
      if (x) by.set(c.name, x);
    }
    if (since !== "publish") return Object.freeze({ why, reports: by, participants: NO_PARTICIPANTS });
    // 第二栏：离开了的最后报的在前，还在名册里的后问（同名 = 还在的那一个说了算）
    const seen = new Map<string, object>(this._leftVisible);
    this._leftVisible.clear();
    if (this._open) for (const p of this._open._roster()) { const x = p.visibleChanges(); if (x) seen.set(p.name, x); }
    return Object.freeze({ why, reports: by, participants: seen.size ? seen : NO_PARTICIPANTS });
  }
}

const STEP_KEY = Symbol("step");
/** 取消那一份发布不出来时（组件的 changes 抛了）交给 CommitError 的空清单。 */
const NO_PARTICIPANTS: ReadonlyMap<string, object> = new Map();
const EMPTY_CANCEL: Changes = Object.freeze({ why: "cancel", reports: new Map(), participants: NO_PARTICIPANTS });

export class Step {
  readonly pass: WritePass = new WritePass(PASS_KEY);
  private readonly _wp: Workpiece;
  private _state: "open" | "closed" = "open";
  private _marks = 0;
  private readonly _join: boolean;
  private _wrote = false;
  /** 名册：不交记录的参与者，照登记的先后。since = 登记时这一步的记号数（回到第 k 个记号，k <= since = 它那时还不在）。 */
  private readonly _participants = new Map<string, { readonly p: StepParticipant; readonly since: number }>();
  /** @internal */
  constructor(wp: Workpiece, key: symbol, join = false) { if (key !== STEP_KEY) throw new Error("Step: use Workpiece.begin()"); this._wp = wp; this._join = join; }
  /** 落定时接在最上面那一条后面（丙）。 */
  get joinsTopHistoryStep(): boolean { return this._join; }
  /** 落定了、而且进了历史（新的一条，或者接在最上面那一条后面）。 */
  get wroteHistory(): boolean { return this._wrote; }
  get state(): "open" | "closed" { return this._state; }
  get marks(): number { return this._marks; }

  private _live(what: string): void { if (this._state !== "open") throw new Error(`${what}: the step is closed`); }
  /** 落定之前的门、落定时补写的口叫完：它们在里面把这一步关了（commit / cancel）= 说清是谁，不接着封（第 70 条 U12）。 */
  private _stillOpen(who: "commitGate" | "beforeSeal"): void {
    if (this._state !== "open") throw new Error(`commit: ${who} closed the step (it called commit or cancel on it); nothing more was sealed`);
  }

  /** 登记一个不交记录的参与者（绘制返工工单第 1 刀）。一步当中什么时候都行；名字空、重了、没声明 records: false、缺回调 = 抛，什么都没动。
   *  它从下一个记号起跟着这一步走；这一步结束、或者回到登记它之前的记号时离开名册（叫它的 left）。 */
  register(p: StepParticipant): void {
    this._live("register");
    if (!p || typeof p !== "object" || typeof p.name !== "string" || !p.name) throw new Error("register: a participant has a non-empty name");
    if (p.records !== false) throw new Error(`register ${p.name}: a participant registered on a step declares records: false (the ones that hand records go through Workpiece.attach)`);
    for (const k of ["marked", "rewound", "unfinished", "left", "visibleChanges"] as const) if (typeof p[k] !== "function") throw new Error(`register ${p.name}: it has no ${k}`);
    if (this._participants.has(p.name)) throw new Error(`register: the name ${p.name} is already on this step`);
    this._participants.set(p.name, { p, since: this._marks });
  }
  /** 照名字查这一步的名册。没有 = undefined。这一步关了 = undefined（名册空了）。 */
  participant(name: string): StepParticipant | undefined { return this._participants.get(name)?.p; }
  /** @internal */ _roster(): StepParticipant[] { return [...this._participants.values()].map((x) => x.p); }
  /** 名册清掉其中几个（或者全部）：叫 left、收它最后报的。抛了的记进 errors，别的照样做。 */
  private _leave(why: "commit" | "cancel" | "rewind", only: ((since: number) => boolean) | null, errors: unknown[]): void {
    for (const [name, x] of [...this._participants]) {
      if (only && !only(x.since)) continue;
      this._participants.delete(name);
      try { x.p.left(why); } catch (e) { errors.push(e); }
      try { const said = x.p.visibleChanges(); if (said) this._wp._leftSaid(name, said); } catch (e) { errors.push(e); }
    }
  }

  /** 立一个记号，交回它是第几个。有组件说不能立 = 抛，什么都没动。 */
  mark(): number {
    this._live("mark");
    const cs = this._wp._members();
    for (const c of cs) { const why = c.markRefusal(); if (why !== null) throw new Error(`mark: ${c.name} refuses: ${why}`); }
    for (const c of cs) c.mark();
    const k = ++this._marks;
    for (const p of this._roster()) p.marked(k);
    return k;
  }
  /** 回到第 k 个记号（0 = 开头）。k 不对 = 抛，什么都没动。不发布。 */
  rewindTo(k: number): void {
    this._live("rewindTo");
    if (!Number.isInteger(k) || k < 0 || k > this._marks) throw new Error(`rewindTo: there is no mark ${k} (marks: ${this._marks})`);
    for (const c of this._wp._members()) c.rewindTo(k);
    this._marks = k;
    // 参与者：登记在第 k 个记号之后的 = 那时还不在，离开名册；别的回到那一刻
    const errors: unknown[] = [];
    this._leave("rewind", (since) => since >= k, errors);
    for (const p of this._roster()) p.rewound(k);
    if (errors.length) throw new AggregateError(errors, `rewindTo: ${errors.length} participant(s) threw while leaving; the step is at mark ${k}`);
  }
  /** 这一步开头到现在变了什么。不发布、不清账。 */
  changed(): Changes { this._live("changed"); return this._wp._collect("step", "step"); }
  /** 最近一个记号到现在变了什么（没立过记号 = 这一步开头到现在）。不发布、不清账。why 是 "step"。上岸表第 112 件（2026-11-30，Claude Fable 5.2）。 */
  changedSinceMark(): Changes { this._live("changedSinceMark"); return this._wp._collect("step", "mark"); }
  /** 上一次发布到现在变了什么（不发布、不清账，可以反复问；大刀第十四刀第 1.2 节）。 */
  /** 发布一份「上一次发布到现在」（预演的一帧做完时叫）。 */
  flush(): Changes { this._live("flush"); return this._wp._publish("frame"); }
  /** 落定：封成一条历史、发布、关掉。没有组件真变了 = 不进历史。meta 原样记在那一条上。 */
  commit(meta?: unknown): Changes {
    this._live("commit");
    // 不交记录的参与者先收尾：有一个没收 = 这一步不落定、整步取消、说出来（绘制返工工单第 1 刀）
    if (this._participants.size) {
      const un: { name: string; why: string }[] = [];
      for (const p of this._roster()) { const why = p.unfinished(); if (why !== null) un.push({ name: p.name, why: String(why) }); }
      if (un.length) {
        const sup: unknown[] = [];
        let ch: Changes = EMPTY_CANCEL;
        try { ch = this.cancel(); } catch (e) { if (e instanceof ListenerError) { ch = e.changes; sup.push(...e.errors); } else sup.push(e); }
        throw new UnfinishedParticipantError(un, ch, sup);
      }
    }
    // 接在后面的：开的时候查过，落定时只再断言一次（中间不会有别的落定、撤销、重做：一步开着时它们都抛）
    if (this._join) { const why = this._wp.history._joinRefusal(); if (why) throw new Error(`commit: cannot join the top history step (${why}); the history moved while the step was open`); }
    // 落定之前的门：它抛 = 这一步照旧开着、什么都没动；然后落定时补写的口（门和口装了任何一个，清单只算一次）
    const cg = this._wp.commitGate, bs = this._wp.beforeSeal;
    let note: unknown = undefined;
    if (cg || bs) {
      const ch = this._wp._collect("step", "step");
      if (ch.reports.size) {
        try {
          if (cg) { cg(ch); this._stillOpen("commitGate"); }
          if (bs) { note = bs(this.pass, ch); this._stillOpen("beforeSeal"); }
        } catch (e) {
          // 接在后面的那一笔被门 / 口拒了（比如它改了内容）= 退回去、关掉，再抛
          if (this._join && this._state === "open") this.cancel();
          throw e;
        }
      }
    }
    const cs = this._wp._members();
    const recs: Rec[] = [];
    let bytes = 0, sealed = 0;
    let fail: { who: string; cause: unknown } | null = null;
    // 要么全做完，要么整步取消：先把每个组件封好、量好，都成了才进历史
    for (; sealed < cs.length; sealed++) {
      const c = cs[sealed];
      let s: ReturnType<WorkpieceComponent["seal"]>;
      try { s = c.seal(); } catch (e) { fail = { who: c.name, cause: e }; break; }
      if (s) recs.push({ c, rec: s.rec, bytes: 0 });
    }
    if (!fail) for (const r of recs) {
      let b: number;
      try { b = r.c.bytes(r.rec); } catch (e) { fail = { who: r.c.name, cause: e }; break; }
      if (!(b >= 0) || !Number.isFinite(b)) { fail = { who: r.c.name, cause: new Error(`${r.c.name}: bytes() gave ${b}`) }; break; }
      r.bytes = b; bytes += b;
    }
    this._marks = 0;
    this._state = "closed";
    this._wp._close(this);
    const pe: unknown[] = [];   // 参与者离开名册时抛的
    this._leave(fail ? "cancel" : "commit", null, pe);
    if (fail) {
      // 封了的对调回去（交回的那一条 dispose 掉）；没封的（连抛的那个）回到开头。
      // 路上又有组件抛了：别的照样收，错挂在 suppressed；回不去的（swap / rewindTo / seal 抛了）= 整条历史作废
      const sup: unknown[] = [...pe];
      let stuck: string | null = null;
      for (let i = recs.length - 1; i >= 0; i--) {
        const r = recs[i];
        let back: unknown, ok = false;
        try { back = r.c.swap(r.rec); ok = true; } catch (e) { sup.push(e); stuck ??= r.c.name; }
        if (ok) try { r.c.dispose(back); } catch (e) { sup.push(e); }
      }
      for (let i = sealed; i < cs.length; i++) {
        const c = cs[i];
        let s: ReturnType<WorkpieceComponent["seal"]> = null;
        try { c.rewindTo(0); s = c.seal(); } catch (e) { sup.push(e); stuck ??= c.name; continue; }
        if (s) try { c.dispose(s.rec); } catch (e) { sup.push(e); }
      }
      // 作废时订阅作废的人抛的进 listenerErrors（和 FlipError 一样；第七刀第 5 节）；suppressed 只放组件收尾时抛的
      const le: unknown[] = stuck !== null ? this._wp.history._voidNow(stuck, `cancelling a failed commit: ${stuck} could not go back`) : [];
      let ch: Changes = EMPTY_CANCEL;
      try { ch = this._wp._publish("cancel"); } catch (e) { if (e instanceof ListenerError) { ch = e.changes; le.push(...e.errors); } else sup.push(e); }
      throw new CommitError(fail.who, fail.cause, ch, le, sup, stuck !== null);
    }
    if (recs.length) { if (this._join) this._wp.history._join(recs, bytes); else this._wp.history._push(meta, note, recs, bytes); this._wrote = true; }
    const out = this._wp._publish("commit");
    if (pe.length) throw new AggregateError(pe, `commit: ${pe.length} participant(s) threw while leaving; the step itself is committed`);
    return out;
  }
  /** 取消：回到开头、发布、关掉。 */
  cancel(): Changes {
    this._live("cancel");
    const bad: string[] = [];
    for (const c of this._wp._members()) {
      c.rewindTo(0);
      const s = c.seal();
      if (s) { c.dispose(s.rec); bad.push(c.name); }
    }
    this._marks = 0;
    this._state = "closed";
    this._wp._close(this);
    const pe: unknown[] = [];
    this._leave("cancel", null, pe);
    const out = this._wp._publish("cancel");
    if (pe.length) throw new AggregateError(pe, `cancel: ${pe.length} participant(s) threw while leaving; the step itself is cancelled`);
    if (bad.length) throw new Error(`cancel: ${bad.join(", ")} sealed a change after rewindTo(0) (contract broken)`);
    return out;
  }
}

export class History {
  private readonly _wp: Workpiece;
  private _items: Item[] = [];
  private _cursor = 0;
  private _usage = 0;
  private _quota: number;
  private _evicted = 0;
  /** entries() 交出去的那一份：条目变了才换（第五刀之二第 4 节）。 */
  private _entries: readonly Entry[] | null = null;
  private _nextId = 1;
  /** 正在撤销重做对调；这时有人叫作废 = 先记下，这一次 swap 算失败。 */
  private _flipping = false;
  private _voidAsk: { readonly who: string; readonly why: string } | null = null;
  private _voiding = false;
  private readonly _voidListeners = new Set<(e: { readonly who: string; readonly why: string }) => void>();
  /** @internal */
  constructor(wp: Workpiece, quota: number) { this._wp = wp; this._quota = quota; }

  /** 订阅「整条历史作废了」。交回退订的函数。 */
  onVoided(fn: (e: { readonly who: string; readonly why: string }) => void): () => void {
    this._voidListeners.add(fn);
    return () => { this._voidListeners.delete(fn); };
  }
  /** @internal Workpiece.voidHistory 叫。 */
  _void(who: string, why: string): void {
    if (this._flipping) { if (!this._voidAsk) this._voidAsk = { who, why }; return; }
    const errors = this._clearAll(who, why);
    if (errors.length) throw new AggregateError(errors, `onVoided: ${errors.length} listener(s) threw; the history is voided`);
  }
  /** @internal 收尾的路上回不去时核心自己作废：不抛，交回 onVoided 的人抛的。 */
  _voidNow(who: string, why: string): unknown[] { return this._clearAll(who, why); }
  /** 每一条的每一份记录 dispose，历史变空，然后叫 onVoided 的人。交回他们抛的。作废当中又叫作废 = 不再做一遍。 */
  private _clearAll(who: string, why: string): unknown[] {
    if (this._voiding) return [];
    this._voiding = true;
    try {
      const items = this._items;
      this._items = []; this._cursor = 0; this._entries = null;
      for (const it of items) this._drop(it);
      this._usage = 0;
    } finally { this._voiding = false; }
    const e = Object.freeze({ who, why }), errors: unknown[] = [];
    for (const fn of [...this._voidListeners]) { try { fn(e); } catch (x) { errors.push(x); } }
    return errors;
  }

  /** 清空撤销、重做两头（大刀第五十一刀：开机建好场景之后叫一次）。数据不动、不发布；这不是作废，不叫 onVoided。
   *  有一步开着、正在撤销重做、正在作废 = 抛，什么都没动。条目的号不重用（清空前拿到的号以后不会撞上新的）。 */
  clear(): void {
    if (this._wp.open) throw new Error("clear: a step is open");
    if (this._flipping || this._voiding) throw new Error("clear: the history is being undone, redone or voided");
    const items = this._items;
    this._items = []; this._cursor = 0; this._entries = null;
    for (const it of items) this._drop(it);
    this._usage = 0;
  }

  /** @internal 新的一条落定：游标上面等着重做的丢掉，再按额度挤。 */
  _push(meta: unknown, note: unknown, recs: Rec[], bytes: number): void {
    this._entries = null;
    for (const it of this._items.splice(this._cursor)) this._drop(it);
    const pub: Entry = Object.freeze({ id: this._nextId++, meta, note });
    this._items.push({ pub, recs, bytes, first: recs.length });
    this._usage += bytes;
    this._cursor = this._items.length;
    this._evict();
  }
  /** @internal 接在后面能不能接：历史空着 / 不在最上面（有能重做的）= 说一句；能 = null。 */
  _joinRefusal(): "historyEmpty" | "notAtHistoryTop" | null {
    if (!this._items.length) return "historyEmpty";
    if (this._cursor < this._items.length) return "notAtHistoryTop";
    return null;
  }
  /** @internal 接在最上面那一条后面：它的号、meta、note 不变，字节加上，再按额度挤（整条一起走，它自己最后才轮到）。 */
  _join(recs: Rec[], bytes: number): void {
    if (this._joinRefusal()) throw new Error("history: cannot join the top history step");
    const it = this._items[this._cursor - 1];
    it.recs.push(...recs); it.bytes += bytes; this._usage += bytes;
    this._evict(it);
  }
  /** @internal 重开最上面那一条（丙 3）：它已经整条撤到重做那一头了；把接在后面的几笔扔掉，只留第一笔。号不对 = 抛。 */
  _trimJoined(id: number): void {
    const it = this._items[this._cursor];
    if (!it || it.pub.id !== id) throw new Error(`history: entry ${id} is not the next to redo`);
    if (it.recs.length === it.first) return;
    const gone = it.recs.splice(it.first);
    let b = 0;
    for (const r of gone) { b += r.bytes; r.c.dispose(r.rec); }
    it.bytes -= b; this._usage -= b;
  }
  private _drop(it: Item): void { this._usage -= it.bytes; for (const r of it.recs) r.c.dispose(r.rec); }
  /** 按额度挤：最老的先走；游标在栈底还超 = 从等着重做那一头最远的丢起。protect = 刚对调的那一条，最后才轮到（最新的一条一直在）。 */
  private _evict(protect: Item | null = null): void {
    while (this._usage > this._quota && this._items.length > 1) {
      let it: Item;
      if (this._cursor > 0 && this._items[0] !== protect) { it = this._items.shift()!; this._cursor--; this._evicted++; }
      else if (this._items[this._items.length - 1] !== protect) it = this._items.pop()!;
      else break;
      this._entries = null;
      this._drop(it);
    }
  }
  private _flip(it: Item, dir: "undo" | "redo"): void {
    const order = dir === "undo" ? [...it.recs.keys()].reverse() : [...it.recs.keys()];
    const done: number[] = [];
    this._flipping = true; this._voidAsk = null;
    let fail: { r: Rec; cause: unknown; back: unknown; threw: boolean } | null = null;
    const sup: unknown[] = [];   // 往回对调的路上又抛了的
    let stuck: string | null = null;   // 第一个回不去的
    try {
      for (const i of order) {
        const r = it.recs[i];
        let back: unknown = undefined, threw = false, cause: unknown = undefined;
        try { back = r.c.swap(r.rec); } catch (e) { threw = true; cause = e; }
        // 在 swap 里叫了作废 = 这一次 swap 算失败，不管它后面抛没抛
        if (threw || this._voidAsk) {
          stuck ??= this._swapBack(it, done, sup);
          fail = { r, cause, back, threw };
          break;
        }
        r.rec = back;
        done.push(i);
      }
      // 都对调成了：对换回来的每份记录重新估（第五刀之二第 2 节；第 69 条 T3）。估的时候抛了、或者给的不是个数 = 和对调失败一样：都对调回去
      if (!fail) {
        const nb: number[] = [];
        for (const r of it.recs) {
          let b: number, bad: unknown = null;
          try { b = r.c.bytes(r.rec); if (!(b >= 0) || !Number.isFinite(b)) bad = new Error(`${r.c.name}: bytes() gave ${b}`); } catch (e) { bad = e; b = 0; }
          if (bad !== null) {
            stuck ??= this._swapBack(it, done, sup);
            fail = { r, cause: bad, back: undefined, threw: true };
            break;
          }
          nb.push(b!);
        }
        if (!fail) { let sum = 0; it.recs.forEach((r, i) => { r.bytes = nb[i]; sum += nb[i]; }); this._usage += sum - it.bytes; it.bytes = sum; }
      }
    } finally { this._flipping = false; }
    if (!fail) return;
    const ask = this._voidAsk as { readonly who: string; readonly why: string } | null;   // swap 里叫作废时写进来的
    this._voidAsk = null;
    if (!ask && !sup.length) throw new FlipError(dir, fail.r.c.name, fail.cause);
    // 它对调完了才叫作废：手上那份记录已经换成它交回的那一份，作废时还的是交回的那一份
    if (!fail.threw) fail.r.rec = fail.back;
    const errors = ask ? this._clearAll(ask.who, ask.why) : this._clearAll(stuck ?? fail.r.c.name, `${dir}: after ${fail.r.c.name} failed to swap, ${stuck} could not be swapped back`);
    throw new FlipError(dir, fail.r.c.name, fail.threw ? fail.cause : new Error(`${ask!.who} voided the history during its swap: ${ask!.why}`), true, errors, sup);
  }
  /** 对调过的倒着对调回去；有一个又抛了 = 记下，别的照样回去（回不去的那一份状态不可信，调的人要作废整条历史）。交回第一个回不去的。 */
  private _swapBack(it: Item, done: readonly number[], sup: unknown[]): string | null {
    let stuck: string | null = null;
    for (const j of done.slice().reverse()) {
      const q = it.recs[j];
      try { q.rec = q.c.swap(q.rec); } catch (e) { sup.push(e); stuck ??= q.c.name; }
    }
    return stuck;
  }
  private _turn(dir: "undo" | "redo"): { readonly entry: Entry; readonly changes: Changes } | null {
    if (this._wp.open) throw new Error(`${dir}: a step is open`);
    const it = dir === "undo" ? this._items[this._cursor - 1] : this._items[this._cursor];
    if (!it) return null;
    const h = this._wp.turnHook;
    if (h) h(dir, it.pub);
    this._flip(it, dir);
    this._cursor += dir === "undo" ? -1 : 1;
    this._evict(it);
    return Object.freeze({ entry: it.pub, changes: this._wp._publish(dir) });
  }
  /** 有一步开着 = 抛，什么都没动。没得撤 = null。 */
  undo(): { readonly entry: Entry; readonly changes: Changes } | null { return this._turn("undo"); }
  redo(): { readonly entry: Entry; readonly changes: Changes } | null { return this._turn("redo"); }
  canUndo(): boolean { return this._cursor > 0; }
  canRedo(): boolean { return this._cursor < this._items.length; }
  /** 冻住的；两次读之间历史没变 = 同一个数组。 */
  entries(): readonly Entry[] { return (this._entries ??= Object.freeze(this._items.map((x) => x.pub))); }
  get position(): number { return this._cursor; }
  peek(dir: "undo" | "redo"): Entry | undefined { return (dir === "undo" ? this._items[this._cursor - 1] : this._items[this._cursor])?.pub; }
  usageBytes(): number { return this._usage; }
  get quotaBytes(): number { return this._quota; }
  setQuotaBytes(n: number): void {
    if (!(n > 0) || !Number.isFinite(n)) throw new Error(`quota must be a positive number of bytes, got ${n}`);
    this._quota = n;
    this._evict();
  }
  get evicted(): number { return this._evicted; }
}
