// src/document-model/undo/blobs.ts —— 装 blob 的组件：按名字放很多个不知道里面是什么的东西（大刀第二刀第 2、3 节）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第二刀）。本文件只 import core.ts、show.ts。
// 名字的账照 JSON 那一份记：两个记号之间每个名字第一次被写时记一行「写之前是谁」；回到记号 = 倒着放回去。
// 里面能改的 blob（inside 不是 null）：这一步里被写过的才叫它的 markRefusal / mark / rewindTo / seal（「碰过的」）；
//   第一次被写之前已经立过的记号，先替它补立（那几个都等于它这一步开头的样子）。
// 谁拿着它：在 Blobs 里的名字、这一步的账里的旧值、历史里的记录（记录里的旧值、它里面的记录），一处算一份；
//   数到 0 = 叫它的 release()，只叫一次。账只随这一步碰过的名字和碰过的 blob 涨，不随一共放了多少涨。
// 格式名（大刀第五刀第 1 节）：每个 blob 说自己是什么格式；load / set 进门查它是非空、不含 "/" 的字符串，Blobs 不解释它。
// 不许漏报，可以多报（大刀第四刀第 2 节）：一步开着时，这一步里里面被写过的 blob 每一次被问「上一次发布到现在」都问到它
//   （画在笔没抬时只在 begin 那一下登记，之后直接写内核）；落定时这一步碰过的也交给落定那一次发布去问。
// 写之前交给核心的 where（第八刀第 2 节）= BlobsWriteSite：哪一个、它里面的哪一块；整个换 = area 是 null，
//   里面的写 = 那个 blob 自己说的一块（字符串）。里面变了的报哪几块（areas）：不许空，可以多报，不许漏。edited 2026-11-23 by Claude Opus 5.5（大刀第八刀）
// 账（openCursor，大刀第二十三刀第 1 节）：每本开着的账记「上一次 take 到现在哪几个名字写过」——名字下放、换、拿掉（含打开文件放进来、回到记号、对调），
//   里面被写（beforeWrite）、对调了里面。不按块记。里面能改的：一步开着时，这一步里里面被写过的每一次 take 都报（同上面「不许漏报」那一句）；
//   落定、回到记号时再记一次。没有账开着 = 一点不多花。edited 2026-11-25 by Claude Opus 5.5（大刀第二十三刀）
import type { Workpiece, WorkpieceComponent, WritePass } from "./core.ts";
import type { Numbers } from "./json.ts";
import { show } from "./show.ts";

/** blob：不知道里面是什么的一样东西。它自己没有「整块写」的口。 */
export interface WorkpieceBlob {
  /** 格式名：这个 blob 里面是什么（"png"、"ora"）。一辈子不变。非空，不含 "/"。Blobs 不解释它（大刀第五刀第 1 节）。 */
  readonly format: string;
  /** 交出字节。调的那一下把样子定下来（之后再改不影响这一份）；等的只是编。 */
  toBytes(): Promise<Uint8Array>;
  /** 估它在内存里占多少字节（历史里的记录拿着它时算额度）。 */
  memoryBytes(): number;
  /** 再也没有人拿着它了。Blobs 叫，一个 blob 只叫一次。 */
  release(): void;
  /** 抄一份：交回一个新的、还没放进任何 Blobs 的 blob。它的样子 = 调的那一下的样子（一步开着时含这一步写的），格式名一样；
   *  之后两边各改各的，互不影响。当场交回，不等。新的那一份没有历史。不会抄 = 抛（大刀第二十三刀第 4 节）。 */
  clone(): WorkpieceBlob;
  /** 里面能改的 blob 才有。null = 里面永远不变。 */
  readonly inside: BlobInside | null;
}

