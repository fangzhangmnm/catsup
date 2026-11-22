// lib/workpiece/embedded.ts —— embedded workpieces（定义第五稿第三节第 18 条）：每一行至多一份嵌着的工件（.ora 的画）。created 2026-11-20 by Claude Opus 5.5（Catsup小弟，刀一之二）
// 折着的时候只是一段字节；要用时摊开成一份内核的工件（画画内核的 PaintingWorkpiece），它的每一步不进自己的栈，交给外层（内核现成的 HostedSteps）：
//   外层一步里改了里面 = 外层落定时把里面那一步封好，记成外层这一步的一部分（哪一个、哪一步）；外层撤销 / 重做 = 叫 HostedSteps 把那一步翻过去。
//   外层取消、退回 = 里面的令牌取消。摊开、折回不是改动：不开步、不进撤销。
// 这里只管自己的数据：什么时候摊开、折回、编不编，归工件那一层（要看戳）。不知道戳，不认识别的容器。
import type { Doc, Step as DocStep, WorkpieceComponent } from "../undo-tables/index.ts";
import type { ReportSink } from "./types.ts";
import type { AssetData } from "./keyed.ts";
import { HostedSteps, type StepHost } from "../../src/paint/kernel/src/backend/workpiece/hosted-steps.ts";
import type { Workpiece as KernelWorkpiece, WriteToken } from "../../src/paint/kernel/src/backend/workpiece/workpiece.ts";
import type { StepSink, UndoStep } from "../../src/paint/kernel/src/backend/workpiece/undo-stack.ts";

/** 一种嵌着的工件怎么摊开、折回、放掉。构造工件时交进来。 */
export interface EmbeddedKind {
  readonly format: string;
  /** 摊开：undo = 这份内核工件要用的步的去处（交给它的构造）。 */
  unfold(bytes: Uint8Array, undo: StepSink): Promise<KernelWorkpiece>;
  /** 折回 = 编成字节。调的那一下就把当时的样子定下来（之后再改不影响这一份）；等的只是编。 */
  fold(inner: KernelWorkpiece): Promise<Uint8Array>;
  close(inner: KernelWorkpiece): void;
  /** 这一步只改了看法（选区之类）、没改内容。不给 = 每一步都算内容。 */
  viewOnly?(inner: KernelWorkpiece, step: UndoStep): boolean;
}

export class Slot {
  readonly guid: string;
  readonly format: string;
  bytes: Uint8Array | Promise<Uint8Array>;
  state: "folded" | "unfolding" | "unfolded" = "folded";
  inner: KernelWorkpiece | null = null;
  hosted: HostedSteps | null = null;
  token: WriteToken | null = null;
  /** undo history 里还有几份记录带着这里面的步。 */
  refs = 0;
  /** 最近一次被用到（越大越近）。 */
  used = 0;
  constructor(guid: string, format: string, bytes: Uint8Array) { this.guid = guid; this.format = format; this.bytes = bytes; }
}

interface InnerEntry { readonly slot: Slot; readonly step: UndoStep; readonly content: boolean }
interface Rec { readonly slots: Map<string, Slot | undefined> | null; readonly inner: readonly InnerEntry[] }

export class Embedded implements WorkpieceComponent, AssetData {
  readonly kind = "embedded";
  readonly workpiece = true;
  private readonly _doc: Doc;
  private readonly _kinds: ReadonlyMap<string, EmbeddedKind>;
  private _m = new Map<string, Slot>();
  private _old = new Map<string, Slot | undefined>();
  private _inner: InnerEntry[] = [];
  /** 第五刀第二段：里面封好一步就叫一下（外层拿它给 openSeq 加一）。 */
  onInnerStep: (() => void) | null = null;
  private _open = new Set<Slot>();
  lastFlip: string[] = [];
  /** 保存点（第六刀之三，edited 2026-11-21 by Claude Opus 5.5）：每段记这一段第一次动每一格之前的那一格、这一段才进 _old 的、立的时候里面封好了几步。 */
  private _sp: { first: Map<string, Slot | undefined>; fresh: string[]; inner: number }[] = [];
  /** 退到保存点那一下的上报只看翻过的。 */
  flipsOnly = false;
  /** 有记录离开了 history（配额挤掉、截掉重做段）：工件那一层借这一下看看谁可以折回了。 */
  onRefsDropped: (() => void) | null = null;

  constructor(doc: Doc, kinds: readonly EmbeddedKind[]) {
    this._doc = doc;
    this._kinds = new Map(kinds.map((k) => [k.format, k]));
    doc.attach(this);
  }

