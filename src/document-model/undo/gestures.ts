// src/document-model/undo/gestures.ts —— 命令表、手势（大刀第三刀「手势和命令表」，施工单 ai-docs/20261121-big-knife-workorder.md 第三刀第 2–4 节）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第三刀）。只 import core.ts、json.ts。
// 行为照老的 lib/commands（第七刀）读来的，不 import 它；和它不一样的五处照施工单第三刀开头。
// 每条命令之后的门（上岸表第 112 件，2026-11-30，Claude Fable 5.2）：Gestures 建的时候可以交一个 afterCommand，每条命令跑完叫一次；它抛 = 这条命令不算。工件拿它查规矩。
// 走命令的手势的不变量：任何时候，所有组件的样子 = 手势开头时的样子，依次跑过 calls 里的每一条。
// 怎么做到：手势的第 k 个记号 = 核心这一步的第 k 个记号（个数永远相等）；一条命令抛了 = 回到最近的记号、把那之后还算数的命令重跑一遍
//   （它们跑过一次没抛，命令照参数重跑一模一样 = 这次也不抛；真抛了 = 越权，见 #misuse）。
// 越权（第三刀第 3 节；第四刀第 4 节拿掉了临时换门）：命令跑完，这一步关了、或者记号的个数变了 = 手势关掉、抛 CommandMisuseError。
//   命令真把这一步落定了 = 历史里多出半截的一条（没有手势的记录）；防它靠的是写的面上摸不到核心（第四刀第 5 节），不靠这里。
// 手势不把核心的工件露出来：外面要的只有命令表（table）、历史（history）（忙不忙 busy 第三十一刀删了，没人用）。edited 2026-11-22 by Claude Opus 5.5（大刀第四刀）
// 越权的收尾路上订阅的人又抛 = 照抛 CommandMisuseError、那几个挂在 suppressed；重新打开时撤销那一下订阅的人抛了 = 手势照开、命令照跑、最后再抛；立记号被拒 = 取消、原样抛（第五刀之二第 5 节）。edited 2026-11-22 by Claude Opus 5.5（大刀第五刀之二）
// 重跑（命令抛了之后回到记号重跑、重新打开时照记下的参数重跑）被口拒了（RefusedError）= 不算命令用错了：收尾照旧，抛的是那个 RefusedError；重新打开的 = 交回 null（第八刀之后的小修第二处）。edited 2026-11-23 by Claude Opus 5.5

import { ListenerError, RefusedError, type Changes, type Entry, type History, type Step, type Workpiece, type WritePass } from "./core.ts";
import { copyArgs, sameArgs, type Arg } from "./json.ts";

export interface Call { readonly name: string; readonly args?: Arg }

/** 命令说的一句（大刀第四十九刀；user 定的名字 comment）：做成了但有要抱怨的、或者参数不对什么都没写。一小块普通数据：代号加几个数或字。 */
export type CommandComment = { readonly code: string; readonly [k: string]: string | number };

export interface CommandDef<W> {
  /** 照参数写。结果只看两样：进来时的样子、参数。返回值原样交回给调的人，手势不存。
   *  comment(c)：说一句（只在这一次 run 里有用；c 不是 { code: 非空字符串, 其余键: 字符串或有限的数 } = 抛）。
   *  外面叫的那一次说的记在 Gestures.lastComments；重跑（抛了之后回记号再跑、重新打开时照记下的再跑）说的不记。 */
  run(w: W, pass: WritePass, args: Arg | undefined, comment: (c: CommandComment) => void): unknown;
}

/** 名字 → 一段能重跑的写法。表可以好几份工件共用，所以工件是跑的时候交进来的（w）。 */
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

/** 手势落定时记在那一条历史上的（Entry.meta）。冻住的。 */
export interface GestureMeta {
  readonly label: string;
  readonly calls: readonly Call[];
  readonly session?: string;
}
/** 手势造出来的那几份（按对象认：别人手写一个长得一样的不算）。 */
const METAS = new WeakSet<object>();
/** 进过门的那一份（按对象认）：再进门原样用，不再抄、不再走（第五刀之二第 4 节）。 */
const ADMITTED = new WeakSet<object>();
/** calls 是手势交回的那个冻住的数组，原样记，不再抄。 */
function makeMeta(label: string, calls: readonly Call[], session: string | undefined): GestureMeta {
  const c = Object.isFrozen(calls) ? calls : Object.freeze([...calls]);
  const m: GestureMeta = Object.freeze(session === undefined ? { label, calls: c } : { label, calls: c, session });
  METAS.add(m);
  return m;
}
/** 这一条历史是不是手势落定的。不是（核心直接落定的、别人手写一个长得一样的）= null。 */
export function gestureMeta(e: Entry | undefined): GestureMeta | null {
  const m = e?.meta;
  return m !== null && typeof m === "object" && METAS.has(m) ? (m as GestureMeta) : null;
}