/** 里面能改的 blob 守的那一份。每个口的意思和 WorkpieceComponent 的同名口一样；changes 多一条：报变了的是哪几块。 */
export interface BlobInside<R = unknown> extends Omit<WorkpieceComponent<R>, "name" | "changes"> {
  /** 第一次放进 Blobs 时叫一次。host 跟着这个 blob 走。 */
  bind(host: BlobHost): void;
  /** 同 WorkpieceComponent.changes；areas = 变了的是哪几块（这个 blob 自己的词）：不许空，可以多报，不许漏。 */
  changes(since: "step" | "publish" | "mark"): ({ readonly areas: readonly string[] } & object) | null;
  /** 改里面（绘制工单第 11 刀，2026-12-10；user 12-09 批）：上面的「改里面」那条命令把参数里的 edit 原样交进来。edit 是什么意思归这种 blob 自己（它自己查、自己拒）；
   *  元婴不看。写之前照旧经 host.beforeWrite(pass, …)。交回的东西 = 那条命令交回的。没有这个口的 blob = 那条命令拒。
   *  read（绘制工单第 28 刀，2026-12-13；user 批）= 那条命令的 read 点名的另外几样东西的内容，照点名的先后，没点名 = 空的。只许读、只在这一次调用里用：
   *  不许写它们、不许留着它们或者它们里面的任何引用（读走的是值）。它们是不是自己读得懂的那一种由这种 blob 自己认、自己拒；元婴不看。
   *  buffers（绘制工单第 82 刀，2026-12-15；user 批）= 那条命令的 buffers：名字 → 数的数组（NUMBERS_KINDS 里的一种类型化数组），大块的数走这里，edit 照名字用它；没给 = 空的字典。
   *  和 read 同一条规矩：只许读、只在这一次调用里用，不许写、不许留着引用（这几个数组归记参数的手势）。哪些名字、各是哪一种、多长、里面的数对不对由这种 blob 自己认、自己拒；元婴不看。 */
  edit?(pass: WritePass, edit: unknown, read: readonly WorkpieceBlob[], buffers: { readonly [name: string]: Numbers }): unknown;
}
/** 一种 blob 怎么新建（绘制工单第 11 刀，2026-12-10；user 12-09 批）：上面的「新建内容」那条命令照格式名找到它、把参数里的 spec 原样交进来。
 *  spec 是什么意思归这种 blob 自己（它自己查、自己拒）；元婴只存「格式名 → 这一样」的表，不看里面。交回的 blob 的 format 要等于那个格式名。 */
export interface BlobKind { create(spec: unknown): WorkpieceBlob }
/** 写之前交给核心的 where：哪一个（key）、它里面的哪一块（area；整个换 = null）。 */
export interface BlobsWriteSite { readonly key: string; readonly area: string | null }

export interface BlobHost {
  /** blob 里面要写之前叫：通行证对不对、写在它里面的哪一块（area，它自己的词）；记成这一步碰过的。blob 现在不在 Blobs 里 = 抛。 */
  beforeWrite(pass: WritePass, area: string, what: string): void;
  /** 我的记录不能再用了：整条历史作废。 */
  voidHistory(why: string): void;
}

export interface BlobChange {
  readonly key: string;
  readonly before: WorkpieceBlob | undefined;
  readonly after: WorkpieceBlob | undefined;
  /** before === after 时：这个 blob 自己的 changes() 报的那一份。别的时候 null。 */
  readonly inside: ({ readonly areas: readonly string[] } & object) | null;
}
export interface BlobsChanges { readonly changed: readonly BlobChange[] }
/** 一本账：take 交「上一次 take 到现在」写过的名字（没有 = null），交完清掉；close 之后不再记。 */
export interface BlobsCursor { take(): ReadonlySet<string> | null; close(): void }

type B = WorkpieceBlob;
type Val = B | undefined;
/** 一份记录：对调时这些名字放回这些 blob；这些 blob 里面各自对调这一份。 */
interface Rec { readonly names: Map<string, Val>; readonly inner: Map<B, unknown> }

/** 每个 blob 跟着哪一个 Blobs（第一次放进去时定）。 */
const OWNER = new WeakMap<B, Blobs>();
const RELEASED = new WeakSet<B>();

