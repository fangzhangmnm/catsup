// src/paint-blob/painting.ts —— 画的包装：一张画 = 一个 blob（大刀第二刀第 4 节）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第二刀）。
// 新线里唯一 import 画画内核的文件（统筹批过的跨世界 import）；出去的 import 只指向 src/document-model/undo/index.ts 和 src/paint/kernel/（守卫在户口名单里）。
//   用内核的哪几个口 = test/paint-kernel-surface.test.ts 里新的线的那张表（绘制工单第 11 刀起两张表：老目录一张冻住，新的线一张）。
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
//
// 绘制工单第 11 刀（edited 2026-12-10 by Claude Fable 5.2；接口提案 ai-docs/20261209-paint-kernel-architecture-proposal.md 第六节，user 12-09 批）：
//   · 这种 blob 怎么新建、怎么改里面，词是它自己的（元婴的 document.asset.create_blob / editBlob 原样转手，不看）：
//       新建的 spec = { width, height }（格，正整数）：一张空白的画，一个图层，已经摊开。
//       改里面的 edit 两种：
//         { op: "resize", width, height } —— 画布长大（左上角不动，多出来的是空白；只许往大长）。和现在一样大 = 什么都不做。
//         { op: "land", x, y, width, height, coverage, color, erase } —— 落一张薄层：画布上的一个矩形，coverage = 这个矩形里每一格吃多少（0–1，照行排，width × height 个），
//             color = [r, g, b]（sRGB，0–1），erase = 橡皮。落在现在的那个图层上；混合、橡皮都是画画内核的规矩（档口的 host 方式，一次 = 内核封的一步）。一格都没吃 = 什么都不做。
//         { op: "warp", dst, src, ofRow, clear, ofTexel, filter } —— 照表搬 texel（绘制工单第 16 刀，2026-12-12 Claude Opus 5.5；原样转给画画内核的 warpByTable，规矩在它的文件头）：
//             dst = 目的 texel 的序号（y × 画布宽 + x）；src = 每一行的源坐标 (x, y)，两个一行，texel 中心 = 整数 + 0.5；ofRow = 每一行的区号；
//             clear = 清成空白的目的 texel 的序号（JSON 里放不了 NaN，所以单列）；ofTexel = 画布上每个 texel 的区号（长度 = 宽 × 高）；filter = "nearest" / "linear"。
//             一行只读区号和它一样的 texel。画的每个图层各做一遍，读的都是做之前的样子；一次 = 内核封的一步。表是空的 = 什么都不做。
//       三种都要画摊开着；样子不对、画还收着 = 抛（那条命令被拒，文档不变）。
//   · 落层和合成要画画内核的显卡接口：建的时候照口递进来（PaintingOpts.graphics；浏览器里的那一个由 app 壳建，Node 里 = 内核自带的软件的那一个）。这个文件不碰浏览器的全局。
//       没递 = 落不了层（抛）、交不出合成好的图（picture() = null）。
//   · picture() = 内核合成的那一份（只合成、不上屏的 GLBoard），不再是「只认一层、抄那一层」的过渡做法。合成好的像素在手上留一份，只重读变了的那一块；
//       pictureChangedSince(serial) 答「从那一份到现在画面上变了的矩形」（给显示：只重传改到的那一块）。撤销、重做、画布长大 = 整张。
//   · 和渲染引擎共用一块显卡画面（绘制工单第 14 刀，2026-12-10，Claude Fable 5.2）：递进来的显卡接口带着 textureOf = 它建在别人的显卡画面上。
//       pictureOnGraphics() 交合成好的那张图在那块画面上的贴图：只合成，不读回，手上不留字节。没带 textureOf（Node 里软件的那一个）= null，照旧用 picture()。
//       合成和读回分开记：合成好的那一份的号（serial）两个口共用；字节那一份只在有人叫 picture() 时才重读。
//       显卡画面丢了又恢复：内核的显卡接口广播（onInvalidated），这里把合成好的那一份记成整张要重合成；内核自己从内存里的图块重建。

