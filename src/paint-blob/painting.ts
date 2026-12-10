// src/paint-blob/painting.ts —— 画的包装：一张画 = 一个 blob（大刀第二刀第 4 节）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第二刀）。
// 新线里唯一 import 画画内核的文件（统筹批过的跨世界 import）；出去的 import 只指向 src/document-model/undo/index.ts 和 src/paint/kernel/（守卫在户口名单里）。
//
// 怎么接内核：
//   · 内核的工件 = PaintingWorkpiece（树模式）；步的去处 = HostedSteps（内核封好的一步交给我们，我们记成这一步里这张画封过的一步）。内核自己的 History 不用。
//   · 令牌由包装开、包装手里拿着一份：取消 = 令牌自己 cancel。
//   · 后门：内核的写门只在包装自己开令牌、装载（摊开 / 放掉）的那一下放行；别人直接 kernel.begin() = 内核抛 WriteRefusedError。
//   · 一步算不算内容，看内核封的那一步碰了哪些组件：只碰了选区 = 看法，别的 = 内容。
//   · 对撤销库说的只有「写在哪一块」（大刀第八刀第 2 节，edited 2026-11-23 by Claude Opus 5.5）：两块，"selection" 和 "picture"。
//     看法的令牌写之前报 "selection"，别的报 "picture"；变了的：只有选区 = ["selection"]，别的 = ["picture", "selection"]（分不清选区动没动，多报）。
//   · 变没变按位置算：内核现在停着的那一步，和这一步开头（或上一次发布）停着的是不是同一步；两个位置之间有没有内容的步。
//     位置之间的路要知道每一步的前一步和它是不是内容：自己记一张（_meta，摊开以来每封一步一行；作废 / 折回 / 放掉时清）。
// 字节：手上留两份 = 打开（或折回）时那份 + 最近编的那份，各记着是哪个位置的（撤销回到打开时的位置 = 原来那个对象，不再编）。

import type { WorkpieceBlob, BlobInside, BlobHost, WritePass } from "../document-model/undo/index.ts";
import { PaintingWorkpiece, type PaintingData } from "../paint/kernel/src/backend/workpiece/painting-workpiece.ts";
import { HostedSteps, StepOrderError } from "../paint/kernel/src/backend/workpiece/hosted-steps.ts";
import type { WriteToken } from "../paint/kernel/src/backend/workpiece/workpiece.ts";
import type { UndoStep } from "../paint/kernel/src/backend/workpiece/undo-stack.ts";
import { encodeDocToOra, paintingDataToEncodeDoc, decodeOraToPainting } from "../paint/kernel/src/backend/ora.ts";

export interface PaintingOpts {
  /** 写进 ora 的那一句「谁写的」。 */
  readonly wroteWith: string;
  /** 编、解时的警告往哪说。不许吞。 */
  readonly warn: (msg: string) => void;
}

/** 两块的名字，和变了的两种报法。 */
const AREA_SELECTION = "selection", AREA_PICTURE = "picture";
const ONLY_SELECTION: readonly string[] = Object.freeze([AREA_SELECTION]);
const PICTURE_TOO: readonly string[] = Object.freeze([AREA_PICTURE, AREA_SELECTION]);
const areasOf = (content: boolean) => ({ areas: content ? PICTURE_TOO : ONLY_SELECTION });

/** 这一步里这张画封过的一步。 */
interface Seen { readonly step: UndoStep; readonly content: boolean }
/** 一份记录 = 这一步里封过、还在的那几步打成一捆（旧到新）。 */
interface Bundle { readonly steps: readonly UndoStep[] }
/** 手上的一份字节：是哪个位置的。 */
interface Held { readonly bytes: Uint8Array; readonly pos: number }

