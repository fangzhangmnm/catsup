// lib/commands/index.ts —— 预演的底座：命令表、手势（第七刀，施工单 ai-docs/20261121-knife7-preview-base-workorder.md 第三节）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第七刀）。只 import lib/workpiece 出口上的东西。
// 不变量（3.3 第 1 条）：任何时候工件的样子 = 这一步开始时的样子，依次跑过 calls 里的每一条。
// 手势的第 k 个保存点 = 工件这一步的第 k 个保存点（个数永远相等）；命令抛了 = 退到最后一个保存点、把那之后还算数的命令重跑一遍。
import { RuleRefusedError, encode, freeze, jsonValueProblem, type Command, type Json, type RuleProblem, type Step, type Workpiece } from "../workpiece/index.ts";

export type Call = Command;
/** 命令拿到的一步：类型上没有立保存点、退回、试查、落定、取消。 */
export type CommandStep = Omit<Step, "savepoint" | "savepoints" | "rewind" | "check" | "commit" | "cancel">;
/** 命令能读的工件的面。 */
export type Reader = Pick<Workpiece, "asset" | "assets" | "parts" | "refs" | "workbench" | "workbenchNames">;

export interface CommandDef {
  /** 照参数往这一步里写。结果只看两样：进来时工件的样子、参数。返回值原样交回给调的人，底座不存。 */
  run(wp: Reader, step: CommandStep, args: Json | undefined): unknown;
  /** exact（缺省）= 照参数重跑得到一模一样的；none = 重放不出来。 */
  readonly replay?: "exact" | "none";
}
export class CommandTable {
  readonly #defs = new Map<string, CommandDef>();
  define(name: string, def: CommandDef): void {
    if (typeof name !== "string" || !name) throw new Error("define: a command has a non-empty name");
    if (this.#defs.has(name)) throw new Error(`define: ${name} is already defined`);
    if (!def || typeof def.run !== "function") throw new Error(`define: ${name} has no run`);
    if (def.replay !== undefined && def.replay !== "exact" && def.replay !== "none") throw new Error(`define: ${name} replay is exact | none`);
    this.#defs.set(name, def);
  }
  get(name: string): CommandDef | undefined { return this.#defs.get(name); }
  names(): readonly string[] { return Object.freeze([...this.#defs.keys()]); }
}

/** 开手势时带的小表：别人要动历史、要存盘时，这个挂着的事务怎么收口（3.4）。 */
export interface GesturePolicy {
  readonly undo: { readonly close: "cancel" | "commit" | "back" | "none"; readonly thenUndo: boolean };
  readonly redo: "cancel-then-redo" | "ignore";
  readonly interrupted: "cancel" | "stay" | "commit";
  readonly idleSave: "wait" | "cancel";
  readonly explicitSave: "commit" | "cancel" | "ask";
}
const policy = (p: GesturePolicy): GesturePolicy => Object.freeze({ ...p, undo: Object.freeze({ ...p.undo }) });
export const HELD: GesturePolicy = policy({ undo: { close: "cancel", thenUndo: false }, redo: "ignore", interrupted: "cancel", idleSave: "wait", explicitSave: "cancel" });
export const HOVER: GesturePolicy = policy({ undo: { close: "cancel", thenUndo: true }, redo: "cancel-then-redo", interrupted: "cancel", idleSave: "cancel", explicitSave: "cancel" });
export const PANEL: GesturePolicy = policy({ undo: { close: "cancel", thenUndo: false }, redo: "ignore", interrupted: "stay", idleSave: "wait", explicitSave: "commit" });
export const MICRO: GesturePolicy = policy({ undo: { close: "commit", thenUndo: true }, redo: "ignore", interrupted: "commit", idleSave: "wait", explicitSave: "commit" });

function policyProblem(p: unknown): string | null {
  if (!p || typeof p !== "object") return "a policy is an object";
  const q = p as Record<string, unknown>, u = q.undo as Record<string, unknown> | undefined;
  if (!u || typeof u !== "object") return "policy.undo is { close, thenUndo }";
  if (!["cancel", "commit", "back", "none"].includes(u.close as string)) return `policy.undo.close is cancel | commit | back | none, got ${JSON.stringify(u.close)}`;
  if (typeof u.thenUndo !== "boolean") return "policy.undo.thenUndo is a boolean";
  if (u.close === "none" && u.thenUndo) return "policy.undo: close none cannot thenUndo";
  if (!["cancel-then-redo", "ignore"].includes(q.redo as string)) return `policy.redo is cancel-then-redo | ignore, got ${JSON.stringify(q.redo)}`;
  if (!["cancel", "stay", "commit"].includes(q.interrupted as string)) return `policy.interrupted is cancel | stay | commit, got ${JSON.stringify(q.interrupted)}`;
  if (!["wait", "cancel"].includes(q.idleSave as string)) return `policy.idleSave is wait | cancel, got ${JSON.stringify(q.idleSave)}`;
  if (!["commit", "cancel", "ask"].includes(q.explicitSave as string)) return `policy.explicitSave is commit | cancel | ask, got ${JSON.stringify(q.explicitSave)}`;
  return null;
}

/** 命令越权（落定、取消、撤销、立保存点、退回了这一步），或者重新打开落定时试查过了真落定却被拒。 */
export class CommandMisuseError extends Error { override name = "CommandMisuseError"; }

export interface Gesture {
  readonly label: string;
  readonly policy: GesturePolicy;
  readonly session: string | undefined;
  readonly closed: boolean;
  readonly calls: readonly Call[];
  readonly marks: number;
  readonly deferred: number;
  readonly reopened: readonly (readonly Call[])[] | null;
  run(call: Call): unknown;
  mark(): number;
  backTo(k: number): void;
  preview(call: Call): unknown;
  commit(): "committed" | "nothing" | "restored";
  cancel(): void;
}

function deepFreeze<T>(v: T): T {
  if (v && typeof v === "object" && !Object.isFrozen(v)) { Object.freeze(v); for (const x of Object.values(v as object)) deepFreeze(x); }
  return v;
}
/** 进门：名字认识、参数写得成 JSON；交回冻住的一份（3.2 第 2 条）。查不过 = 抛，什么都没动。 */
function admit(table: CommandTable, call: Call, who: string): { call: Call; def: CommandDef } {
  if (!call || typeof call !== "object" || typeof call.name !== "string" || !call.name) throw new Error(`${who}: a call is { name, args? }`);
  const def = table.get(call.name);
  if (!def) throw new Error(`${who}: no command named ${call.name}`);
  if (call.args !== undefined) { const p = jsonValueProblem(call.args, `${call.name} args`); if (p) throw new Error(`${who}: ${p}`); }
  const frozen = Object.freeze(call.args === undefined ? { name: call.name } : { name: call.name, args: deepFreeze(structuredClone(call.args)) });
  return { call: frozen, def };
}
const sameCalls = (a: readonly Call[], b: readonly Call[]): boolean => a.length === b.length && a.every((x, i) => x.name === b[i].name && JSON.stringify(x.args) === JSON.stringify(b[i].args));

const STEP_FORBIDDEN = new Set<PropertyKey>(["savepoint", "savepoints", "rewind", "check", "commit", "cancel"]);
const READER_KEYS = new Set<PropertyKey>(["asset", "assets", "parts", "refs", "workbench", "workbenchNames"]);
/** 越权的探子：命令碰了不该碰的就记一笔（3.7 第三行）。 */
interface Tripwire { tripped: string | null }
function guard<T extends object>(target: T, allowed: (k: PropertyKey) => boolean, wire: Tripwire, what: string): T {
  const bound = new Map<PropertyKey, unknown>();
  return new Proxy(target, {
    get(t, k) {
      if (typeof k === "symbol" && !allowed(k)) return Reflect.get(t, k, t);
      if (!allowed(k)) { const fn = () => { wire.tripped ??= `${what}.${String(k)}`; throw new CommandMisuseError(`a command may not use ${what}.${String(k)}`); }; return fn; }
      const v = Reflect.get(t, k, t);
      if (typeof v !== "function") return v;
      let b = bound.get(k); if (!b) { b = (v as (...a: unknown[]) => unknown).bind(t); bound.set(k, b); }
      return b;
    },
    set() { wire.tripped ??= `${what} (write)`; throw new CommandMisuseError(`a command may not write ${what}`); },
  });
}

interface Ran { readonly call: Call; readonly after: number }   // after = 跑它时已经立了几个保存点
type Reopened = { readonly calls: readonly (readonly Call[])[]; readonly sessions: readonly (string | undefined)[] };

class GestureImpl implements Gesture {
  readonly label: string; readonly policy: GesturePolicy; readonly session: string | undefined;
  #g: Gestures; #step: Step; #cmd: CommandStep; #wire: Tripwire;
  #ran: Ran[] = []; #marks = 0; #closed = false; #deferred = 0;
  /** 重新打开的（第四段）：原来那 n 条各自的命令、各自的记号。 */
  #reopened: Reopened | null;
  constructor(g: Gestures, step: Step, label: string, pol: GesturePolicy, session: string | undefined, reopened: Reopened | null) {
    this.#g = g; this.#step = step; this.label = label; this.policy = pol; this.session = session; this.#reopened = reopened;
    this.#wire = g._wire;
    this.#cmd = guard(step as CommandStep, (k) => !STEP_FORBIDDEN.has(k), this.#wire, "step");
  }
  get closed(): boolean { return this.#closed; }
  get calls(): readonly Call[] { return Object.freeze(this.#ran.map((r) => r.call)); }
  get marks(): number { return this.#marks; }
  get deferred(): number { return this.#deferred; }
  get reopened(): readonly (readonly Call[])[] | null { return this.#reopened?.calls ?? null; }
  /** 给 Gestures 用的。 */
  static inner(x: GestureImpl) {
    return {
      step: x.#step, ran: x.#ran, reopened: x.#reopened,
      defer: () => { x.#deferred++; }, close: () => { x.#close(); },
      /** 退到开头、照 #ran 和保存点重建（落定试查失败时恢复成调落定之前的样子）。 */
      rebuild: () => { x.#rewind(0); for (let lv = 0; lv <= x.#marks; lv++) { for (const r of x.#ran) if (r.after === lv) x.#raw(r.call, x.#g._table.get(r.call.name)!, lv); if (lv < x.#marks) x.#step.savepoint(); } },
      /** 退到开头，照一组一组跑，每组跑完试查一次；交回第一处不空的 problems（都空 = null）。跑完这一步里没有保存点。 */
      trial: (groups: readonly (readonly Call[])[]): readonly RuleProblem[] | null => {
        x.#rewind(0);
        let bad: readonly RuleProblem[] | null = null;
        for (const grp of groups) { for (const c of grp) x.#raw(c, x.#g._table.get(c.name)!, 0); const p = x.#step.check(); if (p.length && !bad) bad = p; }
        return bad;
      },
    };
  }

  #live(what: string): void { if (this.#closed) throw new Error(`${what}: this gesture is closed`); }
  #close(): void { if (!this.#closed) { this.#closed = true; this.#g._closed(this); } }
  /** 越权了：能取消就取消这一步，手势关掉，抛 CommandMisuseError（3.7 第三行）。 */
  #misuse(why: string): never {
    if (this.#step.open) this.#step.cancel();
    this.#close();
    throw new CommandMisuseError(why);
  }
  /** 跑一条（已进门）；越权 = #misuse。抛了的原样往外抛，由调的人退回。 */
  #raw(call: Call, def: CommandDef, before = this.#marks): unknown {
    let out: unknown, err: unknown = null, threw = false;
    try { out = def.run(this.#g._reader, this.#cmd, call.args); } catch (e) { err = e; threw = true; }
    if (this.#wire.tripped) this.#misuse(`${call.name} used ${this.#wire.tripped}`);
    if (!this.#step.open) this.#misuse(`${call.name} closed the step`);
    if (this.#step.savepoints !== before) this.#misuse(`${call.name} changed the savepoints (${before} → ${this.#step.savepoints})`);
    if (threw) throw err;
    return out;
  }
  /** 退到第 k 个保存点（不动 #ran）。 */
  #rewind(k: number): void { if (k === 0) this.#step.rewind(); else this.#step.rewind(k); }
  /** 命令抛了之后：退到最后一个保存点，把那之后还算数的重跑（它们跑过一次没抛，3.2 第 1 条 = 这次也不抛）。 */
  #restore(): void {
    this.#rewind(this.#marks);
    for (const r of this.#ran) if (r.after === this.#marks) {
      try { this.#raw(r.call, this.#g._table.get(r.call.name)!); }
      catch (e) { if (e instanceof CommandMisuseError) throw e; this.#misuse(`${r.call.name} threw when run again with the same args (${(e as Error).message})`); }
    }
  }
  run(call: Call): unknown {
    this.#live("run");
    const a = admit(this.#g._table, call, "run");
    let out: unknown;
    try { out = this.#raw(a.call, a.def); }
    catch (e) { if (e instanceof CommandMisuseError) throw e; this.#restore(); throw e; }
    this.#ran.push({ call: a.call, after: this.#marks });
    return out;
  }
  mark(): number {
    this.#live("mark");
    const n = this.#step.savepoint();
    if (n !== this.#marks + 1) this.#misuse(`mark: the step has ${n} savepoints, the gesture expected ${this.#marks + 1}`);
    return (this.#marks = n);
  }
  backTo(k: number): void {
    this.#live("backTo");
    if (!Number.isInteger(k) || k < 0 || k > this.#marks) throw new Error(`backTo: k is a whole number 0..${this.#marks}, got ${k}`);
    this.#rewind(k);
    let i = this.#ran.length; while (i > 0 && this.#ran[i - 1].after >= k) i--;
    this.#ran.length = i;
    this.#marks = k;
  }
  preview(call: Call): unknown {
    this.#live("preview");
    const a = admit(this.#g._table, call, "preview");
    let i = this.#ran.length; while (i > 0 && this.#ran[i - 1].after === this.#marks) i--;
    const tail = this.#ran.splice(i);
    if (tail.length) this.#rewind(this.#marks);
    let out: unknown;
    try { out = this.#raw(a.call, a.def); }
    catch (e) {
      if (e instanceof CommandMisuseError) throw e;
      this.#ran.push(...tail); this.#restore();   // 回到上一次预演还在的样子
      throw e;
    }
    this.#ran.push({ call: a.call, after: this.#marks });
    return out;
  }
  commit(): "committed" | "nothing" | "restored" {
    this.#live("commit");
    if (this.#reopened) return this.#g._commitReopened(this);
    if (!this.#ran.length) { this.#step.cancel(); this.#close(); return "nothing"; }
    const wp = this.#g._wp, seq = wp.historySeq;
    try { this.#step.commit(this.calls, this.session !== undefined ? { session: this.session } : undefined); }
    catch (e) {
      if (e instanceof RuleRefusedError && this.#step.open) throw e;   // 手势照旧开着、样子没变
      if (this.#step.open) this.#step.cancel();
      this.#close();
      throw e;
    }
    this.#close();
    return wp.historySeq === seq ? "nothing" : "committed";
  }
  cancel(): void {
    this.#live("cancel");
    this.#step.cancel();
    this.#close();
    if (this.#reopened) this.#g._redoBack(this.#reopened.calls.length);
  }
}

export class Gestures {
  readonly _wp: Workpiece; readonly _table: CommandTable; readonly _reader: Reader;
  /** 越权的探子：读面和每个手势给命令的那一步共用这一份；开一个手势时清掉。 */
  readonly _wire: Tripwire = { tripped: null };
  #open: GestureImpl | null = null;
  constructor(wp: Workpiece, table: CommandTable) {
    this._wp = wp; this._table = table;
    this._reader = guard(wp as Reader, (k) => READER_KEYS.has(k), this._wire, "workpiece");
  }
  get open(): Gesture | null { return this.#open; }
  /** 给 GestureImpl 用的：手势关了。 */
  _closed(g: GestureImpl): void { if (this.#open === g) this.#open = null; }

  begin(opts: { readonly label: string; readonly policy?: GesturePolicy; readonly session?: string }): Gesture {
    if (this.#open) throw new Error(`begin: the gesture ${this.#open.label} is still open`);
    if (!opts || typeof opts.label !== "string" || !opts.label) throw new Error("begin: a gesture has a non-empty label");
    const pol = opts.policy === undefined ? HELD : opts.policy, p = policyProblem(pol);
    if (p) throw new Error(`begin: ${p}`);
    if (opts.session !== undefined && (typeof opts.session !== "string" || !opts.session)) throw new Error("begin: session, when given, is a non-empty string");
    return this.#start(opts.label, policy(pol), opts.session, null);
  }
  #start(label: string, pol: GesturePolicy, session: string | undefined, reopened: Reopened | null): GestureImpl {
    const step = this._wp.begin({ name: label });
    this._wire.tripped = null;
    const g = new GestureImpl(this, step, label, pol, session, reopened);
    this.#open = g;
    return g;
  }
  do(call: Call, opts?: { readonly session?: string }): unknown {
    if (this.#open) throw new Error(`do: the gesture ${this.#open.label} is still open`);
    const a = admit(this._table, call, "do");
    const g = this.begin({ label: a.call.name, ...(opts?.session !== undefined ? { session: opts.session } : {}) });
    let out: unknown;
    try { out = g.run(a.call); g.commit(); }
    catch (e) { if (!g.closed) g.cancel(); throw e; }
    return out;
  }

  // —— 第三段：撤销键、重做键、被打断、要存盘（3.4）——
  undo(): { readonly closed: "cancel" | "commit" | "back" | null; readonly undone: boolean } {
    const g = this.#open;
    if (!g) return { closed: null, undone: this._wp.undo() !== null };
    const { close, thenUndo } = g.policy.undo;
    let closed: "cancel" | "commit" | "back" | null = null;
    if (close === "cancel") { g.cancel(); closed = "cancel"; }
    else if (close === "commit") { g.commit(); closed = "commit"; }
    else if (close === "back") {
      if (g.marks >= 1) { g.backTo(g.marks - 1); return { closed: "back", undone: false }; }
      g.cancel(); closed = "cancel";
    } else return { closed: null, undone: false };
    return { closed, undone: g.closed && thenUndo ? this._wp.undo() !== null : false };
  }
  redo(): { readonly closed: "cancel" | null; readonly redone: boolean } {
    const g = this.#open;
    if (!g) return { closed: null, redone: this._wp.redo() !== null };
    if (g.policy.redo === "ignore") return { closed: null, redone: false };
    g.cancel();
    return { closed: "cancel", redone: this._wp.redo() !== null };
  }
  interrupt(): "cancel" | "commit" | "stay" | null {
    const g = this.#open;
    if (!g) return null;
    const how = g.policy.interrupted;
    if (how === "cancel") { g.cancel(); return "cancel"; }
    if (how === "stay") return "stay";
    try { g.commit(); return "commit"; } catch (e) { if (e instanceof RuleRefusedError && !g.closed) return "stay"; throw e; }
  }
  beforeSave(kind: "idle" | "explicit" | "leaving"): "go" | "wait" | "ask" {
    if (kind !== "idle" && kind !== "explicit" && kind !== "leaving") throw new Error(`beforeSave: idle | explicit | leaving, got ${JSON.stringify(kind)}`);
    const g = this.#open;
    if (!g) return "go";
    if (kind === "leaving") { g.cancel(); return "go"; }
    if (kind === "idle") {
      if (g.policy.idleSave === "wait") { GestureImpl.inner(g).defer(); return "wait"; }
      g.cancel(); return "go";
    }
    const how = g.policy.explicitSave;
    if (how === "ask") return "ask";
    if (how === "cancel") { g.cancel(); return "go"; }
    try { g.commit(); return "go"; } catch (e) { if (e instanceof RuleRefusedError && !g.closed) return "ask"; throw e; }
  }

  // —— 第四段：重新打开、会话、重放（3.5、3.6）——
  /** 重做回来 n 条（取消重新打开的手势时用）。 */
  _redoBack(n: number): void { for (let i = 0; i < n; i++) this._wp.redo(); }
  /** 照名字找命令；不认识 / none = 交 null。 */
  #exact(calls: readonly Call[]): boolean { return calls.every((c) => { const d = this._table.get(c.name); return !!d && (d.replay ?? "exact") === "exact"; }); }

  reopen(n = 1, pol: GesturePolicy = HELD): Gesture | null {
    const p = policyProblem(pol);
    if (p) throw new Error(`reopen: ${p}`);
    if (this.#open || !Number.isInteger(n) || n < 1) return null;
    const wp = this._wp, picked: { calls: readonly Call[]; session: string | undefined }[] = [];
    for (let i = n - 1; i >= 0; i--) { const h = wp.peekUndo(i); if (!h) return null; picked.push({ calls: h.commands, session: h.session }); }
    if (!picked.every((e) => e.calls.length && this.#exact(e.calls))) return null;
    // 撤销这 n 条；撤到一半撤不动 = 把撤掉的重做回去
    let undone = 0;
    for (; undone < n; undone++) { let ok = false; try { ok = wp.undo() !== null; } catch { ok = false; } if (!ok) break; }
    if (undone < n) { this._redoBack(undone); return null; }
    const reopened: Reopened = { calls: Object.freeze(picked.map((e) => Object.freeze([...e.calls]))), sessions: Object.freeze(picked.map((e) => e.session)) };
    const g = this.#start(`reopen ${n}`, policy(pol), picked[n - 1].session, reopened);
    try { for (const e of picked) for (const c of e.calls) { g.run(c); g.mark(); } }
    catch (e) {
      if (!g.closed) { GestureImpl.inner(g).step.cancel(); GestureImpl.inner(g).close(); }
      this._redoBack(n);
      throw new CommandMisuseError(`reopen: a command threw when run again with the args it was recorded with (${(e as Error).message})`);
    }
    return g;
  }
  _commitReopened(g: GestureImpl): "committed" | "nothing" | "restored" {
    const x = GestureImpl.inner(g), orig = x.reopened!, n = orig.calls.length, now = g.calls;
    if (sameCalls(now, orig.calls.flat())) { x.step.cancel(); x.close(); this._redoBack(n); return "restored"; }
    if (n === 1) {
      if (!now.length) { x.step.cancel(); x.close(); return "nothing"; }
      const seq = this._wp.historySeq;
      try { x.step.commit(now, g.session !== undefined ? { session: g.session } : undefined); }
      catch (e) {
        if (e instanceof RuleRefusedError && x.step.open) throw e;
        if (x.step.open) x.step.cancel();
        x.close(); this._redoBack(n);
        throw e;
      }
      x.close();
      return this._wp.historySeq === seq ? "nothing" : "committed";
    }
    // n > 1：照原来的分法分组
    const counts = orig.calls.map((c) => c.length), total = counts.reduce((a, b) => a + b, 0);
    if (now.length !== total) throw new Error(`commit: this reopened gesture splits back into ${n} history entries of ${counts.join(" + ")} commands, but it now has ${now.length}`);
    const groups: Call[][] = []; let at = 0;
    for (const k of counts) { groups.push(now.slice(at, at + k)); at += k; }
    const bad = x.trial(groups);
    if (bad) { x.rebuild(); throw new RuleRefusedError(bad); }
    x.step.cancel(); x.close();
    let made = 0;
    for (const [i, grp] of groups.entries()) {
      const s = orig.sessions[i], one = this.#start(`reopen ${i + 1}/${n}`, HELD, s, null);
      try { for (const c of grp) one.run(c); }
      catch (e) { if (!one.closed) one.cancel(); throw new CommandMisuseError(`commit: entry ${i + 1} threw when run for real after the trial passed (${(e as Error).message})`); }
      let r: string;
      try { r = one.commit(); }
      catch (e) { if (!one.closed) one.cancel(); if (e instanceof RuleRefusedError) throw new CommandMisuseError(`commit: entry ${i + 1} was refused for real after the trial passed: ${e.message}`); throw e; }
      if (r === "committed") made++;
    }
    return made ? "committed" : "nothing";
  }
  topSession(): { readonly session: string; readonly count: number } | null {
    const top = this._wp.peekUndo();
    if (!top || top.session === undefined) return null;
    let count = 1;
    for (let h = this._wp.peekUndo(count); h && h.session === top.session; h = this._wp.peekUndo(++count));
    return Object.freeze({ session: top.session, count });
  }
  replay(entries: readonly (readonly Call[])[]): void {
    if (this.#open) throw new Error(`replay: the gesture ${this.#open.label} is still open`);
    if (!Array.isArray(entries)) throw new Error("replay: entries is a list of lists of calls");
    const admitted = entries.map((e, i) => {
      if (!Array.isArray(e)) throw new Error(`replay: entry ${i + 1} is not a list of calls`);
      return e.map((c) => { const a = admit(this._table, c, `replay entry ${i + 1}`); if ((a.def.replay ?? "exact") !== "exact") throw new Error(`replay: entry ${i + 1}: ${c.name} cannot be replayed`); return a.call; });
    });
    for (const [i, e] of admitted.entries()) {
      const g = this.#start(`replay ${i + 1}`, HELD, undefined, null);
      try { for (const c of e) g.run(c); g.commit(); }
      catch (err) { if (!g.closed) g.cancel(); throw new Error(`replay: entry ${i + 1} failed: ${(err as Error).message}`, { cause: err }); }
    }
  }
}

export type { RuleProblem };

// —— 第五段：命令的体检（3.8）——

/** 「一样」= encode(freeze(wp)) 的字节逐个一样 + 工作台每个名字的值一样。 */
interface Shot { readonly files: ReadonlyMap<string, Uint8Array>; readonly bench: string }
async function shot(wp: Workpiece): Promise<Shot> {
  return { files: await encode(freeze(wp, { writtenBy: "checkCommand" })), bench: JSON.stringify(wp.workbenchNames().map((n) => [n, wp.workbench(n) ?? null])) };
}
/** 第一处不一样（一样 = null）。 */
function diff(a: Shot, b: Shot): string | null {
  if (a.bench !== b.bench) return `workbench differs: ${a.bench.slice(0, 200)} vs ${b.bench.slice(0, 200)}`;
  const ka = [...a.files.keys()].sort(), kb = [...b.files.keys()].sort();
  if (ka.join("|") !== kb.join("|")) return `files differ: [${ka.join(", ")}] vs [${kb.join(", ")}]`;
  for (const k of ka) { const x = a.files.get(k)!, y = b.files.get(k)!; if (x.length !== y.length || x.some((v, i) => v !== y[i])) return `bytes of ${k} differ`; }
  return null;
}
/** 返回值的比法：类型化数组当数组、undefined 当 null。 */
const canon = (v: unknown): string => JSON.stringify(v, (_k, x: unknown) => (ArrayBuffer.isView(x) ? Array.from(x as unknown as ArrayLike<number>) : x === undefined ? null : x)) ?? "null";
/** 体检第 6 条用的哨兵：只写工作台的一个名字（3.8 第 6 条「和调之前一样」要在手势开着时比，工件开着一步时 freeze 不了——两份各跑一条哨兵再落定、比落定之后的）。 */
const SENTINEL = "\u0000checkCommand.sentinel";

export async function checkCommand(make: () => { wp: Workpiece; table: CommandTable }, call: Call, other?: Call): Promise<void> {
  const name = call?.name;
  const fail = (k: number, what: string): never => { throw new Error(`checkCommand ${name}: check ${k} (${what})`); };
  const fresh = () => { const m = make(); return { wp: m.wp, table: m.table, g: new Gestures(m.wp, m.table) }; };
  const def = make().table.get(name);
  if (!def) throw new Error(`checkCommand: unknown command ${name}`);
  // 先看它跑起来抛不抛
  let throws = false;
  { const A = fresh(); try { A.g.do(call); } catch { throws = true; } }
  if (throws) {
    // 6. 抛了不留半截：手势里 run(call) 抛了之后和调之前一样、手势还开着
    const A = fresh(), B = fresh();
    for (const X of [A, B]) X.table.define(SENTINEL, { run: (_wp, s) => { s.setWorkbench(SENTINEL, true); } });
    const x = A.g.begin({ label: "check 6" });
    let threw = false; try { x.run(call); } catch { threw = true; }
    if (!threw) fail(6, "it threw under do but not under run");
    if (x.closed || A.g.open !== x) fail(6, "the gesture closed after the command threw");
    if (x.calls.length !== 0) fail(6, "the call that threw was kept in calls");
    x.run({ name: SENTINEL }); x.commit();
    B.g.do({ name: SENTINEL });
    const d = diff(await shot(A.wp), await shot(B.wp)); if (d) fail(6, `it left something behind after throwing: ${d}`);
    return;
  }
  // 1. 跑两遍一样
  { const A = fresh(), B = fresh(); const ra = A.g.do(call), rb = B.g.do(call);
    const d = diff(await shot(A.wp), await shot(B.wp)); if (d) fail(1, `two runs differ: ${d}`);
    if (canon(ra) !== canon(rb)) fail(1, `return values differ: ${canon(ra).slice(0, 200)} vs ${canon(rb).slice(0, 200)}`); }
  // 2. 先预演别的再预演它
  if (other !== undefined) {
    const A = fresh(), B = fresh();
    const x = A.g.begin({ label: "check 2" }); x.preview(other); x.preview(call); x.commit();
    B.g.do(call);
    const d = diff(await shot(A.wp), await shot(B.wp)); if (d) fail(2, `preview(other) then preview(call) differs from do(call): ${d}`);
    const ha = JSON.stringify(A.wp.peekUndo()?.commands), hb = JSON.stringify(B.wp.peekUndo()?.commands);
    if (ha !== hb) fail(2, `history entry differs: ${ha} vs ${hb}`);
  }
  // 3. 取消无痕
  { const A = fresh(); const s0 = await shot(A.wp), n0 = A.wp.history.length, d0 = A.wp.isDirty();
    const x = A.g.begin({ label: "check 3" }); x.run(call); x.cancel();
    const d = diff(s0, await shot(A.wp)); if (d) fail(3, `cancel left a trace: ${d}`);
    if (A.wp.history.length !== n0) fail(3, "history length changed"); if (A.wp.isDirty() !== d0) fail(3, "isDirty changed"); }
  // 4. 撤销重做
  { const A = fresh(); const s0 = await shot(A.wp); A.g.do(call); const s1 = await shot(A.wp);
    A.wp.undo(); let d = diff(s0, await shot(A.wp)); if (d) fail(4, `undo differs from before: ${d}`);
    A.wp.redo(); d = diff(s1, await shot(A.wp)); if (d) fail(4, `redo differs from after: ${d}`); }
  // 5. 照历史重放一样（none 的命令本来就重放不出来：不查这一条）
  if ((def.replay ?? "exact") === "exact") {
    const A = fresh(), B = fresh(); A.g.do(call);
    const top = A.wp.peekUndo(); if (!top) fail(5, "no history entry");
    B.g.replay([top!.commands]);
    const d = diff(await shot(A.wp), await shot(B.wp)); if (d) fail(5, `replay of the history entry differs: ${d}`);
  }
}
