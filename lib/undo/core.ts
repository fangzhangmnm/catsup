// lib/undo/core.ts —— 撤销系统的核心：一步、记号、历史、发布、门（大刀第一刀「底盘」，施工单 ai-docs/20261121-big-knife-workorder.md 第一刀第 1、2 节）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，大刀第一刀）。
// 不认识任何具体的数据：数据住在组件里（合同 = WorkpieceComponent），核心只管通行证、记号的次数、历史的游标和额度、发布的时刻、门。
// 时间线和额度照老的 lib/undo-tables/timeline.ts 搬过来（不是 import）：按字节，整条驱逐，最老的先走，最新的一条一直在；
//   游标在栈底还超（把额度调小时会有）= 从等着重做那一头最远的丢起。丢掉的每条记录都叫一次组件的 dispose。
// 本文件不 import 任何东西。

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
  /** 落定：开头到现在封成一条记录，记号全部作废。真没变 = null。content = 这一步里它的内容变没变（只有看法变 = false）。 */
  seal(): { readonly rec: R; readonly content: boolean } | null;
  /** 把记录和现在对调，交回反过来的那一条。对调两次 = 没动。 */
  swap(rec: R): R;
  /** 估这条记录占多少字节。 */
  bytes(rec: R): number;
  /** 这条记录不要了。 */
  dispose(rec: R): void;
  /** 变了什么。"step" = 这一步开头到现在（只在一步开着时问，不清账）；"publish" = 上一次发布到现在（问完清账）。
   *  只报真不一样的：写了又写回原值的不算。什么都没变 = null。样子由组件自己定，核心只看 content。 */
  changes(since: "step" | "publish"): ({ readonly content: boolean } & object) | null;
}

/** 门不让 = 这个。什么都没动。 */
export class RefusedError extends Error {
  readonly reason: string;
  constructor(what: string, reason: string) { super(`refused: ${what}: ${reason}`); this.name = "RefusedError"; this.reason = reason; }
}
/** 撤销、重做对调到一半有组件抛了（或者在自己的 swap 里叫了作废）：对调过的已经对调回去，游标没动。cause = 那个组件抛的。 */
export class FlipError extends Error {
  /** 这一次对调失败的同时，整条历史作废了。 */
  readonly voided: boolean;
  /** 作废时 onVoided 的人抛了的（没有 = 空）。 */
  readonly listenerErrors: readonly unknown[];
  constructor(dir: "undo" | "redo", who: string, cause: unknown, voided = false, listenerErrors: readonly unknown[] = []) {
    super(voided ? `${dir}: ${who} failed to swap; the others were swapped back and the whole history was voided` : `${dir}: ${who} failed to swap; nothing changed`, { cause });
    this.name = "FlipError"; this.voided = voided; this.listenerErrors = listenerErrors;
  }
}

/** 落定时有组件在 seal / bytes 里抛了：整步取消（封了的对调回去、没封的回到开头），历史不动。who = 那个组件，cause = 它抛的，changes = 取消时发布的那一份。 */
export class CommitError extends Error {
  readonly who: string;
  readonly changes: Changes;
  /** 取消那一份发布时订阅的人又抛了的（没有 = 空）。 */
  readonly listenerErrors: readonly unknown[];
  constructor(who: string, cause: unknown, changes: Changes, listenerErrors: readonly unknown[] = []) { super(`commit: ${who} failed; the step was cancelled, history unchanged`, { cause }); this.name = "CommitError"; this.who = who; this.changes = changes; this.listenerErrors = listenerErrors; }
}
/** 订阅的人抛了：那一下已经做完、不回头；别的订阅的人照样叫到了。changes = 那一份，errors = 各个订阅的人抛的。 */
export class ListenerError extends Error {
  readonly changes: Changes;
  readonly errors: readonly unknown[];
  constructor(changes: Changes, errors: readonly unknown[]) { super(`a listener threw (${errors.length}); the ${changes.why} itself is done`, { cause: errors[0] }); this.name = "ListenerError"; this.changes = changes; this.errors = errors; }
}