export class Blobs implements WorkpieceComponent<Rec> {
  readonly name: string;
  private readonly _wp: Workpiece;
  private readonly _cur = new Map<string, B>();
  /** 在 Blobs 里的 blob → 它的名字。 */
  private readonly _keyOf = new Map<B, string>();
  /** 有人拿着的 blob → 几份。 */
  private readonly _refs = new Map<B, number>();
  /** 这一步的写的日志：每个名字每一段第一次写之前是谁。 */
  private _log: { key: string; prev: Val }[] = [];
  private _marks: number[] = [];
  private _seg = new Set<string>();
  /** 这一步里里面被写过的 blob。 */
  private readonly _touched = new Set<B>();
  /** 上一次发布到现在：每个名字第一次被动之前是谁。 */
  private _pub = new Map<string, Val>();
  /** 上一次发布到现在里面可能变了的 blob（被写过、回到记号、对调过）。 */
  private _pubTouched = new Set<B>();
  /** 开着的账（第二十三刀第 1 节）。 */
  private readonly _cursors = new Set<{ acc: Set<string> }>();

  constructor(wp: Workpiece, name: string) {
    this.name = name; this._wp = wp;
    wp.attach(this);
  }

  /** 第二十三刀第 1 节：开一本「哪几个名字写过」的账。没有账开着 = 一点不多花。 */
  openCursor(): BlobsCursor {
    const me = { acc: new Set<string>() }, all = this._cursors, touched = this._touched, keyOf = this._keyOf;
    let closed = false;
    all.add(me);
    return Object.freeze({
      take(): ReadonlySet<string> | null {
        if (closed) return null;
        const acc = me.acc;
        me.acc = new Set();
        // 一步开着时：这一步里里面被写过的，每一次 take 都报（画在笔没抬时只在 begin 那一下登记）
        for (const b of touched) { const k = keyOf.get(b); if (k !== undefined) acc.add(k); }
        if (!acc.size) return null;
        return Object.freeze(new Set([...acc].sort((x, y) => (x < y ? -1 : x > y ? 1 : 0))));
      },
      close(): void { closed = true; all.delete(me); },
    });
  }
  private _noteCur(key: string | undefined): void {
    if (key === undefined || !this._cursors.size) return;
    for (const c of this._cursors) c.acc.add(key);
  }

  get(key: string): B | undefined { return this._cur.get(key); }
  has(key: string): boolean { return this._cur.has(key); }
  keys(): IterableIterator<string> { return this._cur.keys(); }

  /** 打开文件时放进去：不是一步，不进历史。有一步开着、名字已经有了、这个 blob 已经在别的名字下 = 抛。 */
  load(key: string, blob: B): void {
    if (this._wp.open) throw new Error(`blobs ${this.name}: load ${key} while a step is open`);
    if (this._cur.has(key)) throw new Error(`blobs ${this.name}: load ${key}: already there`);
    this._checkPlace(key, blob, "load");
    this._put(key, blob, false);
  }

  /** 这个名字下放一个、换一个、拿掉（undefined）。同一个 blob 已经在别的名字下 = 抛，什么都没动。 */
  set(pass: WritePass, key: string, blob: B | undefined): void {
    const what = `blobs ${this.name} set ${key}`;
    if (blob !== undefined) this._checkPlace(key, blob, "set");
    this._wp.beforeWrite(this, pass, Object.freeze({ key, area: null }), what);
    if (!this._seg.has(key)) {
      this._seg.add(key);
      const prev = this._cur.get(key);
      this._log.push({ key, prev });
      this._inc(prev);
    }
    this._put(key, blob);
  }

  private _checkPlace(key: string, blob: B, verb: string): void {
    const f = (blob as { format?: unknown }).format;
    if (typeof f !== "string" || f === "" || f.includes("/")) throw new Error(`blobs ${this.name}: ${verb} ${key}: format must be a non-empty string without "/" (got ${show(f)})`);
    if (RELEASED.has(blob)) throw new Error(`blobs ${this.name}: ${verb} ${key}: that blob was released`);
    const owner = OWNER.get(blob);
    if (owner && owner !== this) throw new Error(`blobs ${this.name}: ${verb} ${key}: that blob belongs to blobs ${owner.name}`);
    const at = this._keyOf.get(blob);
    if (at !== undefined && at !== key) throw new Error(`blobs ${this.name}: ${verb} ${key}: that blob is already under ${at}`);
  }
  /** 第一次放进来：认它、给它 host。 */
  private _bind(b: B): void {
    if (OWNER.has(b)) return;
    OWNER.set(b, this);
    b.inside?.bind({
      beforeWrite: (pass, area, what) => this._beforeInner(b, pass, area, what),
      voidHistory: (why) => this._wp.voidHistory(this, why),
    });
  }
  private _beforeInner(b: B, pass: WritePass, area: string, what: string): void {
    const key = this._keyOf.get(b);
    if (key === undefined) throw new Error(`${what}: that blob is not in blobs ${this.name}`);
    if (typeof area !== "string") throw new Error(`${what}: area is a string, got ${show(area)}`);
    this._wp.beforeWrite(this, pass, Object.freeze({ key, area }), what);
    if (!this._touched.has(b)) {
      this._touched.add(b);
      for (let i = 0; i < this._marks.length; i++) b.inside!.mark();   // 补立：它第一次被写之前立过的记号
    }
    this._pubTouched.add(b);
    this._noteCur(key);
  }