const BLANK_1x1: PaintingData = { width: 1, height: 1, nodes: [{ name: "Layer 1", visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels: null }] };
const NO_BYTES = new Uint8Array(0);
const msgOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export class Painting implements WorkpieceBlob {
  /** 格式名恒为 ora（大刀第五刀第 1 节）。 */
  readonly format = "ora";
  private _state: "folded" | "unfolding" | "unfolded" | "released" = "folded";
  private readonly _opts: PaintingOpts;
  /** 收着时的字节（折回时还在编 = 那个 Promise）。 */
  private _folded: Uint8Array | Promise<Uint8Array> | null;
  /** 折回时编还没好 / 编失败：拿着定好的样子，再摊开直接用它。 */
  private _foldData: PaintingData | null = null;
  private _unfolding: Promise<void> | null = null;
  private _kernel: PaintingWorkpiece | null = null;
  private _steps: HostedSteps | null = null;
  private _host: BlobHost | null = null;
  private _tok: WriteToken | null = null;
  private _tokView = false;
  private _allow = false;
  private _loading = false;
  /** 内核现在停在哪一步（每次挪完照抄 HostedSteps.cursorStepId；封新的一步时它是那一步的前一步）。 */
  private _pos = 0;
  /** 摊开以来每封一步一行：前一步是谁、是不是内容。 */
  private _meta = new Map<number, { readonly prev: number; readonly content: boolean }>();
  private _open: Seen[] = [];
  private _marks: number[] = [];
  /** 上一次发布时停在哪；作废过 = 位置的账断了，下一次发布照「内容变了」报。 */
  private _pubPos = 0;
  private _pubUnknown = false;
  /** 折回之前没发布的那一段（折回清了位置的账）。 */
  private _pubCarry: boolean | null = null;
  /** 这一步里作废过：这一步的账断了，照「内容变了」报。 */
  private _stepUnknown = false;
  private _origin: Held | null = null;
  private _latest: Held | null = null;
  /** 位置的账换了一代（作废 / 折回 / 放掉）：编到一半的那份不记。 */
  private _epoch = 0;
  readonly inside: BlobInside<Bundle>;

  /** 从字节建回来：收着的，不解码。 */
  constructor(ora: Uint8Array, opts: PaintingOpts) {
    this._opts = opts;
    this._folded = ora === NO_BYTES ? null : ora;
    const self = this;
    this.inside = {
      bind(h) { if (self._host) throw new Error("painting: bound to a blobs twice"); self._host = h; },
      markRefusal: () => (this._tok?.open ? "painting: a stroke is still open (lift the pen first)" : null),
      mark: () => { this._marks.push(this._open.length); },
      rewindTo: (k) => this._rewindTo(k),
      seal: () => this._seal(),
      swap: (rec) => this._swap(rec),
      bytes: (rec) => { let n = 32; if (this._steps) for (const s of rec.steps) n += this._steps.bytes(s); return n; },
      dispose: (rec) => { if (this._steps) for (const s of rec.steps) this._steps.drop(s); },
      changes: (since) => this._changes(since === "mark" ? "step" : since),   // 最近一个记号到现在：照这一步开头到现在答（多报，不漏；上岸表第 112 件）
    };
  }

  /** 新的一张空画，已经摊开。 */
  static blank(width: number, height: number, opts: PaintingOpts): Painting {
    const p = new Painting(NO_BYTES, opts);
    p._build({ width, height, nodes: [{ name: "Layer 1", visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels: null }] });
    return p;
  }

  get state(): "folded" | "unfolding" | "unfolded" | "released" { return this._state; }
  /** 读的面：摊开着才有，别的时候 null。只许读。 */
  get kernel(): PaintingWorkpiece | null { return this._state === "unfolded" ? this._kernel : null; }

  /** 这张画现在合成好的样子（给显示用；绘制工单第 4 刀，2026-12-09 Claude Fable 5.2）：整张画布，sRGB、不预乘、行从上到下。只读，不是改动。
   *  没摊开 = null。一步开着时 = 含这一步写的。
   *  **过渡的做法**：合成是画画内核的事（只合成、不上屏的 GLBoard；通不通由绘制工单第 7 刀探路，第 11 刀接上）。在那之前这里只认合成等于抄一层的那一种画——
   *  最上面一级只有一个图层、看得见、不透明度 1、普通混合、不是剪贴蒙版：交那一层的像素（没有算术，所以没有另长一份合成）。别的画 = null（显示照白模画）。
   *  第 11 刀接上内核的合成之后，这个口的样子不变，里面整个换掉。 */
  picture(): { readonly width: number; readonly height: number; readonly rgba: Uint8Array } | null {
    if (this._state !== "unfolded") return null;
    const data = this._kernel!.exportData(), width = data.width, height = data.height;
    if (data.nodes.length !== 1) return null;
    const n = data.nodes[0];
    if ("children" in n || !n.visible || n.opacity !== 1 || n.mode !== "source-over" || n.clippingMask) return null;
    const rgba = new Uint8Array(width * height * 4);
    if (n.pixels) {
      const { rect, bytes } = n.pixels;
      for (let y = 0; y < rect.h; y++) {
        const ty = rect.y + y;
        if (ty < 0 || ty >= height) continue;
        const x0 = Math.max(0, -rect.x), x1 = Math.min(rect.w, width - rect.x);
        if (x1 > x0) rgba.set(bytes.subarray(4 * (y * rect.w + x0), 4 * (y * rect.w + x1)), 4 * (ty * width + rect.x + x0));
      }
    }
    return { width, height, rgba };
  }

  /** 摊开：解码，建起画画内核的工件。不是改动，不进历史。已经摊开 = 什么都不做。读不了 = rejected，回到 folded。 */
  unfold(): Promise<void> {
    if (this._state === "released") return Promise.reject(new Error("painting: unfold after release"));
    if (this._state === "unfolded") return Promise.resolve();
    if (this._unfolding) return this._unfolding;
    this._state = "unfolding";
    const run = (async () => {
      let data = this._foldData, bytes: Uint8Array | null = null;
      if (!data) {
        try {
          bytes = await this._folded!;
          const d = await decodeOraToPainting(new Blob([bytes as BlobPart]));
          data = (d as { data?: PaintingData }).data ?? (d as unknown as PaintingData);
        } catch (e) {
          if (this._state === "unfolding") this._state = "folded";
          throw new Error(`painting: cannot unfold (${msgOf(e)})`, { cause: e });
        }
      }
      if (this._state !== "unfolding") throw new Error(`painting: ${this._state} while unfolding`);
      this._build(data);
      if (bytes) this._origin = { bytes, pos: 0 };
    })();
    this._unfolding = run;
    run.then(() => { this._unfolding = null; }, () => { this._unfolding = null; });
    return run;
  }

  /** 现在能不能折回。能 = null。 */
  foldRefusal(): string | null {
    if (this._state === "released") return "painting: released";
    if (this._state === "unfolding") return "painting: still unfolding";
    if (this._state === "folded") return null;
    if (this._tok?.open) return "painting: a stroke is still open";
    const live = this._steps!.liveCount();
    if (live > 0) return `painting: the history still holds ${live} of its steps`;
    return null;
  }

  /** 折回。不能 = 抛，什么都没动。 */
  fold(): void {
    const why = this.foldRefusal();
    if (why) throw new Error(why);
    if (this._state === "folded") return;
    const held = this._heldAt(this._steps!.cursorStepId());
    const carry = this._pubDiff();
    if (held) { this._folded = held.bytes; this._foldData = null; }
    else {
      const data = this._kernel!.exportData();
      this._foldData = data;
      const p = this._encode(data);
      this._folded = p;
      p.then((b) => { if (this._folded === p) { this._folded = b; this._foldData = null; } }, (e) => this._opts.warn(`painting: encoding on fold failed, keeping the pixels in memory (${msgOf(e)})`));
    }
    this._pubCarry = carry === null ? this._pubCarry : (this._pubCarry ?? false) || carry;
    this._teardown();
    this._state = "folded";
  }

  /** 写的面：这一步里要改里面。交回画画内核的令牌；拿着它写内核的组件，画完自己 commit 或 cancel。 */
  begin(pass: WritePass, label: string, opts?: { view?: boolean }): WriteToken {
    if (this._state !== "unfolded") throw new Error(`painting: begin while ${this._state}`);
    if (this._kernel!.tokenOpen) throw new Error("painting: a token is already open (commit or cancel it first)");
    if (!this._host) throw new Error("painting: not in any blobs");
    const view = opts?.view === true;
    this._host.beforeWrite(pass, view ? AREA_SELECTION : AREA_PICTURE, label);
    let t: WriteToken;
    this._allow = true;
    try { t = this._kernel!.begin(label); } finally { this._allow = false; }
    this._tok = t; this._tokView = view;
    return t;
  }

  /** 这张画的状态不可信：里面的步全部作废，整条历史作废。 */
  distrust(why: string): void {
    if (this._state === "released") throw new Error("painting: distrust after release");
    const inStep = !!this._tok?.open || this._open.length > 0 || this._marks.length > 0;
    if (this._tok?.open) this._tok.abandon();
    this._tok = null;
    if (this._steps) this._steps.clear();   // → _onReset
    if (inStep) this._stepUnknown = true;
    this._host?.voidHistory(why);
  }

  toBytes(): Promise<Uint8Array> {
    if (this._state === "released") return Promise.reject(new Error("painting: toBytes after release"));
    if (this._state !== "unfolded") {
      if (this._folded) return Promise.resolve(this._folded);
      return this._encode(this._foldData!);
    }
    if (this._tok?.open) return Promise.reject(new Error("painting: toBytes while a stroke is open"));
    const pos = this._steps!.cursorStepId();
    const held = this._heldAt(pos);
    if (held) return Promise.resolve(held.bytes);
    const epoch = this._epoch;
    return this._encode(this._kernel!.exportData()).then((b) => {
      if (this._epoch === epoch) this._latest = { bytes: b, pos };
      return b;
    });
  }

  /** 抄一份（大刀第二十三刀第 4 节）：样子 = 调的那一下的样子，格式名一样，新的没有历史、没放进任何 Blobs，新的那一份一律收着。
   *  摊开着 = 照内核现在的样子拷出一份只读数据（exportData 当场拷出像素），新的那一份拿着它收着、不当场建内核（第二十四刀第 0 节）；
   *  收着 / 正在摊开 = 共用收着的那一份（ora 字节交进来之后不再改；还在编的那份数据只读，摊开时内核把像素抄进自己的图块）。
   *  抄不了 = 抛：笔没抬（令牌开着）、已经放掉了。 */
  clone(): Painting {
    if (this._state === "released") throw new Error("painting: clone after release");
    const p = new Painting(NO_BYTES, this._opts);
    if (this._state === "unfolded") {
      if (this._tok?.open) throw new Error("painting: clone while a stroke is open (lift the pen first)");
      p._foldData = this._kernel!.exportData();
      return p;
    }
    if (this._foldData) p._foldData = this._foldData;
    else if (this._folded instanceof Uint8Array) p._folded = this._folded;
    else throw new Error("painting: clone of a painting with nothing folded");
    return p;
  }

  memoryBytes(): number {
    const f = this._folded instanceof Uint8Array ? this._folded.byteLength : 0;
    if (this._state !== "unfolded") return f + (this._foldData ? this._foldData.width * this._foldData.height * 4 * this._foldData.nodes.length : 0);
    const k = this._kernel!, v = k.layerTree!.view();
    return f + (this._latest?.bytes.byteLength ?? 0) + v.width * v.height * 4 * k.layerTree!.countLeaves();
  }

  release(): void {
    if (this._state === "released") throw new Error("painting: released twice");
    if (this._state === "unfolded") this._teardown();
    this._state = "released";
    this._folded = null; this._foldData = null; this._origin = null; this._latest = null;
  }

  // ---- 内部 ----

  private _encode(data: PaintingData): Promise<Uint8Array> {
    return encodeDocToOra(paintingDataToEncodeDoc(data), { wroteWith: this._opts.wroteWith, warn: this._opts.warn })
      .then(async (x: Blob | Uint8Array) => (x instanceof Uint8Array ? x : new Uint8Array(await x.arrayBuffer())));
  }

  private _build(data: PaintingData): void {
    const steps = new HostedSteps({ onStep: (s) => this._onStep(s), onReset: () => this._onReset() });
    const k = new PaintingWorkpiece({ undo: steps, tree: { width: data.width, height: data.height } });
    k.writeGate = () => (this._allow ? null : "only through Painting.begin");
    this._allow = true; this._loading = true;
    try { k.load(data); } finally { this._allow = false; this._loading = false; }
    this._kernel = k; this._steps = steps;
    this._pos = this._pubPos = steps.cursorStepId();
    this._meta = new Map(); this._open = []; this._marks = [];
    this._epoch++;
    this._state = "unfolded";
  }

  /** 放掉内核：图块还给图块池（照 src/paint/board.ts 的 dispose：换 1×1 空根 + 清栈 + 图块账退租）。 */
  private _teardown(): void {
    const k = this._kernel!;
    if (this._tok?.open) this._tok.abandon();
    this._tok = null;
    this._allow = true; this._loading = true;
    try { k.load(BLANK_1x1); } finally { this._allow = false; this._loading = false; }
    k.layerTiles.dispose();
    this._kernel = null; this._steps = null;
    this._meta = new Map(); this._open = []; this._marks = [];
    this._epoch++;
    this._origin = null; this._latest = null;
  }

  private _onStep(step: UndoStep): void {
    if (this._loading) return;
    const content = step.entries.some((e) => e.c.kind !== "selection");
    if (this._tokView && content) {
      // 声明了只动看法的令牌改了内容：翻回去、丢掉、抛（画和没画一样）
      this._steps!.flip(step); this._steps!.drop(step);
      throw new Error(`painting: a view-only token (${step.label ?? "?"}) changed content; undone`);
    }
    this._meta.set(step.id, { prev: this._pos, content });
    this._pos = step.id;
    this._open.push({ step, content });
  }

  private _onReset(): void {
    if (this._loading) return;
    // 作废：位置的账从这一下重新算起；这一步里之前的改动回不去了
    this._open = [];
    this._marks = this._marks.map(() => 0);
    this._meta = new Map();
    this._pos = 0; this._pubPos = 0; this._pubUnknown = true;
    this._origin = null; this._latest = null;
    this._epoch++;
  }

  /** 翻内核的一步。内核抛（不是我们弄错顺序）= 状态不可信：作废，再抛。 */
  private _flip(step: UndoStep, want: "undo" | "redo"): void {
    let dir: "undo" | "redo";
    try { dir = this._steps!.flip(step); }
    catch (e) {
      if (e instanceof StepOrderError) throw e;
      this.distrust(`painting: the kernel failed to flip a step (${msgOf(e)})`);
      throw e;
    }
    this._pos = this._steps!.cursorStepId();
    if (dir !== want) throw new Error(`painting: flipped a step the wrong way (${dir}, wanted ${want})`);
  }

  private _rewindTo(k: number): void {
    if (this._tok?.open) this._tok.cancel();
    const to = k === 0 ? 0 : this._marks[k - 1];
    if (to === undefined) throw new Error(`painting: no mark ${k}`);
    while (this._open.length > to) { const s = this._open.pop()!; this._flip(s.step, "undo"); this._steps!.drop(s.step); }
    this._marks.length = k;
  }

  private _seal(): { rec: Bundle } | null {
    if (this._tok?.open) this._tok.commit();   // 收口：开着的一笔落定进这一步
    const open = this._open;
    this._open = []; this._marks = []; this._stepUnknown = false;
    if (!open.length) return null;
    return { rec: { steps: open.map((s) => s.step) } };
  }

  private _swap(rec: Bundle): Bundle {
    const s = rec.steps, last = s[s.length - 1];
    const undo = this._steps!.cursorStepId() === last.id;
    if (!undo && this._steps!.directionOf(s[0]) !== "redo") throw new StepOrderError(`painting: bundle is neither at the cursor nor right after it`);
    if (undo) for (let i = s.length - 1; i >= 0; i--) this._flip(s[i], "undo");
    else for (const st of s) this._flip(st, "redo");
    return rec;
  }

  /** 两个位置之间有没有内容的步；账断了（找不到前一步）= 当有。 */
  private _contentBetween(a: number, b: number): boolean {
    if (a === b) return false;
    const up = new Map<number, boolean>();   // a 往上每个位置 → 从 a 到它这一段有没有内容
    let x = a, c = false;
    up.set(x, false);
    while (x !== 0) { const m = this._meta.get(x); if (!m) return true; c = c || m.content; x = m.prev; up.set(x, c); }
    let y = b, d = false;
    while (!up.has(y)) { const m = this._meta.get(y); if (!m) return true; d = d || m.content; y = m.prev; }
    return d || up.get(y)!;
  }

  private _heldAt(pos: number): Held | null {
    for (const h of [this._latest, this._origin]) if (h && !this._contentBetween(h.pos, pos)) return h;
    return null;
  }

  /** 上一次发布以来：null = 没变；不然 = 有没有内容的步。 */
  private _pubDiff(): boolean | null {
    if (!this._steps) return null;
    const cur = this._steps.cursorStepId();
    if (this._pubUnknown) return true;
    if (cur === this._pubPos) return null;
    return this._contentBetween(this._pubPos, cur);
  }

  /** 不许漏报，可以多报（大刀第四刀第 2 节）：令牌开着（笔没抬）= 两种问法都报变了，算不算画面看这个令牌是不是内容的。 */
  private _changes(since: "step" | "publish"): { areas: readonly string[] } | null {
    const tok = this._tok?.open ? !this._tokView : null;
    if (since === "step") {
      if (this._stepUnknown) return areasOf(true);
      if (tok !== null) return areasOf(tok || this._open.some((s) => s.content));
      return this._open.length ? areasOf(this._open.some((s) => s.content)) : null;
    }
    const d = this._pubDiff(), carry = this._pubCarry;
    if (since === "publish") {
      this._pubCarry = null; this._pubUnknown = false;
      if (this._steps) this._pubPos = this._steps.cursorStepId();
    }
    if (d === null && carry === null && tok === null) return null;
    return areasOf((d ?? false) || (carry ?? false) || (tok ?? false));
  }
}