  handles(format: string): boolean { return this._kinds.has(format); }
  /** 第七刀 2.4（edited 2026-11-21 by Claude Opus 5.5）。 */
  clearFlips(): void { this.lastFlip = []; }
  beforeRewind(_k: number): void { /* 没有要准备的 */ }
  get(guid: string): Slot | undefined { return this._m.get(guid); }
  has(guid: string): boolean { return this._m.has(guid); }
  slots(): IterableIterator<Slot> { return this._m.values(); }

  load(guid: string, format: string, bytes: Uint8Array): void {
    if (!this._kinds.has(format)) throw new Error(`no embedded kind for ${format}`);
    this._m.set(guid, new Slot(guid, format, bytes));
  }
  /** 加删 asset 时工件叫的：把这一行交出来。 */
  remove(step: DocStep, guid: string): void {
    const s = this._m.get(guid);
    if (!s) return;
    if (s.token) throw new Error(`embedded ${guid} is being changed in this step; remove it in another step`);
    this._doc.containerWrite(step, this, `embedded ${guid}`);
    this._note(guid);
    this._m.delete(guid);
  }

  /** 第三刀第四节：setBlob 放进来一份登记了内核的格式 = 收着的一格（换掉原来的）。 */
  put(step: DocStep, guid: string, format: string, bytes: Uint8Array): void {
    const s = this._m.get(guid);
    if (s?.token) throw new Error(`embedded ${guid} is being changed in this step; replace it in another step`);
    this._doc.containerWrite(step, this, `embedded ${guid}`);
    this._note(guid);
    const n = new Slot(guid, format, new Uint8Array(0));
    n.bytes = bytes;
    this._m.set(guid, n);
  }
  /** 抄一份（第二刀 4.2）：新的一格拿着同一份字节（收着的状态）。调的人先查过「手上的字节不旧」。 */
  /** 收着的画里没有工件这一层的引用（第三刀之二第四节：没有的答空）。 */
  refs(_guid: string, _out: (to: string, kind: string) => void): void { /* 没有引用 */ }
  repoint(_step: DocStep, _guid: string, _map: ReadonlyMap<string, string>): void { /* 没有引用 */ }
  copy(step: DocStep, from: string, to: string): void {
    const s = this._m.get(from);
    if (!s) return;
    this._doc.containerWrite(step, this, `embedded ${to}`);
    this._note(to);
    const n = new Slot(to, s.format, new Uint8Array(0));
    n.bytes = s.bytes;
    this._m.set(to, n);
  }
  /** 外层一步里要改里面：开里面的令牌（一步里同一份只开一次）。 */
  innerFor(step: DocStep, guid: string, label: string): KernelWorkpiece {
    const s = this._m.get(guid);
    if (!s) throw new Error(`asset ${guid} has no embedded workpiece`);
    if (s.state !== "unfolded" || !s.inner) throw new Error(`embedded ${guid} is ${s.state}; unfold it first (need it), outside a step`);
    this._doc.containerWrite(step, this, `embedded ${guid}`);
    if (!s.token) { s.token = s.inner.begin(label); this._open.add(s); }
    return s.inner;
  }
  isOpen(s: Slot): boolean { return !!s.token; }
  /** 外层落定之前：里面的令牌一个个落定（封好的步经 HostedSteps 交到这里）。 */
  commitInner(): void { for (const s of this._open) { const t = s.token!; s.token = null; t.commit(); } this._open.clear(); }
  cancelInner(): void { for (const s of this._open) { const t = s.token!; s.token = null; t.cancel(); } this._open.clear(); }
  /** 第二刀 2.1：哪个 asset 里面的画变了（这一段落定了的里面的步，或者刚翻过的）；只动了看法的不算。 */
  report(out: ReportSink, _tables: unknown = null): void {
    const gs = new Set<string>(this.lastFlip);
    if (!this.flipsOnly) for (const e of this._inner) if (e.content) gs.add(e.slot.guid);
    for (const g of gs) out.embedded(g);
  }
  innerTouched(): string[] { return [...new Set(this._inner.map((e) => e.slot.guid))]; }

  // —— 摊开、折回（不是改动：不开步、不进撤销）——
  async unfold(s: Slot): Promise<void> {
    if (s.state !== "folded") return;
    s.state = "unfolding";
    const kind = this._kinds.get(s.format)!;
    const bytes = await s.bytes;
    // 摊开时内核的 load 也是一步：这一步不是改动，扔掉（等于内核自己装载完清栈）。
    let hosted: HostedSteps | null = null;
    hosted = new HostedSteps(this._host(s, () => hosted!));
    const inner = await kind.unfold(bytes, hosted);
    s.hosted = hosted; s.inner = inner; s.state = "unfolded";
  }
  /** 现在的样子编一份（摊开着的照样摊开着）。调的那一下定样子。 */
  encodeNow(s: Slot): Promise<Uint8Array> { return this._kinds.get(s.format)!.fold(s.inner!); }
  /** 折回：changed = 要重编；否则用手上那份字节。 */
  release(s: Slot, changed: boolean): void {
    const kind = this._kinds.get(s.format)!, inner = s.inner!;
    if (changed) s.bytes = kind.fold(inner);
    s.inner = null; s.hosted = null; s.state = "folded";
    void Promise.resolve(s.bytes).then(() => kind.close(inner));
  }

