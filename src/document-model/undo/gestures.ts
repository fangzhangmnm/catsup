// src/document-model/undo/gestures.ts —— 命令表、手势（大刀第三刀「手势和命令表」，施工单 ai-docs/20261121-big-knife-workorder.md 第三刀第 2–4 节）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第三刀）。只 import core.ts、json.ts。
// 行为照老的 lib/commands（第七刀）读来的，不 import 它；和它不一样的五处照施工单第三刀开头。
// 每条命令之后的门（上岸表第 112 件，2026-11-30，Claude Fable 5.2）：Gestures 建的时候可以交一个 afterCommand，每条命令跑完叫一次；它抛 = 这条命令不算。工件拿它查规矩。
// 撤销记录是「这一步做了什么」的唯一真相（手势工单，2026-12-15，Claude Fable 5.2；user 12-15 批）：手势不留跑过的命令和参数，历史上不记命令，没有「照记下的参数重跑」。
// 怎么做到：每条命令跑完手势自己立一个记号，所以「还算数的命令有几条」（count）= 核心这一步的记号数；一条命令抛了（或者它后面的门、立记号抛了）= 回到它之前的那个记号。
//   重新打开 = 撤掉那一步、开一个空的手势（样子 = 那一步做之前）；取消、落定出来没有换成新的一步 = 原来那一步重做回来（靠撤销记录）。
// 参与者（绘制返工工单第 1 刀，2026-12-16 Claude Fable 5.2）：手势把核心这一步的名册转出来（register、participant），再加一个「不跑命令、立一个记号」（mark）——
//   参与者的样子是照记号记的；两条命令之间只有参与者变了、没有命令写过组件时，叫的人（API 登记处）立这个记号，之后才退得回这一刻。
//   所以 count 数的是记号：每跑成一条命令加一，每叫一次 mark 加一。
// 越权（第三刀第 3 节；第四刀第 4 节拿掉了临时换门）：命令跑完，这一步关了、或者记号的个数变了 = 手势关掉、抛 CommandMisuseError。
//   命令真把这一步落定了 = 历史里多出半截的一条（没有手势的记录）；防它靠的是写的面上摸不到核心（第四刀第 5 节），不靠这里。
// 手势不把核心的工件露出来：外面要的只有命令表（table）、历史（history）（忙不忙 busy 第三十一刀删了，没人用）。edited 2026-11-22 by Claude Opus 5.5（大刀第四刀）
// 开着的命令（元婴返工工单第 3 刀，2026-12-18 Claude Opus 5.5；设计 = ai-docs/20261218-yuanying-rework-workorder.md 第十一节）：runOpen = 跑一段递进来的程序，
//   别的和 run 一模一样（跑完过每条命令之后的门、立一个记号；抛了 = 回到跑之前、原样往外抛；越权照旧）。元婴不知道这段程序是谁的、叫什么；它什么都不说，跑过之后 lastComments 是空的（第 4 刀）。
//   程序交回一个 thenable = 抛（开和关在同一次同步的调用里）。
//   不套：一条命令（run 或者 runOpen）的程序跑着的时候，这个手势的每个口（run、runOpen、backTo、mark、register、flush、commit、cancel）都抛，什么都没动。
// 越权的收尾路上订阅的人又抛 = 照抛 CommandMisuseError、那几个挂在 suppressed；重新打开时撤销那一下订阅的人抛了 = 手势照开、再抛（第五刀之二第 5 节）。edited 2026-11-22 by Claude Opus 5.5（大刀第五刀之二）

import { ListenerError, RefusedError, type Changes, type Entry, type History, type Step, type StepParticipant, type Workpiece, type WritePass } from "./core.ts";
import { copyArgs, type Arg } from "./json.ts";

export interface Call { readonly name: string; readonly args?: Arg }

/** 命令说的一句（大刀第四十九刀；user 定的名字 comment）：做成了但有要抱怨的、或者参数不对什么都没写。一小块普通数据：代号加几个数或字。 */
export type CommandComment = { readonly code: string; readonly [k: string]: string | number };