import type { WorkpieceBlob, BlobInside, BlobHost, BlobKind, WritePass } from "../document-model/undo/index.ts";
import { PaintingWorkpiece, type PaintingData } from "../paint/kernel/src/backend/workpiece/painting-workpiece.ts";
import { HostedSteps, StepOrderError } from "../paint/kernel/src/backend/workpiece/hosted-steps.ts";
import type { WriteToken } from "../paint/kernel/src/backend/workpiece/workpiece.ts";
import type { UndoStep } from "../paint/kernel/src/backend/workpiece/undo-stack.ts";
import { encodeDocToOra, paintingDataToEncodeDoc, decodeOraToPainting } from "../paint/kernel/src/backend/ora.ts";
import { StrokeSession, type StrokeSessionDeps } from "../paint/kernel/src/backend/stroke-session.ts";
import { PaintingView } from "../paint/kernel/src/backend/workpiece/painting-view.ts";
import { GLBoard } from "../paint/kernel/src/shell/gl-board.ts";
import type { DocNode } from "../paint/kernel/src/backend/gl/gl-doc-bridge.ts";
import type { Gl2Port, ExternalTexture } from "../paint/kernel/src/common/gl2-port.ts";
import { BrowserGl2Port } from "../paint/kernel/src/shell/browser-gl2-port.ts";
import { warpByTable } from "../paint/kernel/src/backend/plugins/warp-by-table.ts";

/** 在别人的显卡画面上建画画内核的显卡接口（绘制工单第 14 刀：和渲染引擎共用一块画面）。gl 由叫的人给（app 壳从渲染引擎拿：这个文件不碰浏览器的全局）；
 *  新的线里别的文件不 import 内核，所以经这里拿。交回的接口的 wrapExternal 收的是这块画面上的贴图（{ gl: WebGLTexture, w, h, prec: "u8" }）。
 *  textureOf = 内核合成好的一张图背后的贴图对象（宿主直接拿它取样，不读回）。内核每次碰显卡之前自己把依赖的状态设好；宿主那边自己作废它记着的状态。 */
export function sharedPaintingPort(gl: WebGL2RenderingContext): { readonly port: Gl2Port; readonly textureOf: (composited: Composited) => unknown } {
  const port = BrowserGl2Port.fromContext(gl);
  return { port, textureOf: (composited) => port.glTextureOf(composited) };
}
/** 内核合成好的一张图（显卡接口上的一个帧缓冲；只在这个文件和显卡接口之间过手）。 */
type Composited = Parameters<Gl2Port["readPixels"]>[0];

/** 画布上的一个矩形（格）。 */
export interface PaintingRect { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
/** 画画内核的显卡接口，和「一张薄层怎么交给它」（真的显卡和软件的显卡各收一种形态，所以包这一步跟着接口走）。建画的人照口递进来。 */
export interface PaintingGraphics {
  readonly port: Gl2Port;
  /** 把一张薄层包成这个显卡接口上的一张和画布一样大的图。pixels = 矩形 rect 里的像素（预乘 RGBA、每通道 8 位、照行排、第 0 行在上），矩形外面是透明的。
   *  交回的图只在 free() 之前有效；一次只包一张。 */
  wrap(pixels: Uint8Array, rect: PaintingRect, canvasWidth: number, canvasHeight: number): { readonly tex: ExternalTexture; free(): void };
  /** 这个显卡接口建在别人的显卡画面上（和渲染引擎共用）才有：内核合成好的一张图在那块画面上的贴图对象。有它 = pictureOnGraphics() 交得出东西。 */
  readonly textureOf?: (composited: Composited) => unknown;
}

export interface PaintingOpts {
  /** 写进 ora 的那一句「谁写的」。 */
  readonly wroteWith: string;
  /** 编、解时的警告往哪说。不许吞。 */
  readonly warn: (msg: string) => void;
  /** 画画内核的显卡接口（第一次要用时才叫）。没给、交回 null = 落不了层、交不出合成好的图。 */
  readonly graphics?: () => PaintingGraphics | null;
}

/** 一张画的图块在显卡上最多几块（画画内核的图块池惰性增长的顶；一块 256 格见方、每格 4 个字节，1024 块 = 256 MB）。 */
const BOARD_MAX_TILES = 1024;
/** 画布一边最多多少格。 */
export const PAINTING_MAX_SIDE = 16384;
/** 「从那一份到现在变了哪一块」的账最多留几条；再多 = 更早的那几份答整张。 */
const PICTURE_LOG_MAX = 64;

type Dict = { readonly [k: string]: unknown };
const isDict = (v: unknown): v is Dict => !!v && typeof v === "object" && !Array.isArray(v);
const isSide = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= PAINTING_MAX_SIDE;
const unionRect = (a: PaintingRect, b: PaintingRect): PaintingRect => { const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y); return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }; };