const PASS_KEY = Symbol("pass");
/** 一步的通行证。只有核心造得出来；只在它那一步开着时有用。 */
export class WritePass {
  /** @internal */
  constructor(key: symbol) { if (key !== PASS_KEY) throw new Error("WritePass: only a Step makes one"); }
}

export interface Entry { readonly id: number; readonly meta: unknown; readonly content: boolean }
export interface Changes {
  readonly why: "commit" | "cancel" | "undo" | "redo" | "frame" | "step";   // frame = flush；step = changed()
  /** 这一份里有没有内容变了。 */
  readonly content: boolean;
  /** 组件的名字 → 那个组件报的（没变的组件不在里面）。 */
  readonly reports: ReadonlyMap<string, { readonly content: boolean } & object>;
}

const DEFAULT_QUOTA = 128 * 1024 * 1024;

interface Rec { readonly c: WorkpieceComponent; rec: unknown; bytes: number }
interface Item { readonly pub: Entry; recs: Rec[]; bytes: number }

export class Workpiece {
  /** 装门的口（修改锁以后装在这里）。只问内容：内容的写、撤销重做一条动过内容的历史。返回原因 = 不让，抛 RefusedError，什么都没动。看法不问。 */
  gate: ((what: string) => string | null) | null = null;
  /** 落定之前的门（规矩以后装在这里；大刀第三刀第 1 节）。Step.commit 在封任何组件之前叫它，交「这一步开头到现在变了什么」。
   *  它抛 = 不让落定：这一步照旧开着，什么都没动（记号也在），它抛的原样抛出去。
   *  这一步什么都没变（清单是空的）= 不叫。没装（null）= 不问，也不为它算清单。取消、撤销、重做不问它。
   *  和 gate 是两道门：gate 在写的那一下问（只问内容），它在落定的那一下问（内容、看法都交给它，它自己看 changes.content）。 */
  commitGate: ((changes: Changes) => void) | null = null;
  /** 落定时补写的口（大刀第四刀第 3 节；三维的工件用它换戳）。Step.commit 在落定之前的门让了之后、封任何组件之前叫它，
   *  交这一步的通行证和「这一步开头到现在变了什么」（和交给门的是同一份）。它经通行证写的东西算这一步的。
   *  这一步什么都没变 = 不叫。没装 = 不叫。取消、撤销、重做不叫。
   *  它抛 = 原样抛出去，这一步照旧开着（它已经写了的留在这一步里，由调的人取消）。只写，不拦：拦是 commitGate 的事。 */
  beforeSeal: ((pass: WritePass, changes: Changes) => void) | null = null;
  readonly history: History;
  private readonly _attached: WorkpieceComponent[] = [];
  private readonly _byName = new Map<string, WorkpieceComponent>();
  private _open: Step | null = null;
  private readonly _listeners = new Set<(c: Changes) => void>();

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
  attached(name: string): WorkpieceComponent | undefined { return this._byName.get(name); }

  /** 组件叫：我在历史里的记录不能再用了（状态不可信）。整条历史作废。c 要挂在这份工件上，不然抛。
   *  什么时候叫都行：一步开着照旧开着（落定之后是历史里唯一的一条）；在撤销重做的 swap 里叫 = 这一次 swap 算失败（见 FlipError.voided）。
   *  作废不发布、门不问；onVoided 的人有抛的 = 别人照样叫到，最后抛 AggregateError。 */
  voidHistory(c: WorkpieceComponent, why: string): void {
    if (!c || this._byName.get(c.name) !== c) throw new Error(`voidHistory: ${c?.name} is not attached to this workpiece`);
    this.history._void(c.name, String(why));
  }