export interface CommandDef<W> {
  /** 照参数写。结果只看两样：进来时的样子、参数。返回值原样交回给调的人，手势不存。
   *  comment(c)：说一句（只在这一次 run 里有用；c 不是 { code: 非空字符串, 其余键: 字符串或有限的数 } = 抛）。
   *  说的记在 Gestures.lastComments。 */
  run(w: W, pass: WritePass, args: Arg | undefined, comment: (c: CommandComment) => void): unknown;
}

/** 名字 → 一段写法。表可以好几份工件共用，所以工件是跑的时候交进来的（w）。 */
export class CommandTable<W> {
  readonly #defs = new Map<string, CommandDef<W>>();
  /** 名字空、同名第二次、没有 run = 抛。 */
  define(name: string, def: CommandDef<W>): void {
    if (typeof name !== "string" || !name) throw new Error("define: a command has a non-empty name");
    if (this.#defs.has(name)) throw new Error(`define: ${name} is already defined`);
    if (!def || typeof def.run !== "function") throw new Error(`define: ${name} has no run`);
    this.#defs.set(name, def);
  }
  get(name: string): CommandDef<W> | undefined { return this.#defs.get(name); }
  /** 照定义的先后。 */
  names(): readonly string[] { return Object.freeze([...this.#defs.keys()]); }
}

/** 手势落定时记在那一条历史上的（Entry.meta）。冻住的。不带命令、不带参数（手势工单，2026-12-15）。 */
export interface GestureMeta {
  readonly label: string;
  readonly session?: string;
}
/** 手势造出来的那几份（按对象认：别人手写一个长得一样的不算）。 */
const METAS = new WeakSet<object>();
function makeMeta(label: string, session: string | undefined): GestureMeta {
  const m: GestureMeta = Object.freeze(session === undefined ? { label } : { label, session });
  METAS.add(m);
  return m;
}
/** 这一条历史是不是手势落定的。不是（核心直接落定的、别人手写一个长得一样的）= null。 */
export function gestureMeta(e: Entry | undefined): GestureMeta | null {
  const m = e?.meta;
  return m !== null && typeof m === "object" && METAS.has(m) ? (m as GestureMeta) : null;
}

/** 命令越权。收尾（取消那一步、重做回来）的路上订阅的人又抛了的挂在 suppressed 上（第五刀之二第 5 节）。 */
export class CommandMisuseError extends Error {
  override name = "CommandMisuseError";
  /** 收尾的路上又抛了的（没有 = 空）。 */
  readonly suppressed: readonly unknown[];
  constructor(message: string, opts: { readonly cause?: unknown; readonly suppressed?: readonly unknown[] } = {}) {
    super(message, "cause" in opts ? { cause: opts.cause } : undefined);
    this.suppressed = Object.freeze([...(opts.suppressed ?? [])]);
  }
}

export interface Gesture<W = unknown> {
  readonly label: string;
  readonly session: string | undefined;
  readonly closed: boolean;
  /** 记号有几个（0 = 手势开头）：每跑成一条命令立一个，每叫一次 mark 立一个。没人叫过 mark = 还算数的命令有几条。 */
  readonly count: number;

  /** 跑一条，跑完立一个记号。抛了（命令、它后面的门、立记号被拒）= 回到这一条之前，原样往外抛。 */
  run(call: Call): unknown;
  /** 跑一段递进来的程序（开着的命令）：别的和 run 一样。程序交回 thenable = 抛（回到跑之前）。一条命令的程序跑着时再叫 = 抛。 */
  runOpen<T>(program: (w: W, pass: WritePass) => T): T;
  /** 回到第 k 个记号刚立好时的样子（0 = 手势开头）。 */
  backTo(k: number): void;
  /** 不跑命令，立一个记号，交回它是第几个（绘制返工工单第 1 刀）。有组件说不能立 = 抛，什么都没动。 */
  mark(): number;
  /** 向这一步登记一个不交记录的参与者（核心的 Step.register）。 */
  register(p: StepParticipant): void;
  /** 照名字查这一步的名册（核心的 Step.participant）。没有 = undefined。 */
  participant(name: string): StepParticipant | undefined;
  /** 发布一帧（核心的 Step.flush）。 */
  flush(): Changes;
  /** 重新打开的手势落定出来没有换成新的一步（一条都没跑、跑了什么都没变）= 原来那一步重做回来，交 "nothing"。 */
  commit(): "committed" | "nothing";
  cancel(): void;
}

interface Admitted<W> { readonly call: Call; readonly def: CommandDef<W> }
/** 重新打开的：原来那一条的 id（重做回来时按 id 认）。 */
interface Reopened { readonly id: number }
/** 手势回头找 Gestures 的几样。 */
interface Host<W> {
  readonly wp: Workpiece; readonly w: W;
  admit(call: Call, who: string): Admitted<W>;
  closed(g: GestureImpl<W>): void;
  redoBack(id: number): void;
  /** 叫的那一次命令说了什么（抛了 = 空）。 */
  said(cs: readonly CommandComment[]): void;
  /** 每条命令之后的门（没装 = undefined）。 */
  readonly afterCommand: ((step: Step) => void) | undefined;
}

class GestureImpl<W> implements Gesture<W> {
  readonly label: string; readonly session: string | undefined;
  readonly #h: Host<W>; readonly #step: Step; readonly #reopened: Reopened | null;
  #closed = false;
  /** 一条命令的程序正跑着（run、runOpen）：这时手势的每个口都抛。 */
  #running = false;
  constructor(h: Host<W>, step: Step, label: string, session: string | undefined, reopened: Reopened | null) {
    this.#h = h; this.#step = step; this.label = label; this.session = session; this.#reopened = reopened;
  }
  /** 关了：自己关的，或者这一步在手势外面被关掉了。 */
  get closed(): boolean { return this.#closed || this.#step.state !== "open"; }
  get count(): number { return this.#step.marks; }

  #live(what: string): void {
    if (this.#running) throw new Error(`${what}: a command is running on this gesture (commands do not nest; the open command's program has no step operations)`);
    if (this.#closed) throw new Error(`${what}: this gesture is closed`);
    if (this.#step.state !== "open") { this.#close(); throw new Error(`${what}: the step was closed outside this gesture`); }
  }
  #close(): void { if (!this.#closed) { this.#closed = true; this.#h.closed(this); } }
  /** 关掉：这一步还开着就取消；重新打开的、要的话把原来那一条重做回来。 */
  #end(redoBack: boolean): void {
    this.#close();
    try { if (this.#step.state === "open") this.#step.cancel(); }
    finally { if (redoBack && this.#reopened) this.#h.redoBack(this.#reopened.id); }
  }
  /** 越权了：这一步还开着就取消，手势关掉，抛 CommandMisuseError。重新打开的 = 原来那一条重做回来（和取消一样）。
   *  收尾的路上订阅的人抛了、重做回来又抛 = 抛的还是越权的那个，那几个挂在 suppressed 上。 */
  #misuse(why: string): never {
    this.#close();
    const sup: unknown[] = [];
    try { if (this.#step.state === "open") this.#step.cancel(); } catch (e) { sup.push(e); }
    if (this.#reopened) { try { this.#h.redoBack(this.#reopened.id); } catch (e) { sup.push(e); } }
    throw new CommandMisuseError(why, { suppressed: sup });
  }
  /** 跑一条（已进门）。越权 = #misuse。抛了的原样往外抛，由调的人回去。 */
  #raw(a: Admitted<W>, said: CommandComment[]): unknown {
    const before = this.#step.marks, name = a.call.name;
    let out: unknown, err: unknown = null, threw = false, live = true;
    const comment = (c: CommandComment): void => {
      if (!live) throw new Error(`${name}: comment after the command returned`);
      said.push(commentOf(c, name));
    };
    this.#running = true;
    try { out = a.def.run(this.#h.w, this.#step.pass, a.call.args, comment); }
    catch (e) { err = e; threw = true; }
    finally { this.#running = false; }
    live = false;
    if (this.#step.state !== "open") this.#misuse(`${a.call.name} closed the step (${this.#step.state})`);
    if (this.#step.marks !== before) this.#misuse(`${a.call.name} changed the marks (${before} → ${this.#step.marks})`);
    if (threw) throw err;
    return out;
  }

  run(call: Call): unknown {
    this.#live("run");
    const a = this.#h.admit(call, "run"), before = this.#step.marks;
    const said: CommandComment[] = [];
    let out: unknown;
    // 命令跑完叫每条命令之后的门（上岸表第 112 件），再立记号；三样里哪一样抛了 = 回到这一条之前的那个记号、原样往外抛。不重跑任何东西。
    try { out = this.#raw(a, said); this.#h.afterCommand?.(this.#step); this.#step.mark(); }
    catch (e) { this.#h.said(NO_COMMENTS); if (!this.#closed && this.#step.state === "open") this.#step.rewindTo(before); throw e; }
    this.#h.said(said.length ? Object.freeze(said) : NO_COMMENTS);
    return out;
  }
  runOpen<T>(program: (w: W, pass: WritePass) => T): T {
    this.#live("runOpen");
    if (typeof program !== "function") throw new Error("runOpen: program is a function");
    const before = this.#step.marks;
    let out: T;
    // 开着的命令什么都不说：跑过之后「上一条命令说了什么」是空的（和 run 一样，谁最后跑算谁；第 4 刀定）。
    try { out = this.#rawOpen(program); this.#h.afterCommand?.(this.#step); this.#step.mark(); }
    catch (e) { this.#h.said(NO_COMMENTS); if (!this.#closed && this.#step.state === "open") this.#step.rewindTo(before); throw e; }
    this.#h.said(NO_COMMENTS);
    return out;
  }
  /** 跑递进来的程序。越权 = #misuse；交回 thenable = 当它抛了；别的抛了原样往外抛，由调的人回去。 */
  #rawOpen<T>(program: (w: W, pass: WritePass) => T): T {
    const before = this.#step.marks;
    let out: T | undefined, err: unknown = null, threw = false;
    this.#running = true;
    try { out = program(this.#h.w, this.#step.pass); }
    catch (e) { err = e; threw = true; }
    finally { this.#running = false; }
    if (this.#step.state !== "open") this.#misuse(`an open command closed the step (${this.#step.state})`);
    if (this.#step.marks !== before) this.#misuse(`an open command changed the marks (${before} → ${this.#step.marks})`);
    if (threw) throw err;
    if (out !== null && (typeof out === "object" || typeof out === "function") && typeof (out as { then?: unknown }).then === "function") throw new Error("runOpen: the program returned a thenable (an open command opens and closes within one synchronous call)");
    return out as T;
  }
  backTo(k: number): void { this.#live("backTo"); this.#step.rewindTo(k); }   // k 不对 = 核心抛，什么都没动
  mark(): number { this.#live("mark"); return this.#step.mark(); }
  register(p: StepParticipant): void { this.#live("register"); this.#step.register(p); }
  participant(name: string): StepParticipant | undefined { return this.#closed ? undefined : this.#step.participant(name); }
  /** @internal 一条命令的程序正跑着。 */
  get _running(): boolean { return this.#running; }
  flush(): Changes { this.#live("flush"); return this.#step.flush(); }

  commit(): "committed" | "nothing" {
    this.#live("commit");
    const re = this.#reopened;
    if (!this.#step.marks) { this.#end(true); return "nothing"; }   // 一条都没跑；重新打开的 = 原来那一条重做回来
    const h = this.#h.wp.history, top = h.peek("undo");
    try { this.#step.commit(this.#step.joinsTopHistoryStep ? undefined : makeMeta(this.label, this.session)); }
    catch (e) {
      if (this.#step.state === "open") throw e;   // 落定的门不让：手势照旧开着、样子没变
      this.#close();
      // 落定没成（CommitError）= 原来那一条重做回来；订阅的人抛了（ListenerError）= 已经落定了，不重做回来
      if (re && !(e instanceof ListenerError)) this.#h.redoBack(re.id);
      throw e;
    }
    this.#close();
    if (this.#step.joinsTopHistoryStep) return this.#step.wroteHistory ? "committed" : "nothing";
    if (h.peek("undo") !== top) return "committed";
    if (re) this.#h.redoBack(re.id);   // 跑了、什么都没变：原来那一条还在重做那一头的顶上，重做回来
    return "nothing";
  }
  cancel(): void { this.#live("cancel"); this.#end(true); }
}

export class Gestures<W> {
  /** 命令表（只读；体检认名字用）。 */
  readonly table: CommandTable<W>;
  readonly #wp: Workpiece;
  #open: GestureImpl<W> | null = null;
  readonly #host: Host<W>;
  #last: readonly CommandComment[] = NO_COMMENTS;

  /** afterCommand（上岸表第 112 件，2026-11-30，Claude Fable 5.2）：每条命令跑完叫一次，交这一步；它抛 = 这条命令不算（回到最近的记号），原样抛给叫命令的人。 */
  constructor(wp: Workpiece, table: CommandTable<W>, w: W, afterCommand?: (step: Step) => void) {
    if (!(table instanceof CommandTable)) throw new Error("Gestures: table is a CommandTable");
    if (afterCommand !== undefined && typeof afterCommand !== "function") throw new Error("Gestures: afterCommand, when given, is a function");
    this.#wp = wp; this.table = table;
    this.#host = {
      wp, w, afterCommand,
      admit: (call, who) => this.#admit(call, who),
      closed: (g) => { if (this.#open === g) this.#open = null; },
      redoBack: (id) => { if (wp.history.peek("redo")?.id === id) wp.history.redo(); },
      said: (cs) => { this.#last = cs; },
    };
  }
  /** 最近一次叫的命令（Gesture.run）说了什么：冻住的，没说 = 空。下一次叫就换掉；那一条抛了 = 空；退回不碰它；不进历史。 */
  get lastComments(): readonly CommandComment[] { return this.#last; }
  /** @internal 调的人那一头抛了：当它没说。 */
  _forgetComments(): void { this.#last = NO_COMMENTS; }
  get open(): Gesture<W> | null { const g = this.#open; return g && !g.closed ? g : null; }
  /** 开着的手势上有一条命令的程序正跑着。 */
  get running(): boolean { return this.#open?._running === true; }
  /** 撤销、重做、历史的条目从这里走。 */
  get history(): History { return this.#wp.history; }

  /** 进门：名字在表里；参数是 JSON（undefined 可以）。交回冻住的一份。不是 = 抛，什么都没动。 */
  #admit(call: Call, who: string): Admitted<W> {
    if (!call || typeof call !== "object" || typeof call.name !== "string" || !call.name) throw new Error(`${who}: a call is { name, args? }`);
    const def = this.table.get(call.name);
    if (!def) throw new Error(`${who}: no command named ${call.name}`);
    const args = call.args === undefined ? undefined : copyArgs(call.args, `${who}: ${call.name} args`);
    const c: Call = Object.freeze(args === undefined ? { name: call.name } : { name: call.name, args });
    return { call: c, def };
  }
  /** 已经有手势开着、或者核心有一步开着 = 抛。 */
  #free(what: string): void {
    const g = this.open;
    if (g) throw new Error(`${what}: the gesture ${g.label} is still open`);
    if (this.#wp.open) throw new Error(`${what}: a step is open on the workpiece`);
  }
  #start(label: string, session: string | undefined, reopened: Reopened | null, join = false): GestureImpl<W> {
    const step = this.#wp.begin(join ? { joinTopHistoryStep: true } : undefined);
    const g = new GestureImpl(this.#host, step, label, session, reopened);
    this.#open = g;
    return g;
  }

  /** joinTopHistoryStep: true（丙，名字暂定）= 落定时接在最上面那一条后面：topHistoryStep 不变，撤销一次连它一起退。
   *  不在历史最上面 / 历史空着 = 交回 { refused }，不开、什么都没跑、不抛。接着的那一笔不许改内容（工件查，改了 = 抛、退回去）。 */
  begin(opts: { readonly label: string; readonly session?: string; readonly joinTopHistoryStep: true }): Gesture<W> | { readonly refused: "notAtHistoryTop" | "historyEmpty" };
  begin(opts: { readonly label: string; readonly session?: string; readonly joinTopHistoryStep?: false }): Gesture<W>;
  begin(opts: { readonly label: string; readonly session?: string; readonly joinTopHistoryStep?: boolean }): Gesture<W> | { readonly refused: "notAtHistoryTop" | "historyEmpty" } {
    this.#free("begin");
    if (!opts || typeof opts.label !== "string" || !opts.label) throw new Error("begin: a gesture has a non-empty label");
    if (opts.session !== undefined && (typeof opts.session !== "string" || !opts.session)) throw new Error("begin: session, when given, is a non-empty string");
    if (opts.joinTopHistoryStep !== undefined && typeof opts.joinTopHistoryStep !== "boolean") throw new Error("begin: joinTopHistoryStep, when given, is a boolean");
    if (opts.joinTopHistoryStep) {
      const why = this.#wp.history._joinRefusal();
      if (why) return Object.freeze({ refused: why });
      return this.#start(opts.label, opts.session, null, true);
    }
    return this.#start(opts.label, opts.session, null);
  }
  /** 把最上面那一条历史重新变成开着的手势（马后炮、给上一步打数）：撤掉它，开一个空的手势——样子 = 那一步做之前，count = 0。不重跑任何东西（手势工单，2026-12-15）。
   *  取消、落定出来没有换成新的一步 = 原来那一条重做回来（还是原来的 id）。
   *  打不开 = null，什么都没动（有手势或者一步开着、历史空着、最上面那一条不是手势落定的、撤的那一下被口拒了）；撤的时候对调抛了（FlipError）= 原样抛。 */
  reopen(): Gesture<W> | null {
    if (this.open !== null || this.#wp.open !== null) return null;
    const h = this.#wp.history, top = h.peek("undo"), m = gestureMeta(top);
    if (!top || !m) return null;
    // 撤掉原来那一条已经做完、订阅的人抛了（U4）：那一下不回头——手势照样开出来，再把它抛出去（手势开着，从 open 拿）
    let late: ListenerError | null = null;
    try { h.undo(); }
    catch (e) { if (e instanceof RefusedError) return null; if (e instanceof ListenerError) late = e; else throw e; }
    // 丙 3：整条撤掉之后，接在后面的几笔扔掉（它们不改内容，随时可以扔）；重做回来的只有第一笔
    h._trimJoined(top.id);
    const g = this.#start(m.label, m.session, { id: top.id });
    if (late) throw late;
    return g;
  }
  /** 最上面那一条带会话记号 = 记号和「从最上面往下连着几条是同一个记号」；不带 = null。 */
  topSession(): { readonly session: string; readonly count: number } | null {
    const h = this.#wp.history, es = h.entries(), pos = h.position;
    const s = gestureMeta(es[pos - 1])?.session;
    if (s === undefined) return null;
    let n = 1;
    while (pos - 1 - n >= 0 && gestureMeta(es[pos - 1 - n])?.session === s) n++;
    return Object.freeze({ session: s, count: n });
  }
}

const NO_COMMENTS: readonly CommandComment[] = Object.freeze([]);
/** 查一句话的样子、拷一份冻住：{ code: 非空字符串, 其余键: 字符串或有限的数 }。不合 = 抛。 */
function commentOf(c: unknown, name: string): CommandComment {
  if (!c || typeof c !== "object" || Array.isArray(c) || Object.getPrototypeOf(c) !== Object.prototype) throw new Error(`${name}: a comment is { code, ...strings or finite numbers }`);
  const o: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(c)) {
    if (typeof v === "string" || (typeof v === "number" && Number.isFinite(v))) o[k] = v;
    else throw new Error(`${name}: comment ${k} is a string or a finite number`);
  }
  if (typeof o.code !== "string" || !o.code) throw new Error(`${name}: a comment has a non-empty code`);
  return Object.freeze(o) as CommandComment;
}