/** 文档的登记单：格式是 ora 的内容怎么新建（document.asset.create_blob 照格式名找到这里）。建文档的地方放进 registrations。 */
export function paintingRegistration(opts: PaintingOpts): { readonly name: string; readonly blobKinds: Readonly<Record<string, BlobKind>> } {
  return Object.freeze({ name: "painting", blobKinds: Object.freeze({ ora: paintingKind(opts) }) });
}
/** 这种 blob 怎么新建（交给文档的登记单的 blobKinds.ora）：spec = { width, height }。 */
export function paintingKind(opts: PaintingOpts): BlobKind {
  return Object.freeze({
    create(spec: unknown): WorkpieceBlob {
      if (!isDict(spec) || Object.keys(spec).some((k) => k !== "width" && k !== "height") || !isSide(spec.width) || !isSide(spec.height)) throw new Error(`painting: spec is { width, height } of whole numbers from 1 to ${PAINTING_MAX_SIDE}`);
      return Painting.blank(spec.width, spec.height, opts);
    },
  });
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
  /** 只合成、不上屏的画板（第一次落层、第一次要合成好的图时才建；放掉内核时拆）。 */
  private _board: GLBoard | null = null;
  private _graphics: PaintingGraphics | null = null;
  /** 合成好的那一份：在显卡上的那张图（归内核，下一次合成之前有效）和它的号；画面上还没重新合成的那一块（"all" = 整张）。 */
  private _frame: { readonly f: Composited; readonly width: number; readonly height: number } | null = null;
  private _picSerial = 0;
  private _picDirty: PaintingRect | "all" | null = "all";
  /** 读回来的字节留的那一份（不预乘、行从上到下）；合成好的那一份里还没读回来的那一块。只有 picture() 用。 */
  private _pic: { width: number; height: number; rgba: Uint8Array } | null = null;
  private _readDirty: PaintingRect | "all" | null = "all";
  /** 摘掉挂在显卡接口上的「画面丢了又恢复」的回调。 */
  private _unInvalidated: (() => void) | null = null;
  /** 每重读一次记一条：这一次之后是第几份、重读的是哪一块（null = 整张）。 */
  private _picLog: { readonly serial: number; readonly rect: PaintingRect | null }[] = [];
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
      edit: (pass, edit) => this._edit(pass, edit),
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

  /** 画布多大（格）；没摊开 = null。 */
  size(): { readonly width: number; readonly height: number } | null {
    if (this._state !== "unfolded") return null;
    const v = this._kernel!.layerTree!.view();
    return { width: v.width, height: v.height };
  }

  /** 这张画现在合成好的样子（给显示用）：整张画布，sRGB、不预乘、行从上到下。只读，不是改动。交回的那一份像素是手上留着的，下一次问之前有效，不许改。
   *  没摊开、没有显卡接口、显卡画面丢了 = null。一步开着时 = 含这一步写的。
   *  合成是画画内核的事（只合成、不上屏的 GLBoard；绘制工单第 11 刀接上）。serial = 这一份的号：像素每变一次换一个。 */
  picture(): { readonly width: number; readonly height: number; readonly rgba: Uint8Array; readonly serial: number } | null {
    const frame = this._composited();
    if (!frame) return null;
    const { f, width, height } = frame;
    if (!this._pic || this._pic.width !== width || this._pic.height !== height) { this._pic = { width, height, rgba: new Uint8Array(4 * width * height) }; this._readDirty = "all"; }
    const stale = this._readDirty;
    if (stale !== null) {
      const r = stale === "all" ? { x: 0, y: 0, w: width, h: height } : stale;
      const got = this._graphics!.port.readPixels(f, r.x, r.y, r.w, r.h), rgba = this._pic.rgba;
      for (let y = 0; y < r.h; y++) rgba.set(got.subarray(4 * y * r.w, 4 * (y + 1) * r.w), 4 * ((r.y + y) * width + r.x));
      this._readDirty = null;
    }
    return { width, height, rgba: this._pic.rgba, serial: this._picSerial };
  }
  /** 这张画现在合成好的样子，已经在显卡上（绘制工单第 14 刀）：内容的约定和 picture() 一样（整张画布、sRGB、不预乘、贴图的第 0 行 = 画布最上面一行），不读回。
   *  onGraphics = 显卡接口所在的那块显卡画面上的贴图对象；归内核，下一次问（picture / pictureOnGraphics）之前有效，拿的人只许取样。serial 和 picture() 的是同一个号。
   *  显卡接口不是建在别人的显卡画面上（没带 textureOf）、没摊开、显卡画面丢了 = null。 */
  pictureOnGraphics(): { readonly width: number; readonly height: number; readonly onGraphics: unknown; readonly serial: number } | null {
    if (this._state !== "unfolded") return null;
    if (!this._graphics) this._graphics = this._opts.graphics?.() ?? null;
    const textureOf = this._graphics?.textureOf;
    if (!textureOf) return null;
    const frame = this._composited();
    if (!frame) return null;
    return { width: frame.width, height: frame.height, onGraphics: textureOf(frame.f), serial: this._picSerial };
  }
  /** 合成好的那一份：有没重新合成的那一块 = 现在合成，换一个号、记进账。没摊开、没有显卡接口、显卡画面丢了 = null。 */
  private _composited(): { readonly f: Composited; readonly width: number; readonly height: number } | null {
    if (this._state !== "unfolded") return null;
    const board = this._boardOf();
    if (!board || this._graphics!.port.isLost) return null;
    const v = this._kernel!.layerTree!.view(), width = v.width, height = v.height;
    if (this._frame && (this._frame.width !== width || this._frame.height !== height)) this._picDirty = "all";
    const dirty = this._picDirty;
    if (dirty !== null || !this._frame) {
      board.markContentDirty();
      const f = board.composite({ layers: this._docNodes(), width, height }, null);
      if (!f) return null;
      this._frame = { f, width, height };
      this._picDirty = null;
      const rect = dirty === "all" || dirty === null ? null : dirty;
      this._readDirty = rect === null || this._readDirty === "all" ? "all" : this._readDirty ? unionRect(this._readDirty, rect) : rect;
      this._picLog.push({ serial: ++this._picSerial, rect });
      if (this._picLog.length > PICTURE_LOG_MAX) this._picLog.shift();
    }
    return this._frame;
  }
  /** 从 serial 那一份到现在这一份（最近一次 picture() 交的），画面上变了的矩形。没变 = 空的矩形（w、h 是 0）；说不出来（太久以前的、中间整张变过、大小变过）= null = 整张。 */
  pictureChangedSince(serial: number): PaintingRect | null {
    if (serial === this._picSerial) return { x: 0, y: 0, w: 0, h: 0 };
    const log = this._picLog;
    if (!log.length || !(serial >= log[0].serial - 1) || serial > this._picSerial) return null;
    let out: PaintingRect | null = null;
    for (const e of log) { if (e.serial <= serial) continue; if (!e.rect) return null; out = out ? unionRect(out, e.rect) : e.rect; }
    return out;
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

  /** 只合成、不上屏的画板：第一次要用时建。没有显卡接口 = null。 */
  private _boardOf(): GLBoard | null {
    if (this._board) return this._board;
    if (!this._graphics) this._graphics = this._opts.graphics?.() ?? null;
    if (!this._graphics || this._graphics.port.isLost) return null;
    this._board = new GLBoard(this._graphics.port, BOARD_MAX_TILES);
    // 显卡画面丢了又恢复：合成好的那张图没了（内核的画板自己从内存里的图块重建）。记成整张要重新合成；显示那一头由渲染引擎全部重拿时再问到这里。
    this._unInvalidated = this._graphics.port.onInvalidated(() => { this._frame = null; this._picDirty = "all"; });
    return this._board;
  }
  /** 内核的图层树 → 合成的输入（每个图层带它现在的像素）。 */
  private _docNodes(): DocNode[] {
    const k = this._kernel!;
    type N = { readonly id: number; readonly opacity: number; readonly mode: string; readonly clippingMask: boolean; readonly visible: boolean; readonly children?: readonly N[]; readonly pixelsRef?: number };
    const conv = (ns: readonly N[]): DocNode[] => ns.map((n): DocNode => {
      if (n.children) return { isGroup: true, id: n.id, opacity: n.opacity, mode: n.mode, clippingMask: n.clippingMask, visible: n.visible, children: conv(n.children) } as DocNode;
      const px = k.layerTiles.tilesetPixels(n.pixelsRef!);
      if (!px) throw new Error(`painting: layer ${n.id} has no pixels`);
      return { isGroup: false, id: n.id, opacity: n.opacity, mode: n.mode, clippingMask: n.clippingMask, visible: n.visible, pixels: px } as DocNode;
    });
    return conv(k.layerTree!.view().nodes as unknown as readonly N[]);
  }

  /** 改里面（document.asset.edit_blob 转进来的）。词见文件头。 */
  private _edit(pass: WritePass, edit: unknown): null {
    if (this._state !== "unfolded") throw new Error(`painting: edit while ${this._state}`);
    if (!isDict(edit)) throw new Error('painting: edit is { op: "resize" | "land" | "warp", … }');
    if (edit.op === "resize") { this._resize(pass, edit); return null; }
    if (edit.op === "land") { this._land(pass, edit); return null; }
    if (edit.op === "warp") { this._warp(pass, edit); return null; }
    throw new Error(`painting: edit.op ${JSON.stringify(edit.op)} is not "resize", "land" or "warp"`);
  }

  /** 照表搬 texel：一个令牌里叫画画内核的 warpByTable。样子不对 = 抛，一个字节都没写。 */
  private _warp(pass: WritePass, e: Dict): void {
    const k = this._kernel!, v = k.layerTree!.view(), W = v.width, H = v.height, N = W * H;
    if (Object.keys(e).some((key) => !["op", "dst", "src", "ofRow", "clear", "ofTexel", "filter"].includes(key))) throw new Error("painting: warp is { op, dst, src, ofRow, clear, ofTexel, filter }");
    const { dst, src, ofRow, clear, ofTexel, filter } = e;
    if (filter !== "nearest" && filter !== "linear") throw new Error('painting: warp.filter is "nearest" or "linear"');
    const ints = (a: unknown): a is number[] => Array.isArray(a) && a.every((x) => typeof x === "number" && Number.isInteger(x));
    if (!ints(dst) || !ints(ofRow) || !ints(clear) || !ints(ofTexel)) throw new Error("painting: warp.dst, ofRow, clear, ofTexel are lists of whole numbers");
    if (!Array.isArray(src) || src.length !== 2 * dst.length || src.some((x) => typeof x !== "number" || !Number.isFinite(x))) throw new Error("painting: warp.src is two finite numbers per row of dst");
    if (ofRow.length !== dst.length) throw new Error("painting: warp.ofRow is one region per row of dst");
    if (ofTexel.length !== N) throw new Error(`painting: warp.ofTexel is one region per texel of the canvas (${W} x ${H})`);
    const rows = dst.length + clear.length;
    if (rows === 0) return;
    const D = new Int32Array(rows), S = new Float64Array(2 * rows), R = new Int32Array(rows);
    D.set(dst); S.set(src); R.set(ofRow);
    for (let i = 0; i < clear.length; i++) { D[dst.length + i] = clear[i]; S[2 * (dst.length + i)] = NaN; S[2 * (dst.length + i) + 1] = NaN; R[dst.length + i] = -1; }
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let i = 0; i < rows; i++) {
      const d = D[i];
      if (d < 0 || d >= N) throw new Error(`painting: warp row ${i}: texel ${d} is outside the canvas (${W} x ${H})`);
      const x = d % W, y = (d - x) / W;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    const token = this.begin(pass, "warp");
    try { warpByTable(k, { dst: D, src: S, regions: { ofTexel: Int32Array.from(ofTexel), ofRow: R } }, filter); }
    catch (err) { token.cancel(); throw err; }
    token.commit();
    const rect: PaintingRect = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
    this._picDirty = this._picDirty === "all" ? "all" : this._picDirty ? unionRect(this._picDirty, rect) : rect;
  }

  /** 画布长大：每个图层换一份新尺寸的像素、树上的宽高，一个令牌（和画画软件的裁剪同一批动词）。 */
  private _resize(pass: WritePass, e: Dict): void {
    if (Object.keys(e).some((k) => k !== "op" && k !== "width" && k !== "height") || !isSide(e.width) || !isSide(e.height)) throw new Error(`painting: resize is { op, width, height } of whole numbers from 1 to ${PAINTING_MAX_SIDE}`);
    const k = this._kernel!, v = k.layerTree!.view(), w = e.width, h = e.height;
    if (w < v.width || h < v.height) throw new Error(`painting: resize only grows (now ${v.width} x ${v.height}, asked ${w} x ${h})`);
    if (w === v.width && h === v.height) return;
    const token = this.begin(pass, "resize");
    try {
      k.layerTiles.resizeAllLeaves((_id, lp) => lp.cropped(0, 0, w, h));
      if (w !== v.width) k.layerTree!.setTreeProp("width", w);
      if (h !== v.height) k.layerTree!.setTreeProp("height", h);
    } catch (err) { token.cancel(); throw err; }
    token.commit();
    this._picDirty = "all";
  }

  /** 落一张薄层：档口的 host 方式，一次 = 内核封的一步。 */
  private _land(pass: WritePass, e: Dict): void {
    const k = this._kernel!, v = k.layerTree!.view(), W = v.width, H = v.height;
    const int = (x: unknown): x is number => typeof x === "number" && Number.isInteger(x);
    if (Object.keys(e).some((key) => !["op", "x", "y", "width", "height", "coverage", "color", "erase"].includes(key))) throw new Error("painting: land is { op, x, y, width, height, coverage, color, erase }");
    const x = e.x, y = e.y, w = e.width, h = e.height, cov = e.coverage, color = e.color, erase = e.erase;
    if (!int(x) || !int(y) || !int(w) || !int(h) || w < 1 || h < 1 || x < 0 || y < 0 || x + w > W || y + h > H) throw new Error(`painting: land's rectangle is whole numbers inside the canvas (${W} x ${H})`);
    if (!Array.isArray(cov) || cov.length !== w * h) throw new Error(`painting: land.coverage is ${w * h} numbers (width x height)`);
    if (!Array.isArray(color) || color.length !== 3 || color.some((c) => typeof c !== "number" || !(c >= 0 && c <= 1))) throw new Error("painting: land.color is [r, g, b], each from 0 to 1");
    if (typeof erase !== "boolean") throw new Error("painting: land.erase is true or false");
    // 薄层的像素：预乘、每通道 8 位；只留吃到的格围着的那一块
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let i = 0; i < cov.length; i++) {
      const c = cov[i];
      if (typeof c !== "number" || !(c >= 0 && c <= 1)) throw new Error(`painting: land.coverage[${i}] is a number from 0 to 1`);
      if (c === 0) continue;
      const cx = i % w, cy = (i - cx) / w;
      if (cx < x0) x0 = cx; if (cx > x1) x1 = cx; if (cy < y0) y0 = cy; if (cy > y1) y1 = cy;
    }
    if (x1 < 0) return;
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1, px = new Uint8Array(4 * bw * bh), r = color[0] as number, g = color[1] as number, b = color[2] as number;
    for (let cy = 0; cy < bh; cy++) for (let cx = 0; cx < bw; cx++) {
      const c = cov[(y0 + cy) * w + x0 + cx] as number, o = 4 * (cy * bw + cx);
      px[o] = Math.round(r * c * 255); px[o + 1] = Math.round(g * c * 255); px[o + 2] = Math.round(b * c * 255); px[o + 3] = Math.round(c * 255);
    }
    const rect: PaintingRect = { x: x + x0, y: y + y0, w: bw, h: bh };
    const board = this._boardOf();
    if (!board) throw new Error("painting: no graphics to land a stroke with (the painting was made without one, or the graphics context is lost)");
    const view = new PaintingView(k);
    type Leaf = { readonly id: number; readonly lockAlpha: boolean; readonly pixels: { readonly docW: number; readonly docH: number }; applyRegionDiff(x: number, y: number, w: number, h: number, px: Uint8ClampedArray): { tx: number; ty: number }[] };
    const leaf = (view.layers as unknown as readonly (Leaf & { readonly children?: unknown })[]).find((l) => !l.children && l.id === view.activeId);
    if (!leaf) throw new Error("painting: no layer to paint on");
    const deps: StrokeSessionDeps = {
      begin: (label) => this.begin(pass, label),
      tokenChanged: (lid) => k.layerTiles.tokenChanged(lid),
      tokenBeforeImage: (lid) => k.layerTiles.tokenBeforeImage(lid),
      getSelection: () => null,
      commitStamps: () => false,
      invalidate: () => { board.markContentDirty(); },
      setShadows: () => {},
      openRegion: () => { throw new Error("painting: no region strokes here"); },
      setRegions: () => {},
      commitRegion: () => false,
      setHostOverlays: () => {},
      commitHost: (ov) => board.commitBrushStroke(ov.layerId, leaf.pixels as never, ov, W, H, (bytes, bx, by, bwid, bhei) => leaf.applyRegionDiff(bx, by, bwid, bhei, bytes)),
    };
    const engine = { extendStroke() {}, endStroke() { return null; }, cancelStroke() {}, flushDirty() { return null; } };
    const wrapped = this._graphics!.wrap(px, rect, W, H);
    try {
      const session = new StrokeSession(deps, engine as never, [leaf as never], { historyType: "stroke", finalize: true }, "host");
      try { session.setHostLayers([{ tex: wrapped.tex, bx: rect.x, by: rect.y, bw: rect.w, bh: rect.h, layerId: leaf.id, opacity: 1, erase, blendMode: "source-over" }]); session.end(); }
      catch (err) { session.cancel(); throw err; }
    } finally { wrapped.free(); }
    this._picDirty = this._picDirty === "all" ? "all" : this._picDirty ? unionRect(this._picDirty, rect) : rect;
  }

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
    this._pic = null; this._frame = null; this._picDirty = "all"; this._readDirty = "all"; this._picLog = [];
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
    this._unInvalidated?.(); this._unInvalidated = null;
    if (this._board) { if (!this._board.disposed) this._board.dispose(); this._board = null; }
    this._pic = null; this._frame = null; this._picDirty = "all"; this._readDirty = "all"; this._picLog = [];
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
    this._picDirty = "all";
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
    this._picDirty = "all";
    if (dir !== want) throw new Error(`painting: flipped a step the wrong way (${dir}, wanted ${want})`);
  }

  private _rewindTo(k: number): void {
    if (this._tok?.open) this._tok.cancel();
    const to = k === 0 ? 0 : this._marks[k - 1];
    if (to === undefined) throw new Error(`painting: no mark ${k}`);
    while (this._open.length > to) { const s = this._open.pop()!; this._flip(s.step, "undo"); this._steps!.drop(s.step); }
    this._marks.length = k;
    this._picDirty = "all";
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