  /** 组件写之前叫：通行证对不对；content 的话问门。 */
  beforeWrite(c: WorkpieceComponent, pass: WritePass, content: boolean, what: string): void {
    if (this._byName.get(c.name) !== c) throw new Error(`${what}: ${c.name} is not attached to this workpiece`);
    if (!this._open || this._open.pass !== pass) throw new Error(`${what}: ${this._open ? "this pass is not the open step's" : "no step is open"}`);
    if (content && this.gate) { const why = this.gate(what); if (why !== null) throw new RefusedError(what, why); }
  }

  /** 开一步。已经有一步开着 = 抛。 */
  begin(): Step {
    if (this._open) throw new Error("begin: a step is already open");
    const s = new Step(this, STEP_KEY);
    this._open = s;
    return s;
  }
  get open(): Step | null { return this._open; }

  /** 订阅「变了什么」。交回退订的函数。空的清单不叫。 */
  onChanges(fn: (c: Changes) => void): () => void {
    this._listeners.add(fn);
    return () => { this._listeners.delete(fn); };
  }

  /** @internal */ _members(): readonly WorkpieceComponent[] { return this._attached; }
  /** @internal */ _close(s: Step): void { if (this._open === s) this._open = null; }
  /** @internal 发布：每个组件交「上一次发布到现在」，空的不叫订阅的。 */
  _publish(why: Changes["why"]): Changes {
    const c = this._collect(why, "publish");
    if (!c.reports.size) return c;
    const errors: unknown[] = [];
    for (const fn of [...this._listeners]) { try { fn(c); } catch (e) { errors.push(e); } }
    if (errors.length) throw new ListenerError(c, errors);
    return c;
  }
  /** @internal */
  _collect(why: Changes["why"], since: "step" | "publish"): Changes {
    const by = new Map<string, { readonly content: boolean } & object>();
    let content = false;
    for (const c of this._attached) {
      const x = c.changes(since);
      if (x) { by.set(c.name, x); if (x.content) content = true; }
    }
    return Object.freeze({ why, content, reports: by });
  }
}

const STEP_KEY = Symbol("step");

export class Step {
  readonly pass: WritePass = new WritePass(PASS_KEY);
  private readonly _wp: Workpiece;
  private _state: "open" | "closed" = "open";
  private _marks = 0;
  /** @internal */
  constructor(wp: Workpiece, key: symbol) { if (key !== STEP_KEY) throw new Error("Step: use Workpiece.begin()"); this._wp = wp; }
  get state(): "open" | "closed" { return this._state; }
  get marks(): number { return this._marks; }

  private _live(what: string): void { if (this._state !== "open") throw new Error(`${what}: the step is closed`); }