/** 命令越权，或者重新打开时照记下的参数重跑抛了。收尾（取消那一步、重做回来）的路上订阅的人又抛了的挂在 suppressed 上（第五刀之二第 5 节）。 */
export class CommandMisuseError extends Error {
  override name = "CommandMisuseError";
  /** 收尾的路上又抛了的（没有 = 空）。 */
  readonly suppressed: readonly unknown[];
  constructor(message: string, opts: { readonly cause?: unknown; readonly suppressed?: readonly unknown[] } = {}) {
    super(message, "cause" in opts ? { cause: opts.cause } : undefined);
    this.suppressed = Object.freeze([...(opts.suppressed ?? [])]);
  }
}

export interface Gesture {
  readonly label: string;
  readonly session: string | undefined;
  readonly closed: boolean;
  /** 还算数的命令，照跑的先后。 */
  readonly calls: readonly Call[];

  run(call: Call): unknown;
  mark(): number;
  backTo(k: number): void;
  /** 发布一帧（核心的 Step.flush）。 */
  flush(): Changes;
  commit(): "committed" | "nothing" | "restored";
  cancel(): void;
}

const msgOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));
const sameCalls = (a: readonly Call[], b: readonly Call[]): boolean =>
  a.length === b.length && a.every((x, i) => x.name === b[i].name && sameArgs(x.args, b[i].args));

interface Admitted<W> { readonly call: Call; readonly def: CommandDef<W> }
/** 一条命令跑的时候已经立了几个记号（= 它在第几个记号之后）。 */
interface Ran { readonly call: Call; readonly after: number }
/** 重新打开的：原来那一条的命令和 id（重做回来时按 id 认）。 */
interface Reopened { readonly calls: readonly Call[]; readonly id: number }
/** 手势回头找 Gestures 的几样。 */
interface Host<W> {
  readonly wp: Workpiece; readonly w: W;
  admit(call: Call, who: string): Admitted<W>;
  closed(g: GestureImpl<W>): void;
  redoBack(id: number): void;
  canRedoBack(id: number): boolean;
  /** 外面叫的那一次命令说了什么（抛了 = 空）。 */
  said(cs: readonly CommandComment[]): void;
  /** 每条命令之后的门（没装 = undefined）。 */
  readonly afterCommand: ((step: Step) => void) | undefined;
}