  // —— WorkpieceComponent ——
  sealRecord(): unknown | null {
    const slots = new Map<string, Slot | undefined>();
    for (const [k, o] of this._old) if (o !== this._m.get(k)) slots.set(k, o);
    const rec: Rec = { slots: slots.size ? slots : null, inner: this._inner };
    this._old = new Map(); this._inner = [];
    if (!rec.slots && !rec.inner.length) return null;
    for (const e of rec.inner) e.slot.refs++;
    return rec;
  }
  rollback(): void {
    for (const [k, o] of this._old) { if (o) this._m.set(k, o); else this._m.delete(k); }
    this._old = new Map(); this._inner = [];
  }
  swapRecord(rec: unknown): unknown {
    const r = rec as Rec;
    let slots: Map<string, Slot | undefined> | null = null;
    if (r.slots) {
      slots = new Map();
      for (const [k, v] of r.slots) { slots.set(k, this._m.get(k)); if (v) this._m.set(k, v); else this._m.delete(k); }
    }
    for (const e of r.inner) { e.slot.hosted!.flip(e.step); if (e.content) this.lastFlip.push(e.slot.guid); }
    return { slots, inner: r.inner } satisfies Rec;
  }
  recordBytes(rec: unknown): number {
    let n = 64;
    for (const e of (rec as Rec).inner) n += 64 + (e.slot.hosted?.bytes(e.step) ?? 0);
    return n;
  }
  disposeRecord(rec: unknown): void {
    const r = rec as Rec;
    for (const e of r.inner) { e.slot.hosted?.drop(e.step); e.slot.refs--; }
    if (r.inner.length) this.onRefsDropped?.();
  }

  /** 这一格要换之前：步一级第一次动它记进 _old；有保存点时这一段第一次动它记进段里。 */
  private _note(guid: string): void {
    const seg = this._sp.length ? this._sp[this._sp.length - 1] : null;
    if (seg && !seg.first.has(guid)) seg.first.set(guid, this._m.get(guid));
    if (!this._old.has(guid)) { this._old.set(guid, this._m.get(guid)); seg?.fresh.push(guid); }
  }

  // —— 保存点的四个口 ——
  savepointRefusal(): string | null {
    for (const s of this._open) return `the embedded workpiece ${s.guid} has an inner step open; commit or cancel the step first (a savepoint inside an inner paint step is not supported)`;
    return null;
  }
  savepoint(): void { this._sp.push({ first: new Map(), fresh: [], inner: this._inner.length }); }
  /** 立了之后开的里面的令牌一律取消（立的时候一个都没开着）；立了之后里面封好的步倒着翻回去扔掉；格子取最早那一段记下的。 */
  rewindToSavepoint(k: number): void {
    this.cancelInner();
    const mark = this._sp[k - 1].inner;
    for (let i = this._inner.length - 1; i >= mark; i--) { const e = this._inner[i]; e.slot.hosted!.flip(e.step); e.slot.hosted!.drop(e.step); if (e.content) this.lastFlip.push(e.slot.guid); }
    this._inner.length = mark;
    const back = new Map<string, Slot | undefined>();
    for (let j = k - 1; j < this._sp.length; j++) {
      const s = this._sp[j];
      for (const [g, v] of s.first) if (!back.has(g)) back.set(g, v);
      for (const g of s.fresh) this._old.delete(g);
    }
    for (const [g, v] of back) { if (this._m.get(g) !== v) this.lastFlip.push(g); if (v) this._m.set(g, v); else this._m.delete(g); }
    this._sp.length = k; this._sp[k - 1] = { first: new Map(), fresh: [], inner: mark };
  }
  dropSavepoints(): void { this._sp = []; }

  private _host(s: Slot, hosted: () => HostedSteps): StepHost {
    return {
      onStep: (step) => {
        if (s.state !== "unfolded") { hosted().drop(step); return; }
        const k = this._kinds.get(s.format)!;
        this._inner.push({ slot: s, step, content: !(k.viewOnly?.(s.inner!, step) ?? false) });
        this.onInnerStep?.();
      },
      onReset: () => { /* 摊开时的装载：之前没有步 */ },
    };
  }
}