  /** 立一个记号，交回它是第几个。有组件说不能立 = 抛，什么都没动。 */
  mark(): number {
    this._live("mark");
    const cs = this._wp._members();
    for (const c of cs) { const why = c.markRefusal(); if (why !== null) throw new Error(`mark: ${c.name} refuses: ${why}`); }
    for (const c of cs) c.mark();
    return ++this._marks;
  }
  /** 回到第 k 个记号（0 = 开头）。k 不对 = 抛，什么都没动。不发布。 */
  rewindTo(k: number): void {
    this._live("rewindTo");
    if (!Number.isInteger(k) || k < 0 || k > this._marks) throw new Error(`rewindTo: there is no mark ${k} (marks: ${this._marks})`);
    for (const c of this._wp._members()) c.rewindTo(k);
    this._marks = k;
  }
  /** 这一步开头到现在变了什么。不发布、不清账。 */
  changed(): Changes { this._live("changed"); return this._wp._collect("step", "step"); }
  /** 发布一份「上一次发布到现在」（预演的一帧做完时叫）。 */
  flush(): Changes { this._live("flush"); return this._wp._publish("frame"); }
  /** 落定：封成一条历史、发布、关掉。没有组件真变了 = 不进历史。meta 原样记在那一条上。 */
  commit(meta?: unknown): Changes {
    this._live("commit");
    // 落定之前的门：它抛 = 这一步照旧开着、什么都没动；然后落定时补写的口（门和口装了任何一个，清单只算一次）
    const cg = this._wp.commitGate, bs = this._wp.beforeSeal;
    if (cg || bs) {
      const ch = this._wp._collect("step", "step");
      if (ch.reports.size) { if (cg) cg(ch); if (bs) bs(this.pass, ch); }
    }
    const cs = this._wp._members();
    const recs: Rec[] = [];
    let content = false, bytes = 0, sealed = 0;
    let fail: { who: string; cause: unknown } | null = null;
    // 要么全做完，要么整步取消：先把每个组件封好、量好，都成了才进历史
    for (; sealed < cs.length; sealed++) {
      const c = cs[sealed];
      let s: ReturnType<WorkpieceComponent["seal"]>;
      try { s = c.seal(); } catch (e) { fail = { who: c.name, cause: e }; break; }
      if (s) { recs.push({ c, rec: s.rec, bytes: 0 }); if (s.content) content = true; }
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
    if (fail) {
      // 封了的对调回去（交回的那一条 dispose 掉）；没封的（连抛的那个）回到开头
      for (let i = recs.length - 1; i >= 0; i--) { const r = recs[i]; r.c.dispose(r.c.swap(r.rec)); }
      for (let i = sealed; i < cs.length; i++) { const c = cs[i]; c.rewindTo(0); const s = c.seal(); if (s) c.dispose(s.rec); }
      let ch: Changes, le: readonly unknown[] = [];
      try { ch = this._wp._publish("cancel"); } catch (e) { if (!(e instanceof ListenerError)) throw e; ch = e.changes; le = e.errors; }
      throw new CommitError(fail.who, fail.cause, ch, le);
    }
    if (recs.length) this._wp.history._push(meta, content, recs, bytes);
    return this._wp._publish("commit");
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
    const out = this._wp._publish("cancel");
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

  /** @internal 新的一条落定：游标上面等着重做的丢掉，再按额度挤。 */
  _push(meta: unknown, content: boolean, recs: Rec[], bytes: number): void {
    this._entries = null;
    for (const it of this._items.splice(this._cursor)) this._drop(it);
    const pub: Entry = Object.freeze({ id: this._nextId++, meta, content });
    this._items.push({ pub, recs, bytes });
    this._usage += bytes;
    this._cursor = this._items.length;
    this._evict();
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
    try {
      for (const i of order) {
        const r = it.recs[i];
        let back: unknown = undefined, threw = false, cause: unknown = undefined;
        try { back = r.c.swap(r.rec); } catch (e) { threw = true; cause = e; }
        // 在 swap 里叫了作废 = 这一次 swap 算失败，不管它后面抛没抛
        if (threw || this._voidAsk) {
          for (const j of done.reverse()) { const q = it.recs[j]; q.rec = q.c.swap(q.rec); }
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
            for (const j of done.slice().reverse()) { const q = it.recs[j]; q.rec = q.c.swap(q.rec); }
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
    if (!ask) throw new FlipError(dir, fail.r.c.name, fail.cause);
    // 它对调完了才叫作废：手上那份记录已经换成它交回的那一份，作废时还的是交回的那一份
    if (!fail.threw) fail.r.rec = fail.back;
    const errors = this._clearAll(ask.who, ask.why);
    throw new FlipError(dir, fail.r.c.name, fail.threw ? fail.cause : new Error(`${ask.who} voided the history during its swap: ${ask.why}`), true, errors);
  }
  private _turn(dir: "undo" | "redo"): { readonly entry: Entry; readonly changes: Changes } | null {
    if (this._wp.open) throw new Error(`${dir}: a step is open`);
    const it = dir === "undo" ? this._items[this._cursor - 1] : this._items[this._cursor];
    if (!it) return null;
    if (it.pub.content && this._wp.gate) { const why = this._wp.gate(dir); if (why !== null) throw new RefusedError(dir, why); }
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