class GestureImpl<W> implements Gesture {
  readonly label: string; readonly session: string | undefined;
  readonly #h: Host<W>; readonly #step: Step; readonly #reopened: Reopened | null;
  #ran: Ran[] = []; #closed = false;
  /** calls 交出去的那一份：跑了新命令、回了记号才换。 */
  #calls: readonly Call[] | null = null;
  constructor(h: Host<W>, step: Step, label: string, session: string | undefined, reopened: Reopened | null) {
    this.#h = h; this.#step = step; this.label = label; this.session = session; this.#reopened = reopened;
  }
  /** 关了：自己关的，或者这一步在手势外面被关掉了。 */
  get closed(): boolean { return this.#closed || this.#step.state !== "open"; }
  get calls(): readonly Call[] { return (this.#calls ??= Object.freeze(this.#ran.map((r) => r.call))); }

  #live(what: string): void {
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
  /** 收尾：关掉、取消、要的话重做回来；路上抛了的都收下交回，不往外漏（越权和重跑失败的收尾用）。 */
  #endCollect(redoBack: boolean): unknown[] {
    this.#close();
    const sup: unknown[] = [];
    try { if (this.#step.state === "open") this.#step.cancel(); } catch (e) { sup.push(e); }
    if (redoBack && this.#reopened) { try { this.#h.redoBack(this.#reopened.id); } catch (e) { sup.push(e); } }
    return sup;
  }
  /** @internal 重新打开重跑失败时用：照越权的收尾收，交回路上抛了的。 */
  _abandon(): unknown[] { return this.#closed ? [] : this.#endCollect(true); }
  /** 越权了：这一步还开着就取消，手势关掉，抛 CommandMisuseError。重新打开的 = 原来那一条重做回来（和取消一样）。
   *  收尾的路上订阅的人抛了、重做回来又抛 = 抛的还是越权的那个，那几个挂在 suppressed 上。 */
  #misuse(why: string): never {
    const sup = this.#endCollect(true);
    throw new CommandMisuseError(why, { suppressed: sup });
  }
  /** 重跑时口说不让（RefusedError）：不算命令用错了。收尾照旧（取消这一步、手势关掉、重新打开的那一条重做回来），抛出去的是那个 RefusedError 本身；
   *  收尾的路上又有抛的 = 抛 CommandMisuseError，cause 是那个 RefusedError，路上抛的挂在 suppressed。 */
  #refused(e: RefusedError): never {
    const sup = this.#endCollect(true);
    if (sup.length) throw new CommandMisuseError(`refused when run again, and the cleanup threw (${msgOf(e)})`, { cause: e, suppressed: sup });
    throw e;
  }
  /** 跑一条（已进门）。越权 = #misuse。抛了的原样往外抛，由调的人回去。said = 收它说的话（null = 重跑：照样查、不收）。 */
  #raw(a: Admitted<W>, said: CommandComment[] | null): unknown {
    const before = this.#step.marks, name = a.call.name;
    let out: unknown, err: unknown = null, threw = false, live = true;
    const comment = (c: CommandComment): void => {
      if (!live) throw new Error(`${name}: comment after the command returned`);
      const k = commentOf(c, name);
      if (said) said.push(k);
    };
    try { out = a.def.run(this.#h.w, this.#step.pass, a.call.args, comment); }
    catch (e) { err = e; threw = true; }
    live = false;
    if (this.#step.state !== "open") this.#misuse(`${a.call.name} closed the step (${this.#step.state})`);
    if (this.#step.marks !== before) this.#misuse(`${a.call.name} changed the marks (${before} → ${this.#step.marks})`);
    if (threw) throw err;
    return out;
  }
  /** 命令抛了之后：回到最近的记号，把那之后还算数的重跑。 */
  #restore(): void {
    const k = this.#step.marks;
    this.#step.rewindTo(k);
    for (const r of this.#ran) {
      if (r.after !== k) continue;
      let bad: unknown = null, threw = false;
      try { this.#raw(this.#h.admit(r.call, "run again"), null); }
      catch (e) { if (this.#closed) throw e; bad = e; threw = true; }
      if (threw && bad instanceof RefusedError) this.#refused(bad);
      if (threw) this.#misuse(`${r.call.name} threw when run again with the same args (${msgOf(bad)})`);
    }
  }

  run(call: Call): unknown { return this.#run(call, true); }
  /** @internal 重新打开时照记下的重跑：说的话不记。 */
  _replay(call: Call): unknown { return this.#run(call, false); }
  #run(call: Call, record: boolean): unknown {
    this.#live("run");
    const a = this.#h.admit(call, "run");
    const said: CommandComment[] | null = record ? [] : null;
    let out: unknown;
    // 每条命令之后的门（上岸表第 112 件）：命令跑完就叫；它抛 = 和命令自己抛了一样（回到最近的记号、那之后还算数的重跑、原样往外抛）。
    //   #restore 里的重跑不再叫门：那几条跑过一次、过了门，照同样的参数在同样的样子上重跑结果一样。
    try { out = this.#raw(a, said); this.#h.afterCommand?.(this.#step); }
    catch (e) { if (record) this.#h.said(NO_COMMENTS); if (!this.#closed) this.#restore(); throw e; }
    this.#ran.push({ call: a.call, after: this.#step.marks }); this.#calls = null;
    if (said) this.#h.said(said.length ? Object.freeze(said) : NO_COMMENTS);
    return out;
  }
  mark(): number { this.#live("mark"); return this.#step.mark(); }
  backTo(k: number): void {
    this.#live("backTo");
    this.#step.rewindTo(k);   // k 不对 = 核心抛，什么都没动
    let i = this.#ran.length;
    while (i > 0 && this.#ran[i - 1].after >= k) i--;
    if (i !== this.#ran.length) { this.#ran.length = i; this.#calls = null; }
  }
  flush(): Changes { this.#live("flush"); return this.#step.flush(); }

  commit(): "committed" | "nothing" | "restored" {
    this.#live("commit");
    const re = this.#reopened;
    if (re && this.#h.canRedoBack(re.id) && sameCalls(this.calls, re.calls)) { this.#end(true); return "restored"; }
    if (!this.#ran.length) { this.#end(false); return "nothing"; }   // 重新打开的：原来那一条留在重做那一头
    const h = this.#h.wp.history, top = h.peek("undo");
    try { this.#step.commit(this.#step.joinsTopHistoryStep ? undefined : makeMeta(this.label, this.calls, this.session)); }
    catch (e) {
      if (this.#step.state === "open") throw e;   // 落定的门不让：手势照旧开着、样子没变
      this.#close();
      // 落定没成（CommitError）= 原来那一条重做回来；订阅的人抛了（ListenerError）= 已经落定了，不重做回来
      if (re && !(e instanceof ListenerError)) this.#h.redoBack(re.id);
      throw e;
    }
    this.#close();
    if (this.#step.joinsTopHistoryStep) return this.#step.wroteHistory ? "committed" : "nothing";
    return h.peek("undo") !== top ? "committed" : "nothing";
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
      canRedoBack: (id) => wp.history.peek("redo")?.id === id,
      redoBack: (id) => { if (wp.history.peek("redo")?.id === id) wp.history.redo(); },
      said: (cs) => { this.#last = cs; },
    };
  }
  /** 最近一次外面叫的命令（Gesture.run）说了什么：冻住的，没说 = 空。下一次叫就换掉；那一条抛了 = 空；退回、重跑不碰它；不进历史。 */
  get lastComments(): readonly CommandComment[] { return this.#last; }
  /** @internal 调的人那一头抛了（立记号被拒、改上一条没成又跑回原来那条）：当它没说。 */
  _forgetComments(): void { this.#last = NO_COMMENTS; }
  get open(): Gesture | null { const g = this.#open; return g && !g.closed ? g : null; }
  /** 撤销、重做、历史的条目从这里走。 */
  get history(): History { return this.#wp.history; }

  /** 进门：名字在表里；参数是 JSON（undefined 可以）。交回冻住的一份。不是 = 抛，什么都没动。 */
  #admit(call: Call, who: string): Admitted<W> {
    if (!call || typeof call !== "object" || typeof call.name !== "string" || !call.name) throw new Error(`${who}: a call is { name, args? }`);
    const def = this.table.get(call.name);
    if (!def) throw new Error(`${who}: no command named ${call.name}`);
    if (ADMITTED.has(call)) return { call, def };
    const args = call.args === undefined ? undefined : copyArgs(call.args, `${who}: ${call.name} args`);
    const c: Call = Object.freeze(args === undefined ? { name: call.name } : { name: call.name, args });
    ADMITTED.add(c);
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
  begin(opts: { readonly label: string; readonly session?: string; readonly joinTopHistoryStep: true }): Gesture | { readonly refused: "notAtHistoryTop" | "historyEmpty" };
  begin(opts: { readonly label: string; readonly session?: string; readonly joinTopHistoryStep?: false }): Gesture;
  begin(opts: { readonly label: string; readonly session?: string; readonly joinTopHistoryStep?: boolean }): Gesture | { readonly refused: "notAtHistoryTop" | "historyEmpty" } {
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
  /** 把最上面那一条历史重新变成开着的手势（马后炮）。打不开 = null，什么都没动（撤的那一下、或者重跑记下来的命令被口拒了也是）；撤的时候对调抛了（FlipError）= 原样抛。 */
  reopen(): Gesture | null {
    if (this.open !== null || this.#wp.open !== null) return null;
    const h = this.#wp.history, top = h.peek("undo"), m = gestureMeta(top);
    if (!top || !m || !m.calls.length || !m.calls.every((c) => this.table.get(c.name) !== undefined)) return null;
    // 撤掉原来那一条已经做完、订阅的人抛了（U4）：那一下不回头——手势照样开出来、命令照样重跑，都做完之后再把它抛出去（手势开着，从 open 拿）
    let late: ListenerError | null = null;
    try { h.undo(); }
    catch (e) { if (e instanceof RefusedError) return null; if (e instanceof ListenerError) late = e; else throw e; }
    // 丙 3：整条撤掉之后，接在后面的几笔扔掉（它们不改内容，随时可以扔）；取消 / 原样落定时重做回来的只有第一笔
    h._trimJoined(top.id);
    const g = this.#start(m.label, m.session, { calls: m.calls, id: top.id });
    for (const c of m.calls) {
      try { g._replay(c); }
      catch (e) {
        // 取消 = 原来那一条重做回来（越权的那条路已经重做回来了）；路上又抛了的挂在 suppressed
        const sup = [...(late ? [late] : []), ...g._abandon()];
        // 重跑时口说不让 = 打不开，什么都没动（和撤的那一下被口拒一样）；收尾的路上有抛的、或者攒着撤销时订阅的人抛的 = 照旧抛，cause 是它
        if (e instanceof RefusedError) {
          if (!sup.length) return null;
          throw new CommandMisuseError(`reopen: refused when run again with the args it was recorded with (${msgOf(e)})`, { cause: e, suppressed: sup });
        }
        throw new CommandMisuseError(`reopen: a command threw when run again with the args it was recorded with (${msgOf(e)})`, { cause: e, suppressed: sup });
      }
      // 立记号被组件拒了（U9）：取消（原来那一条重做回来），拒的那个错原样抛出去，不说成「命令重跑时抛了」
      try { g.mark(); }
      catch (e) { g._abandon(); throw e; }
    }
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