  /** 名字下换人（记发布的账、数谁拿着）。先加后减，减到 0 = release。pub = false：打开文件时放进去，不进发布的账。 */
  private _put(key: string, v: Val, pub = true): void {
    const old = this._cur.get(key);
    this._noteCur(key);
    if (pub && !this._pub.has(key)) this._pub.set(key, old);
    if (old === v) return;
    if (v !== undefined) { this._bind(v); this._inc(v); this._keyOf.set(v, key); this._cur.set(key, v); }
    else this._cur.delete(key);
    if (old !== undefined) { if (this._keyOf.get(old) === key) this._keyOf.delete(old); this._dec(old); }
  }
  private _inc(b: Val): void { if (b !== undefined) this._refs.set(b, (this._refs.get(b) ?? 0) + 1); }
  private _dec(b: Val): void {
    if (b === undefined) return;
    const n = (this._refs.get(b) ?? 0) - 1;
    if (n > 0) { this._refs.set(b, n); return; }
    this._refs.delete(b); this._touched.delete(b); this._pubTouched.delete(b);
    RELEASED.add(b);
    b.release();
  }
  private _recRefs(rec: Rec, d: 1 | -1): void {
    const f = d > 0 ? (b: Val) => this._inc(b) : (b: Val) => this._dec(b);
    for (const v of rec.names.values()) f(v);
    for (const b of rec.inner.keys()) f(b);
  }
  /** 这一步里每个名字开头是谁。 */
  private _stepBase(): Map<string, Val> {
    const m = new Map<string, Val>();
    for (const { key, prev } of this._log) if (!m.has(key)) m.set(key, prev);
    return m;
  }
  /** 最近一个记号那一刻每个名字下是谁（只列那之后换过人的；上岸表第 112 件）。 */
  private _markBase(): Map<string, Val> {
    const m = new Map<string, Val>(), log = this._log;
    for (let i = this._marks.length ? this._marks[this._marks.length - 1] : 0; i < log.length; i++) if (!m.has(log[i].key)) m.set(log[i].key, log[i].prev);
    return m;
  }

  markRefusal(): string | null {
    for (const b of this._touched) { const why = b.inside!.markRefusal(); if (why !== null) return `${this._keyOf.get(b) ?? "(taken out)"}: ${why}`; }
    return null;
  }
  mark(): void {
    for (const b of this._touched) b.inside!.mark();
    this._marks.push(this._log.length); this._seg = new Set();
  }
  rewindTo(k: number): void {
    const to = k === 0 ? 0 : this._marks[k - 1];
    if (to === undefined) throw new Error(`blobs ${this.name}: no mark ${k}`);
    for (const b of [...this._touched]) { b.inside!.rewindTo(k); this._pubTouched.add(b); this._noteCur(this._keyOf.get(b)); }
    while (this._log.length > to) { const { key, prev } = this._log.pop()!; this._put(key, prev); this._dec(prev); }
    this._marks.length = k;
    this._seg = new Set();
  }
  seal(): { readonly rec: Rec } | null {
    const inner = new Map<B, unknown>();
    const sealed: B[] = [];
    for (const b of this._touched) {
      let s: ReturnType<BlobInside["seal"]>;
      try { s = b.inside!.seal(); } catch (e) {
        // 要么全封，要么没封：已经封了的对调回去（交回的那一份还掉），它们这一步就算没碰过
        for (const [sb, r] of inner) sb.inside!.dispose(sb.inside!.swap(r));
        for (const sb of sealed) this._touched.delete(sb);
        throw e;
      }
      sealed.push(b);
      if (s) inner.set(b, s.rec);
    }
    const names = new Map<string, Val>();
    for (const [key, prev] of this._stepBase()) if (prev !== this._cur.get(key)) names.set(key, prev);
    const rec: Rec = { names, inner };
    this._recRefs(rec, 1);
    const log = this._log;
    // 落定那一次发布要问到这一步碰过的（上一次发布之后它们可能没再登记）
    for (const b of this._touched) { this._pubTouched.add(b); this._noteCur(this._keyOf.get(b)); }
    this._log = []; this._marks = []; this._seg = new Set(); this._touched.clear();
    for (const e of log) this._dec(e.prev);
    if (!names.size && !inner.size) return null;
    return { rec };
  }
  swap(rec: Rec): Rec {
    // 先对调里面（会抛）；有一个抛了 = 对调过的对调回去再抛
    const back: Rec = { names: new Map(), inner: new Map() };
    const done: B[] = [];
    for (const [b, r] of rec.inner) {
      let br: unknown;
      try { br = b.inside!.swap(r); } catch (e) {
        for (let i = done.length - 1; i >= 0; i--) { const db = done[i]; rec.inner.set(db, db.inside!.swap(back.inner.get(db))); }
        throw e;
      }
      back.inner.set(b, br);
      done.push(b);
    }
    for (const key of rec.names.keys()) back.names.set(key, this._cur.get(key));
    this._recRefs(back, 1);
    for (const [key, v] of rec.names) this._put(key, v);
    for (const b of rec.inner.keys()) { this._pubTouched.add(b); this._noteCur(this._keyOf.get(b)); }
    this._recRefs(rec, -1);
    return back;
  }
  bytes(rec: Rec): number {
    let n = 64;
    for (const [key, v] of rec.names) n += key.length * 2 + 32 + (v ? v.memoryBytes() : 0);
    for (const [b, r] of rec.inner) n += 16 + b.inside!.bytes(r);
    return n;
  }
  dispose(rec: Rec): void {
    for (const [b, r] of rec.inner) b.inside!.dispose(r);
    this._recRefs(rec, -1);
  }
  changes(since: "step" | "publish" | "mark"): BlobsChanges | null {
    const base = since === "step" ? this._stepBase() : since === "mark" ? this._markBase() : this._pub;
    // 发布：上一次发布以来登记过的 + 这一步里碰过的（一步开着时每一次都问到）
    const inners = since !== "publish" ? this._touched : new Set<B>([...this._pubTouched, ...this._touched]);
    const changed: BlobChange[] = [];
    const swapped = new Set<string>();
    for (const [key, before] of base) {
      const after = this._cur.get(key);
      if (before !== after) { changed.push(Object.freeze({ key, before, after, inside: null })); swapped.add(key); }
    }
    // 里面变了的：每个都问（发布的那一份问完它自己清账）；不在 Blobs 里的、名字换了人的不单报
    for (const b of [...inners]) {
      const r = b.inside!.changes(since);
      if (!r) continue;
      const key = this._keyOf.get(b);
      if (key === undefined || swapped.has(key)) continue;
      changed.push(Object.freeze({ key, before: b, after: b, inside: r }));
    }
    if (since === "publish") { this._pub = new Map(); this._pubTouched = new Set(); }
    if (!changed.length) return null;
    changed.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    return Object.freeze({ changed: Object.freeze(changed) });
  }
}

/** 原样字节：里面永远不变。 */
export class RawBytes implements WorkpieceBlob {
  readonly bytes: Uint8Array;
  readonly format: string;
  readonly inside = null;
  /** 不抄。交进来之后不许再改这一份字节。format 不查（放进 Blobs 时查）。 */
  constructor(bytes: Uint8Array, format: string) { this.bytes = bytes; this.format = format; }
  /** 就是那一份。 */
  toBytes(): Promise<Uint8Array> { return Promise.resolve(this.bytes); }
  memoryBytes(): number { return this.bytes.byteLength; }
  /** 没有要还的。 */
  release(): void { /* 字节由垃圾回收收 */ }
  /** 同一份字节（它永远不变，两边共用也互不影响）。 */
  clone(): RawBytes { return new RawBytes(this.bytes, this.format); }
}
