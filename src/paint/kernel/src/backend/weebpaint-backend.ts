// WeebPaintBackend —— backend 装配根（C7；契约 = ./weebpaint-backend-interface.ts，提案 §3）。
// 与 app.ts 组合根的关系：app.ts 目前仍自装配同一套件（history+wp2+view+layers）跑浏览器壳；
// 本类是 headless/MCP/embedding 面的**第二个组合根**（装配的是同一批组件，非复刻逻辑）。
// 壳迁移到「app.ts 消费 WeebPaintBackend」= C7 后棒（app-context 39 键瘦版的落点）。
//
// born-loaded：工厂返回时 doc 已在（blank 脚手架或 open 解码灌入）；无空态、无 load 方法。
// 换画 = 弃旧建新（dispose 旧 + 工厂新）。
//
// 注入清单（node 拿不到的才注入；node 里近乎无参）：
//   appVersion   —— .ora wrote-with 戳（壳传 WEEBPAINT_VERSION；缺省 ""）
//   jpgEncoder   —— exportImage("jpg") 的编码器（壳 = canvas toBlob 域；headless 缺席响亮失败）
//   imageDecoder —— open() png 之外的位图解码（jpg/webp…；headless 缺席响亮失败）
//   stepHost / maxLayers / maxSide —— 嵌进别的程序时由宿主递（三维绘制返工工单第 19 刀，2026-12-17 Claude Opus 5.5）；都可以省，省了和以前一样
//   gl / brush   —— 显卡接口、画画的二维笔：**没有自带的缺省**（2026-12-17，三维绘制返工工单第 23 刀）。要用到而没递 = 抛，说要递什么。
//                   gl 可以写成一个函数：第一次要用时才叫，交回 null = 现在没有（三维绘制返工工单第 21 刀，2026-12-17）。
//                   没有浏览器时的那一份 = ./headless-inject.ts；本文件不许引用它，也不许引用 soft-gl2-port、brush（引用了就跟进每个嵌入方的包）
// 栅格域（懒建，一份画一套）：GlRoom + RasterService（一次性算像素、落层）+ RenderTree（合成一帧，记着哪里脏了；
//   宿主第一次叫 compositeFrame 才建）。三样共用一个 GlRoom，和 shell/gl-board.ts 同一种装法：一份画在显卡上只有一套图块。
//   给宿主（把画嵌进自己画面里的程序）的几个方法在「宿主面」那一段（2026-12-17，三维绘制返工工单第 21 刀）。
// 合成面（mergedimage/exportImage/mergeDown）走 doc-render 全局接缝（setDocCompositorBytes）——
// per-tenant 合成注入 + GPU tile arena 归 Port 记账排 C7 后棒（handoff §1 C7 行）。

import { History } from "./workpiece/history.ts";
import { HostedSteps, type StepHost } from "./workpiece/hosted-steps.ts";
import type { WriteToken } from "./workpiece/workpiece.ts";
import { getFilterKernel } from "./filters/index.ts";
import type { FilterKernel, FilterParams } from "./filters/kernel.ts";
import { PaintingWorkpiece, leavesOf, releaseShared, type PaintingData, type PaintingDataNode } from "./workpiece/painting-workpiece.ts";
import { LayerPngs } from "./workpiece/frozen-painting.ts";
import { PaintingView, findViewNodeById, type ViewLeaf } from "./workpiece/painting-view.ts";
import type { PerspHost } from "./workpiece/persp-component.ts";
import { LayersFace } from "./layers-face.ts";
import { StrokeSession, type StampCollect, type StrokeSessionDeps } from "./stroke-session.ts";
import type { BrushEngine } from "./brush.ts";   // 只当类型：引擎由外面递（inject.brush）
import type { ResolvedBrush } from "../common/resolved-brush.ts";
import { resolveSmooth } from "../common/smooth-defaults.ts";
import { GlRoom, poolCapacityForBudget } from "./gl/gl-room.ts";
import { RasterService } from "./gl/raster-service.ts";
import { RenderTree } from "./gl/render-tree.ts";
import type { HostOverlayInput } from "./gl/gl-room.ts";
import type { DocNode } from "./gl/gl-doc-bridge.ts";
import { RegionStroke } from "./gl/region-stroke.ts";
import type { LayerPixels } from "./tiles/tile-layer.ts";
import { TILE_SIZE } from "../common/tile-geometry.ts";
import type { Gl2Port, PooledFBO, ExternalTexture } from "../common/gl2-port.ts";
import { renderNodesToBytes, type DocCompositorBytesFn } from "./doc-render.ts";
import { encodeDocToOra, decodeOraToPainting, paintingDataToEncodeDoc, type DecodedPainting } from "./ora.ts";
import { FORMAT, judge, FormatTooNewError } from "./format/migrate.ts";   // 格式版本纪律：ora 的 major 比本版新 → open 拒开
import { encodePngFromBytes, decodePngToBytes, type RgbaPlane } from "./png-codec.ts";
import { isGroupNode, isUnreadableNode, type TreeNode } from "./workpiece/layer-tree.ts";
import { backgroundRgba, shownBackgroundColor, type PaintingBackground } from "../common/painting-background.ts";
import type {
  WeebPaintBackendInterface, BackendLayerNode, BackendUnreadableNode, BackendDocInfo, BackendChangeEvent,
  BackendOpResult, BackendAddResult, BackendExplodeResult, BackendPixels, BackendMergeDownRefusal, BackendExplodePart, ResolvedBrushSnapshot, StrokeId, FilterSessionId,
} from "./weebpaint-backend-interface.ts";

const UNDO_QUOTA_BYTES = 128 * 1024 * 1024;   // app.ts 同款配额
const MAX_SIDE = 8192;   // 画布一边最多多少像素（宿主没递 maxSide 时）

/** 图是宿主画好的，档口不用引擎（layerLand）。 */
const NO_ENGINE = { extendStroke() {}, endStroke() { return null; }, cancelStroke() {}, flushDirty() { return null; } };
/** 整张画布的直值 RGBA 字节。 */
type BackendPixelsPlane = NonNullable<ReturnType<DocCompositorBytesFn>>;

/** 壳侧编排钩子（进程内壳专用；headless 缺省 no-op。MCP/embedding 面走 onChange 事件——
 *  序列化墙那侧不存在这组细粒度钩子，它们是浏览器壳「同步刷新面板/画面」的过渡协作面）。 */
export interface BackendShellHooks {
  /** 栈形状变化（push/undo/redo/clear/evict）。壳接 wp:histchange 派发。 */
  onHistChange?: (canUndo: boolean, canRedo: boolean) => void;
  /** 某步被应用（undo/redo，按 step entries 逐组件报）。壳接面板/画面刷新。 */
  onApplied?: (info: { kind: string; dir: "undo" | "redo" }) => void;
  /** 不可恢复失败（栈已被弃）。壳接 error banner + 全量重绘；headless 经 onChange 广播。 */
  onUnrecoverable?: (e: unknown) => void;
  /** LayersFace statuses hint（undo/redo 状态栏文案；非权威附注）。 */
  status?: (msg: string) => void;
  /** 写门的否决口（2026-11-08）：返回原因 = 此刻不许改这幅画（锁着）。壳接 edit-lock；headless / MCP 不传 = 不拦。 */
  writeGate?: (label?: string) => string | null;
}

/** 画画的二维笔（strokeBegin 那一组用）：怎么新建一个引擎；笔的快照没写的字段用什么。 */
export interface BackendBrush {
  createEngine(): BrushEngine;
  defaults: ResolvedBrush;
}

export interface BackendInject {
  appVersion?: string;
  jpgEncoder?: (plane: RgbaPlane) => Promise<Uint8Array>;
  imageDecoder?: (bytes: Uint8Array) => Promise<RgbaPlane>;
  /** 栅格域 Port（C8 档口）：stroke 档的 bake/merge 走它。没有缺省：要栅格而没递 = 抛（2026-12-17）。
   *  headless / MCP / 测试递 headless-inject.ts 的软件那一份；壳 / embedding 递 BrowserGl2Port 共享真 GPU。
   *  写成函数 = 第一次要用时才叫（宿主的显卡画面可能比画晚有）；交回 null = 现在没有，下次要用时再问。 */
  gl?: Gl2Port | (() => Gl2Port | null);
  /** 画画的二维笔。没有缺省：strokeBegin 而没递 = 抛（2026-12-17）。不用画画的笔的宿主不递，包里就不带它。 */
  brush?: BackendBrush;
  /** desk persp 配置读写口（壳接 workbench-state；缺省内存 host——headless/测试）。 */
  persp?: PerspHost;
  /** per-tenant 合成注入（C7）：本 backend 的 merged 合成面（encodeOra/exportImage/mergeDown）。
   *  缺省回落 doc-render 全局接缝（壳单租户期语义不变）；多 backend 并存各持己面不串。 */
  compositorBytes?: DocCompositorBytesFn;
  hooks?: BackendShellHooks;
  /** 给了 = 封好的步交给宿主的撤销栈去存（贴图主线 0-2：三维把画画和建模接成一条撤销线）——宿主走到哪一步调 `history.flip(step)`；
   *  这时 undo / redo / canUndo 抛（归宿主管），onHistChange 不发。不给 = 和以前一模一样（内核自带的栈）。 */
  stepHost?: StepHost;
  /** 最多几个图层，由宿主定。不给 = 照内存预算算（PaintingView.maxLayers）。 */
  maxLayers?: number;
  /** 画布一边最多多少像素（crop 查它），由宿主定。不给 = 8192。 */
  maxSide?: number;
}

/** 宿主盖在一个图层上的一张图（compositeFrame 合成时盖上、layerLand 落进图层；两处是同一种叠法）。 */
export interface BackendCover {
  layerId: number;
  /** 和画布一样大，预乘 RGBA，第 0 行 = 画布第 0 行。归宿主：这里只读，不归还、不删。 */
  tex: PooledFBO | ExternalTexture;
  /** 有东西的范围（画布像素）：外面是透明的。伸出画布的那一截不算。 */
  rect: { x: number; y: number; w: number; h: number };
  /** true = 照这张图的 alpha 擦；false = 正常叠上去。锁定不透明度、选区照图层和这份画现在的。 */
  erase: boolean;
}

/** 整块算的滤镜（kernel 没写 perPixel）在档口里留的东西。 */
interface FilterWhole {
  bx: number; by: number; bw: number; bh: number;
  src: Uint8ClampedArray;          // begin 冻结源（bake 永远从它算——重算不累积）
  out: Uint8ClampedArray;          // 当前预览字节（commit 落层的最终结果）
  mask: Uint8Array | null;         // begin 时物化的选区 gray8（<128 = passthrough）
}

/** 编成 .ora 时跟着写进去的别家的东西（encodeOra、encodeFrozen）。 */
export interface BackendEncodeOpts {
  editorSidecar?: object | Uint8Array;
  referenceFiles?: { path: string; bytes: Uint8Array }[];
  timelapse?: { json: string; mp4: Uint8Array } | null;
  extraEntries?: { path: string; bytes: Uint8Array }[];
  /** 合成面缺席（没有 GL、也没注入软合成）时写全透明的占位合成图；不写这一项 = 抛（见 ora.ts EncodeOpts）。 */
  whenNoMergedImage?: "write-transparent-placeholder";
}

/** 一份画拷出来的样子（frozen()）：画之后怎么改、放没放掉都不影响它。只读。
 *  像素不拷，拿着图块（三维绘制返工工单第 25 刀，2026-12-17）：拿着的人用完 release()，漏了 = 图块一直占着。
 *  合成图不在里面：谁要编谁当场合成（mergedImage()，交给 encodeFrozen）。 */
export class BackendFrozen {
  /** 图层、像素、背景。拿它再建一份画 = WeebPaintBackend.fromFrozen。 */
  readonly data: PaintingData;
  /** 每个图层上次编好的 PNG：编这一份时用它、也往里记。 */
  readonly pngs: LayerPngs;
  private _holders = 1;
  constructor(data: PaintingData, pngs: LayerPngs) { this.data = data; this.pngs = pngs; }
  /** 多一个人拿着同一份；各自 release。 */
  hold(): this { if (this._holders <= 0) throw new Error("BackendFrozen: hold after release"); this._holders++; return this; }
  release(): void {
    if (this._holders <= 0) throw new Error("BackendFrozen: released twice");
    if (--this._holders === 0) releaseShared(this.data);
  }
}

export interface BackendOpenResult {
  backend: WeebPaintBackend;
  /** open 解出的壳 sidecar（backend 不解释，原样交壳）。整份递回 encodeOra 的同名字段 = 无损往返（MCP 存盘就这么做）。 */
  sidecar: {
    editorState?: unknown; legacyState?: unknown; referenceFiles: { path: string; bytes: Uint8Array }[]; wroteWith: string | null;
    /** desk / 录像 / `.weebpaint/` 下不认识的 entry 的原字节（格式版本纪律：读不懂的也原样带回）。 */
    editorStateBytes?: Uint8Array; timelapse?: { json: string; mp4: Uint8Array } | null; extraEntries?: { path: string; bytes: Uint8Array }[];
  };
}

// ---- 魔数嗅探（open 路由归 backend）----
function sniffFormat(u8: Uint8Array): "ora-zip" | "psd" | "png" | "image" {
  if (u8.length >= 2 && u8[0] === 0x50 && u8[1] === 0x4b) return "ora-zip";                  // "PK"
  if (u8.length >= 4 && u8[0] === 0x38 && u8[1] === 0x42 && u8[2] === 0x50 && u8[3] === 0x53) return "psd";   // "8BPS"
  if (u8.length >= 4 && u8[0] === 0x89 && u8[1] === 0x50 && u8[2] === 0x4e && u8[3] === 0x47) return "png";
  return "image";   // jpg/webp/… → 注入解码器
}

/** 新建的画的背景：显示、白色（ORA 4 工单第一节；user 12-13 同意的模型）。读进来的画照文件，不用这个。 */
export const NEW_PAINTING_BACKGROUND: PaintingBackground = Object.freeze({ color: "#ffffff", visible: true });

function blankData(meta: { width: number; height: number }): PaintingData {
  return {
    width: meta.width, height: meta.height, xres: "72", yres: "72",   // 新建的画写 72
    background: NEW_PAINTING_BACKGROUND,
    activeId: 1, referenceLayerId: null,
    nodes: [{ id: 1, name: "Layer 1", visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels: null }],
  };
}

function singleImageData(plane: RgbaPlane): PaintingData {
  return {
    width: plane.w, height: plane.h, xres: "72", yres: "72",   // 从一张图新建的画写 72
    background: NEW_PAINTING_BACKGROUND,   // 从一张图新建的画同样（图在那一层里）
    activeId: 1, referenceLayerId: null,
    nodes: [{
      id: 1, name: "Layer 1", visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false,
      pixels: { rect: { x: 0, y: 0, w: plane.w, h: plane.h }, bytes: plane.data },
    }],
  };
}

export class WeebPaintBackend implements WeebPaintBackendInterface {
  private _history: History;
  private _wp2: PaintingWorkpiece;
  private _view: PaintingView;
  private _layers: LayersFace;
  private _inject: BackendInject;
  private _compositor: DocCompositorBytesFn;
  private _hostedSteps: HostedSteps | null;
  private _disposed = false;
  /** 每个图层上次编好的 PNG：没动过的图层存的时候不重编。 */
  private _pngs = new LayerPngs();
  private _listeners = new Set<(ev: BackendChangeEvent) => void>();
  // ---- 栅格域（C8 档口）：懒建——纯结构/codec 用途的 backend 不付 GL/软 arena 钱 ----
  private _room: GlRoom | null = null;
  private _raster: RasterService | null = null;
  private _tree: RenderTree | null = null;
  private _unInvalidated: (() => void) | null = null;   // 摘掉挂在显卡接口上的「画面丢了又恢复」
  // ---- stroke 档口状态（单令牌墙：同时最多一个 open stroke）----
  private _stroke: {
    id: StrokeId; session: StrokeSession; engine: BrushEngine;
    settings: ResolvedBrush; mode: string;
    smooth: { tau?: number; deadzone?: number; tailBow?: number };
    begun: boolean;   // 引擎 beginStroke 迟到首点（strokeBegin 无坐标，首个 append 点才 begin）
  } | null = null;
  private _strokeSeq = 0;
  // ---- filter 档口状态（参数重算事务；与 stroke 同一面单令牌墙——同时最多一个 open transaction）----
  private _filter: {
    id: FilterSessionId; kernel: FilterKernel; leaf: ViewLeaf; token: WriteToken;
    params: FilterParams;
    touched: boolean;                // setParams 叫过没有（没叫过 = commit 什么都不做）
    whole: FilterWhole | null;       // 整块算的滤镜才有；perPixel 的 = null（commit 时一个图块一个图块地算）
  } | null = null;
  private _filterSeq = 0;
  private _histRev = 0;   // History onChange 计数（strokeEnd/filterCommit 判「真落了一步」用；no-op 不 push 不动它）

  /** 进程内协作面（壳迁移期/测试直取引擎；embedding/MCP 只走接口方法——序列化墙那侧不存在这些）。 */
  get wp2(): PaintingWorkpiece { return this._wp2; }
  get view(): PaintingView { return this._view; }
  get layersFace(): LayersFace { return this._layers; }
  get history(): History { return this._history; }
  /** 步归宿主管时（给了 stepHost）封好的步的那一份账；不是 = null。宿主翻步、插件 HostedSubsteps 认账都用这一份，不另建。 */
  get hostedSteps(): HostedSteps | null { return this._hostedSteps; }

  private constructor(data: PaintingData, inject: BackendInject) {
    this._inject = inject;
    this._compositor = inject.compositorBytes ?? renderNodesToBytes;
    const hooks = inject.hooks;
    // 步归宿主管（0-2）：「真落了一步」照样从步的变化数（strokeEnd / filterCommit 要）；能不能撤销归宿主，不发 onHistChange
    this._hostedSteps = inject.stepHost ? new HostedSteps(inject.stepHost, { onChange: () => { this._histRev++; this._emit(); } }) : null;
    this._history = new History({
      maxQuotaBytes: UNDO_QUOTA_BYTES,
      // 不可恢复协议：壳钩子接 error banner + 全量重绘；栈已重置这一事实同时经 onChange 广播。
      onUnrecoverable: (e) => { hooks?.onUnrecoverable?.(e); this._emit(); },
      onChange: () => { this._histRev++; hooks?.onHistChange?.(this._history.canUndo(), this._history.canRedo()); this._emit(); },
      onApplied: (info) => { hooks?.onApplied?.(info); },   // 屏显刷新是壳的事（headless 无耗）
      ...(this._hostedSteps ? { hosted: this._hostedSteps } : {}),
    });
    // born 出生形：1×1 脚手架树——仅存在于本构造函数内（load 立即换根），外界不可观测。
    this._wp2 = new PaintingWorkpiece({
      undo: this._history.steps,
      tree: { width: 1, height: 1, maxLeaves: (): number => inject.maxLayers ?? this._view.maxLayers },
      persp: inject.persp,
    });
    if (hooks?.writeGate) this._wp2.writeGate = (label) => hooks.writeGate!(label);   // 2026-11-08：锁着的画不开写令牌（壳注入）
    this._view = new PaintingView(this._wp2);
    this._history.attach(this._wp2);
    this._layers = new LayersFace({ history: this._history, tree: this._wp2.layerTree!, tiles: this._wp2.layerTiles, port: this._view, status: hooks?.status, compositorBytes: inject.compositorBytes, background: this._wp2.background });
    this._wp2.load(data);   // 令牌灌入 + 清栈 + markSaved（born-loaded 达成）
    this._wp2.onChange(() => this._emit());
  }

  // ── 静态工厂（路由归 backend）──

  static blank(meta: { width: number; height: number }, inject: BackendInject = {}): WeebPaintBackend {
    return new WeebPaintBackend(blankData(meta), inject);
  }

  /** 照一份现成的画的数据建（宿主自己解好的、从另一份画拷出来的）。data 照原样装载：没写背景 = 没有背景，不补白。 */
  static fromData(data: PaintingData, inject: BackendInject = {}): WeebPaintBackend {
    return new WeebPaintBackend(data, inject);
  }

  /** 照拷出来的一份建：图块直接共用（谁先改谁那一块才另开），编好的 PNG 也带过来。frozen 照旧归叫的人放。 */
  static fromFrozen(frozen: BackendFrozen, inject: BackendInject = {}): WeebPaintBackend {
    const be = new WeebPaintBackend(frozen.data, inject);
    be._pngs = frozen.pngs.copy();
    return be;
  }

  /** 魔数嗅探：zip→ora、8BPS→psd（后棒）、png→UPNG 单图成层、其余→注入解码器单图成层。
   *  opts.only = "ora"：宿主已经知道这些字节该是一份 .ora，不是 = 抛，不当成一张图打开（三维绘制返工工单第 24 刀，2026-12-17）。 */
  static async open(bytes: Uint8Array, inject: BackendInject = {}, opts: { only?: "ora" } = {}): Promise<BackendOpenResult> {
    const fmt = sniffFormat(bytes);
    if (opts.only === "ora" && fmt !== "ora-zip") throw new Error("WeebPaintBackend.open: these bytes are not an .ora (no zip signature)");
    if (fmt === "ora-zip") {
      const dec: DecodedPainting = await decodeOraToPainting(new Blob([bytes as unknown as BlobPart]));
      // 格式版本纪律：ora 的 major 比本版新 = 图层结构可能读错 → 拒开（无头没有「只读」这种态；壳层是整张只读，见 session-state）。
      if (judge("ora", dec._formatStamp) === "too-new") throw new FormatTooNewError("ora", dec._formatStamp, FORMAT.ora);
      const backend = new WeebPaintBackend(dec.data, inject);
      return {
        backend,
        sidecar: {
          editorState: dec._editorState, legacyState: dec._weebpaintState,
          referenceFiles: [...dec._referenceFiles].map(([path, bytes]) => ({ path, bytes })),
          wroteWith: dec._wroteWith,
          editorStateBytes: dec._editorStateBytes,
          timelapse: dec._timelapseJson != null ? { json: dec._timelapseJson, mp4: dec._timelapseMp4 ?? new Uint8Array(0) } : null,
          extraEntries: [...dec._extraEntries].map(([path, bytes]) => ({ path, bytes })),
        },
      };
    }
    if (fmt === "psd") {
      // C7 后棒实勘：全仓不存在 psd 解码器——psd 是**只写格式**（导出 = backend/psd.ts encodeDocToPsd，
      // exporters 懒加载）。open 对 8BPS 响亮失败是终态，不是待接的路由（要导入 psd = 新功能，另立项）。
      throw new Error("WeebPaintBackend.open: no psd decoder (psd is write-only) — re-save as .ora/.png and import that");
    }
    const plane = fmt === "png"
      ? await decodePngToBytes(bytes)
      : await (inject.imageDecoder ?? (() => { throw new Error("WeebPaintBackend.open: non-png bitmaps need an injected imageDecoder"); }))(bytes);
    const backend = new WeebPaintBackend(singleImageData(plane), inject);
    return { backend, sidecar: { referenceFiles: [], wroteWith: null } };
  }

  // ── 生命周期 ──

  get disposed(): boolean { return this._disposed; }

  dispose(): void {
    if (this._disposed) return;
    this._disposed = true;
    // interrupt=cancel 家规：open stroke/filter → 先取消（令牌收口、无痕）再释放。
    if (this._stroke) { const st = this._stroke; this._stroke = null; st.session.cancel(); }
    if (this._filter) { const fs = this._filter; this._filter = null; fs.token.cancel(); }
    // 栅格域退租（C8 ⑥）：room.dispose 释放 arena/IndexTexture/pseudo 纹理——注入共享 Port 时
    // Port.arenaStats 同步减（真 GPU 显式 free；SoftGl2 弃引用交 GC）。懒建未发生 = 本就零持有。
    this._unInvalidated?.(); this._unInvalidated = null;
    if (this._tree) { this._tree.dispose(); this._tree = null; }   // 树先、房间后（同 GLBoard.dispose）
    if (this._room) { this._room.dispose(); this._room = null; this._raster = null; }
    // 换 1×1 空根释放当前 doc 全部 tileset → 清栈释放 undo 持有 → 观察者退租。
    this._wp2.load(blankData({ width: 1, height: 1 }));
    this._history.clear();
    this._wp2.layerTiles.dispose();
    this._listeners.clear();
  }

  private _guard(): void {
    if (this._disposed) throw new Error("WeebPaintBackend: disposed (switching artwork = discard and rebuild)");
  }

  // ── 字节面 ──

  async encodeOra(opts: BackendEncodeOpts = {}): Promise<Uint8Array> {
    this._guard();
    // merged 合成（mergedimage/缩略图）：合成面可用则渲（per-tenant 注入，缺省全局接缝）；合成面缺席 →
    // null → 编码器抛，除非调用方明写 whenNoMergedImage（透明占位；层数据完整，mergedimage 只是预览件）。
    //   背景显示着 = 最底下垫背景色，合成图不透明（和显示、导出图同一张图）；不显示 = 保留 alpha。
    const frozen = this.frozen();
    try { return await WeebPaintBackend.encodeFrozen(frozen, { ...opts, merged: () => this.mergedImage(), wroteWith: this._inject.appVersion ?? "" }); }
    finally { frozen.release(); }
  }

  /** 拷出这份画现在的样子（像素共用图块，不拷）。宿主要先把画放掉、以后再编，或者抄一份出去时用。用完 release()。
   *  apart = 给另一份画用：编好的 PNG 各记各的。 */
  frozen(opts: { apart?: boolean } = {}): BackendFrozen {
    this._guard();
    return new BackendFrozen(this._wp2.exportShared(), opts.apart ? this._pngs.copy() : this._pngs);
  }

  /** 现在合成好的整张（直值 RGBA；背景显示着 = 垫着背景）。合成面缺席（没有显卡接口、画面丢着）= null。 */
  mergedImage(): BackendPixelsPlane | null {
    this._guard();
    return this._compositor(this._view.layers, this._view.width, this._view.height, shownBackgroundColor(this._view.background));
  }

  /** 拷出来的一份合成好的整张，画已经不在手上时用：临时建一份（图块共用）、合成、放掉。和当时那份画的 mergedImage() 逐字节一样。画面丢着 = null。 */
  static mergedImageOf(frozen: BackendFrozen, gl: Gl2Port): BackendPixelsPlane | null {
    const be: WeebPaintBackend = WeebPaintBackend.fromFrozen(frozen, { gl, compositorBytes: (nodes, w, h, background, rect) => be.compositeToBytes(nodes, w, h, background, rect) });
    try { return be.mergedImage(); } finally { be.dispose(); }
  }

  /** 把拷出来的一份编成 .ora；画已经放掉了也行。encodeOra 就是「拷出来、编」，走的是这同一个。
   *  没动过的图层用上次编好的 PNG；要编的一层一层摊开，编完就放。编的时候自己拿着 frozen，叫完就可以 release。
   *  merged = 同一刻合成好的整张；写成函数 = 叫这里的那一下当场叫一次，编完预览图就放掉。
   *  wroteWith = 写进文件的「谁写的」；warn = 编码器有话说时往哪说。 */
  static async encodeFrozen(frozen: BackendFrozen, opts: BackendEncodeOpts & { merged: BackendPixelsPlane | null | (() => BackendPixelsPlane | null); wroteWith: string; warn?: (msg: string) => void }): Promise<Uint8Array> {
    frozen.hold();
    try {
      const bytes = await WeebPaintBackend._encode(frozen, opts);
      frozen.pngs.keepOnly(new Set([...leavesOf(frozen.data.nodes)].map((n) => n.id!)));
      return bytes;
    } finally { frozen.release(); }
  }
  private static async _encode(frozen: BackendFrozen, opts: Parameters<typeof WeebPaintBackend.encodeFrozen>[1]): Promise<Uint8Array> {
    const blob = await encodeDocToOra(paintingDataToEncodeDoc(frozen.data, frozen.pngs), {
      wroteWith: opts.wroteWith, warn: opts.warn,
      mergedBytes: opts.merged,
      whenNoMergedImage: opts.whenNoMergedImage,
      desk: opts.editorSidecar,
      referenceFiles: opts.referenceFiles ? new Map(opts.referenceFiles.map((f) => [f.path, f.bytes])) : undefined,
      timelapse: opts.timelapse,
      extraEntries: opts.extraEntries ? new Map(opts.extraEntries.map((f) => [f.path, f.bytes])) : undefined,
    }) as Blob;
    return new Uint8Array(await blob.arrayBuffer());
  }

  async exportImage(fmt: "png" | "jpg"): Promise<Uint8Array> {
    this._guard();
    const merged = this.mergedImage();
    if (!merged) throw new Error("exportImage: no compositor available (no GL/soft inject) — failing loudly, no placeholder output");
    if (fmt === "png") return encodePngFromBytes(merged.data, merged.w, merged.h);
    const enc = this._inject.jpgEncoder;
    if (!enc) throw new Error("exportImage: jpg needs an injected jpgEncoder (shell canvas domain)");
    return enc(merged);
  }

  // ── 读面 ──

  docInfo(): BackendDocInfo {
    this._guard();
    let leaves = 0;
    this._wp2.layerTree!.eachLeaf(() => leaves++);
    return {
      width: this._view.width, height: this._view.height,
      activeId: this._view.activeId, referenceLayerId: this._view.referenceLayerId,
      layerCount: leaves,
    };
  }

  layerTree(): BackendLayerNode[] {
    this._guard();
    // 读不了的节点不在这张表里（这张表 = 这一版读得了的图层和组）；要看它们走 unreadableNodes()。
    const walk = (ns: readonly TreeNode[]): BackendLayerNode[] => ns.flatMap((n): BackendLayerNode[] => isUnreadableNode(n) ? []
      : isGroupNode(n)
      ? [{ id: n.id, guid: n.guid, name: n.name, visible: n.visible, opacity: n.opacity, mode: n.mode, clippingMask: n.clippingMask, children: walk(n.children) }]
      : [{ id: n.id, guid: n.guid, name: n.name, visible: n.visible, opacity: n.opacity, mode: n.mode, clippingMask: n.clippingMask, lockAlpha: n.lockAlpha }]);
    return walk(this._wp2.layerTree!.view().nodes);
  }

  unreadableNodes(): BackendUnreadableNode[] {
    this._guard();
    const out: BackendUnreadableNode[] = [];
    const walk = (ns: readonly TreeNode[], parentId: number | null): void => ns.forEach((n, index) => {
      if (isUnreadableNode(n)) out.push({ id: n.id, guid: n.guid, parentId, index, why: n.unreadable.why, tag: n.unreadable.tag, name: n.unreadable.name, fileBytes: n.unreadable.files.reduce((s, f) => s + f.bytes.byteLength, 0) });
      else if (isGroupNode(n)) walk(n.children, n.id);
    });
    walk(this._wp2.layerTree!.view().nodes, null);
    return out;
  }

  nodeIdByGuid(guid: string): number | null { this._guard(); return this._layers.idByGuid(guid); }

  background(): PaintingBackground { this._guard(); return this._view.background; }

  isDirty(): boolean { this._guard(); return this._wp2.isDirty(); }
  markSaved(): void { this._guard(); this._wp2.markSaved(); }

  // ── 层结构 verbs（LayersFace 穿接口衣：ViewLeaf → id 投影，其余原样）──

  layerAdd(name?: string, at?: "top"): BackendAddResult {
    this._guard();
    const r = at === "top" ? this._layers.addLayerTop(name) : this._layers.addLayer(name);
    return r.ok ? { ok: true, id: r.layer.id } : { ok: false, msg: r.msg };
  }
  layerAddWithPixels(pixels: BackendPixels, name?: string, at?: "top"): BackendAddResult {
    this._guard();
    const r = this._layers.addLayerWithPixels(name, pixels, at);
    return r.ok ? { ok: true, id: r.layer.id } : { ok: false, msg: r.msg };
  }
  layerDuplicate(id: number): BackendAddResult {
    this._guard();
    const r = this._layers.duplicateNode(id);   // 叶或组皆可（组=递归深拷）
    return r.ok ? { ok: true, id: r.layer.id } : { ok: false, msg: r.msg };
  }
  layerRemove(id: number): BackendOpResult { this._guard(); return this._layers.removeLayer(id, ""); }
  unreadableRemove(id: number): BackendOpResult { this._guard(); return this._layers.removeUnreadable(id); }
  layerMove(id: number, delta: number): BackendOpResult { this._guard(); return this._layers.moveLayer(id, delta); }
  layerMergeDown(id: number): BackendOpResult { this._guard(); return this._layers.mergeDown(id); }
  layerMergeDownRefusal(id: number): BackendMergeDownRefusal | null { this._guard(); return this._layers.mergeDownRefusal(id); }
  layerStampAll(name: string): BackendAddResult {
    this._guard();
    const r = this._layers.stampAll(name);
    return r.ok ? { ok: true, id: r.layer.id } : { ok: false, msg: r.msg };
  }
  layerMoveTo(id: number, parentId: number | null, index: number): BackendOpResult { this._guard(); return this._layers.moveNodeTo(id, parentId, index); }
  groupAdd(name?: string): BackendAddResult {
    this._guard();
    const r = this._layers.addGroup(name);
    return r.ok ? { ok: true, id: r.groupId! } : { ok: false, msg: r.msg };
  }
  groupUngroup(id: number): BackendOpResult { this._guard(); return this._layers.ungroup(id, {}); }
  groupRemove(id: number): BackendOpResult { this._guard(); return this._layers.deleteGroup(id, {}); }
  groupMoveInto(id: number, groupId: number): BackendOpResult { this._guard(); return this._layers.moveIntoGroup(id, groupId, {}); }
  groupMoveOut(id: number): BackendOpResult { this._guard(); return this._layers.moveOutOfGroup(id, {}); }
  groupCollapse(id: number): BackendAddResult {
    this._guard();
    const r = this._layers.collapseGroup(id);
    return r.ok ? { ok: true, id: r.layer.id } : { ok: false, msg: r.msg };
  }
  layerExplode(id: number, parts: readonly BackendExplodePart[], rect: BackendPixels["rect"]): BackendExplodeResult {
    this._guard();
    return this._layers.explodeLayer(id, parts, rect, {});
  }
  layerSetProp(id: number, prop: "name" | "visible" | "opacity" | "mode" | "clippingMask" | "lockAlpha", value: string | number | boolean): BackendOpResult {
    this._guard();
    return this._layers.setLayerProp(id, prop, value);
  }
  layerSetActive(id: number): boolean { this._guard(); return this._layers.setActive(id); }
  layerClear(id: number): BackendOpResult { this._guard(); return this._layers.clearLayer(id); }
  setReferenceLayer(id: number | null): BackendOpResult { this._guard(); return this._layers.setReferenceLayer(id); }
  backgroundSetColor(color: string): BackendOpResult { this._guard(); this._txGuard("backgroundSetColor"); return this._layers.setBackgroundColor(color); }
  backgroundSetVisible(visible: boolean): BackendOpResult { this._guard(); this._txGuard("backgroundSetVisible"); return this._layers.setBackgroundVisible(visible); }

  // ── doc 几何 verbs（C8：MCP 验收点名 crop；doc-ops runDocTransform 的 headless 同构——
  //    同一批 substrate verbs（resizeAllLeaves exchange/树 setTreeProp/选区 pre-applied/persp remap），
  //    UI 随行（viewport shift/fitToScreen/尺寸标签）是壳的 step.hint，headless 不存在）──

  crop(x: number, y: number, w: number, h: number): BackendOpResult {
    this._guard();
    this._txGuard("crop");
    const maxSide = this._inject.maxSide ?? MAX_SIDE;
    const cx = Math.round(x), cy = Math.round(y), cw = Math.round(w), ch = Math.round(h);
    if (!Number.isFinite(cx) || !Number.isFinite(cy) || cw < 1 || ch < 1 || cw > maxSide || ch > maxSide) {
      return { ok: false, msg: `crop: invalid rect (w/h must be within 1..${maxSide}, got ${w}x${h})` };
    }
    const res = this._history.withPoint("docTransform", {}, () => {
      this._wp2.layerTiles.resizeAllLeaves((_id, lp) => lp.cropped(cx, cy, cw, ch));
      const tree = this._wp2.layerTree!;
      if (cw !== this._view.width) tree.setTreeProp("width", cw);
      if (ch !== this._view.height) tree.setTreeProp("height", ch);
      const oldSel = this._view.selection;
      if (oldSel) {
        const mapped = oldSel.croppedTo(cx, cy, cw, ch);
        if (mapped !== oldSel) {
          this._view.selection = mapped;                // pre-applied：before 所有权交组件 record
          this._wp2.selection.commitPreApplied(oldSel);
        }
      }
      this._wp2.persp.remapForDocTransform((p) => ({ x: p.x - cx, y: p.y - cy }));   // ADR-0006：VP 随裁剪平移
    });
    return res.ok ? { ok: true } : { ok: false, msg: res.msg };
  }

  // ── undo（open transaction 期间响亮拒绝——不能放行到 History：workpiece beforeApply 的 throw
  //    会被 History 当 swap 中途失败走不可恢复协议弃整栈，所以令牌墙必须在本门口挡）──

  private _txGuard(op: string): void {
    if (this._stroke) throw new Error(`${op}: open stroke in progress (single-token wall — strokeEnd/strokeCancel first)`);
    if (this._filter) throw new Error(`${op}: open filter in progress (single-token wall — filterCommit/filterCancel first)`);
  }

  undo(): boolean { this._guard(); this._txGuard("undo"); return this._history.undo(); }
  redo(): boolean { this._guard(); this._txGuard("redo"); return this._history.redo(); }
  canUndo(): boolean { this._guard(); return this._history.canUndo(); }
  canRedo(): boolean { this._guard(); return this._history.canRedo(); }

  // ── 多步事务档口 · stroke 档（C8 接通：StrokeSession 进程内升格，栅格域 = inject.gl，笔 = inject.brush）──

  private _gl(): Gl2Port | null { const gl = this._inject.gl; return (typeof gl === "function" ? gl() : gl) ?? null; }
  private _requireGl(op: string): Gl2Port {
    const gl = this._gl();
    if (!gl) throw new Error(`${op}: no GL port injected — pass inject.gl (a BrowserGl2Port in a browser; headlessInject() from headless-inject.ts without one)`);
    return gl;
  }
  private _requireBrush(op: string): BackendBrush {
    const brush = this._inject.brush;
    if (!brush) throw new Error(`${op}: no brush injected — pass inject.brush (TWO_D_BRUSH or headlessInject() from headless-inject.ts)`);
    return brush;
  }

  // 栅格域懒建：预算与浏览器壳同款 256MB（软 arena 初始 64 slice 按需长，闲置 backend 零付费）。
  private _ensureRaster(): RasterService {
    if (!this._raster) {
      const gl = this._requireGl("raster");
      this._room = new GlRoom(gl, poolCapacityForBudget(256 * 1024 * 1024));
      this._raster = new RasterService(this._room);
      // 显卡画面丢了又恢复：图块都没了，下一次要用时从内存里的图块重建
      this._unInvalidated = gl.onInvalidated(() => { if (this._tree) this._tree.handleContextRestored(); else this._room?.handleContextRestored(); });
    }
    return this._raster;
  }

  // ── 宿主面：进程内、显卡上的几个口（三维绘制返工工单第 21 刀，2026-12-17）。给把画嵌进自己画面里的程序用：
  //    合成好的图留在显卡上交给它取样，它在显卡上算好的图直接盖上来、落进图层，都不摊成字节。不过序列化墙，所以不在 interface 文件里。
  //    没有显卡接口、或者画面正丢着：两个合成的交 null，落层交 ok: false。──

  private _hostRaster(): RasterService | null {
    const gl = this._gl();
    return gl && !gl.isLost ? this._ensureRaster() : null;
  }
  private _selMask(): HostOverlayInput["selMask"] {
    const m = this._view.selection?.bboxMask() ?? null;
    return m ? { data: m.data, ox: m.x, oy: m.y, ow: m.w, oh: m.h } : null;
  }
  /** 裁在画布里的范围（落层只读写画布里的像素）；整个在外面 = 宽或高是 0。 */
  private _onCanvas(r: BackendCover["rect"]): { bx: number; by: number; bw: number; bh: number } {
    const bx = Math.max(0, r.x), by = Math.max(0, r.y);
    return { bx, by, bw: Math.max(0, Math.min(this._view.width, r.x + r.w) - bx), bh: Math.max(0, Math.min(this._view.height, r.y + r.h) - by) };
  }

  /** 把这份画现在的样子合成成一张图，留在显卡上。covers = 盖在图层上的图，一个图层最多一张；图层不在了的那一张不盖。
   *  背景显示着 = 最底下垫它；不然没画的地方透明。交回的图归这里：下一次叫之前有效，宿主只许取样、读回，不归还、不改采样设置。
   *  改过画之后要先 compositeInvalidate()，不然可能交上一次的。 */
  compositeFrame(covers: readonly BackendCover[] = []): PooledFBO | null {
    this._guard();
    if (!this._hostRaster()) return null;
    this._tree ??= new RenderTree(this._room!);
    const overlays: HostOverlayInput[] = [], selMask = covers.length ? this._selMask() : null;
    for (const c of covers) {
      const leaf = findViewNodeById(this._view.layers, c.layerId);
      if (!leaf || leaf.isGroup) continue;
      overlays.push({ kind: "host", tex: c.tex, ...this._onCanvas(c.rect), layerId: c.layerId, opacity: 1, erase: c.erase, blendMode: "source-over", lockAlpha: !!(leaf as ViewLeaf).lockAlpha, selMask });
    }
    const bg = shownBackgroundColor(this._view.background);
    return this._tree.compositeFrame(this._view.layers as unknown as DocNode[], this._view.width, this._view.height, bg === null ? undefined : backgroundRgba(bg), [], overlays, [], null);
  }
  /** 画变过了（图层的像素、结构、设置、撤销）：下一次 compositeFrame 重新合成。 */
  compositeInvalidate(): void { this._guard(); this._tree?.markDirty(); }

  /** 把几个节点合成成字节（直值 RGBA，整张画布；给了 rect = 只有这一块）。签名就是注入里的 compositorBytes：宿主想让合并、导出用这份画自己的栅格，就把它递进去。 */
  compositeToBytes(nodes: readonly unknown[], docW: number, docH: number, background: string | null = null, rect?: Parameters<DocCompositorBytesFn>[4]): BackendPixelsPlane | null {
    this._guard();
    return this._hostRaster()?.compositeToBytes(nodes as DocNode[], docW, docH, [], [], background ? backgroundRgba(background) : undefined, rect) ?? null;
  }

  /** 把盖着的一张图落进它的图层：和 compositeFrame 盖着它时看到的同一种叠法，一次 = 一步。整个在画布外面 = 什么都不做。 */
  layerLand(cover: BackendCover): BackendOpResult {
    this._guard();
    this._txGuard("layerLand");
    const leaf = findViewNodeById(this._view.layers, cover.layerId);
    if (!leaf || leaf.isGroup) return { ok: false, msg: `layerLand: leaf missing or is a group (id=${cover.layerId})` };
    const box = this._onCanvas(cover.rect);
    if (box.bw <= 0 || box.bh <= 0) return { ok: true };
    const raster = this._hostRaster();
    if (!raster) return { ok: false, msg: "layerLand: no GL port, or its context is lost" };
    const layer = leaf as ViewLeaf;
    const deps: StrokeSessionDeps = {
      ...this._strokeSessionDeps(),
      setHostOverlays: () => {},   // 没有自己的屏：宿主自己合成
      commitHost: (ov) => raster.bakeStamps(layer.id, layer.pixels, ov, this._view.width, this._view.height, (px, x, y, w, h) => layer.applyRegionDiff(x, y, w, h, px)),
    };
    const session = new StrokeSession(deps, NO_ENGINE, [layer], { historyType: "stroke", finalize: true }, "host");
    try {
      session.setHostLayers([{ tex: cover.tex, ...box, layerId: layer.id, opacity: 1, erase: cover.erase, blendMode: "source-over" }]);
      session.end();   // 落不成 = 它自己取消令牌、抛
    } finally { session.cancel(); }   // 已经收口 = 空操作；交图那一下就抛了 = 令牌在这里取消
    return { ok: true };
  }

  // StrokeSession 的注入面（input.ts _strokeDeps 的 headless 化身）：屏显三口（commitStamps 走本
  // backend 的栅格域、invalidate/setShadows 无屏 no-op——brush/eraser 档口只用 overlay/livesync 宿）。
  private _strokeSessionDeps(): StrokeSessionDeps {
    return {
      begin: (label) => this._wp2.begin(label),
      tokenChanged: (layerId) => this._wp2.layerTiles.tokenChanged(layerId),
      tokenBeforeImage: (layerId) => this._wp2.layerTiles.tokenBeforeImage(layerId),
      getSelection: () => this._view.selection,
      commitStamps: (cs) => this._commitStamps(cs),
      invalidate: () => {},
      setShadows: () => {},
      // 2026-09-18 区域程序（手指 / 模糊 / 锐化）：headless 也真做——栅格域同一个 GlRoom（递的是 SoftGl2Port = CPU 孪生跑）。
      openRegion: (leaf, opts) => this._openRegion(leaf, opts),
      setRegions: () => {},   // 无屏：不挂 overlay
      commitRegion: (region) => this._commitRegion(region),
    };
  }

  private _regionLayers = new Map<RegionStroke, { id: number; pixels: LayerPixels; applyRegionDiff: (x: number, y: number, w: number, h: number, px: Uint8ClampedArray) => { tx: number; ty: number }[] }>();
  private _openRegion(leaf: { id: number; pixels: LayerPixels; lockAlpha?: boolean; applyRegionDiff: (x: number, y: number, w: number, h: number, px: Uint8ClampedArray) => { tx: number; ty: number }[] }, opts: { snapshot: boolean }): RegionStroke {
    this._ensureRaster();
    const sel = this._view.selection;
    const m = sel ? sel.bboxMask() : null;
    const region = new RegionStroke(this._room!, leaf.id, leaf.pixels, this._view.width, this._view.height,
      m ? { data: m.data, ox: m.x, oy: m.y, ow: m.w, oh: m.h } : null, { lockAlpha: !!leaf.lockAlpha, snapshot: !!opts.snapshot });
    this._regionLayers.set(region, leaf);
    return region;
  }
  // board.commitRegionStroke 的 headless 同构：W 当 overlay（replace）走 bakeStamps 写回链；没写过 = no-op（true）。
  private _commitRegion(region: RegionStroke): boolean {
    const leaf = this._regionLayers.get(region);
    this._regionLayers.delete(region);
    if (!leaf) return false;
    const ov = region.overlay();
    if (ov.bw <= 0 || ov.bh <= 0) return true;
    return this._ensureRaster().bakeStamps(leaf.id, leaf.pixels, ov, this._view.width, this._view.height,
      (px, x, y, w, h) => leaf.applyRegionDiff(x, y, w, h, px));
  }

  // board._overlayInputFrom + commitBrushStroke 的 headless 同构（SSoT 语义一字不动：
  // selection/lockAlpha/erase/blendMode/Π-outer opacity 全在 shader，bake = live 同一管线）。
  private _commitStamps(cs: StampCollect): boolean {
    const layer = cs.layer;
    const sel = this._view.selection;
    const m = sel ? sel.bboxMask() : null;
    return this._ensureRaster().bakeStamps(layer.id, layer.pixels, {
      stamps: cs.stamps, shape: cs.shape, bx: cs.bx, by: cs.by, bw: cs.bw, bh: cs.bh,
      layerId: layer.id, opacity: cs.opacity, erase: cs.mode === "erase", blendMode: cs.blendMode,
      lockAlpha: !!layer.lockAlpha,
      selMask: m ? { data: m.data, ox: m.x, oy: m.y, ow: m.w, oh: m.h } : null,
    }, this._view.width, this._view.height,
    (px, x, y, w, h) => layer.applyRegionDiff(x, y, w, h, px));
  }

  private _requireStroke(id: StrokeId) {
    const st = this._stroke;
    if (!st || st.id !== id) throw new Error(`stroke gate: no such open stroke (id=${id})`);
    return st;
  }

  strokeBegin(leafId: number, brush: ResolvedBrushSnapshot): StrokeId {
    this._guard();
    if (this._stroke) throw new Error("strokeBegin: a stroke is already open — End/Cancel first (single-token wall, loud reject, no queueing)");
    if (this._filter) throw new Error("strokeBegin: open filter in progress — filterCommit/filterCancel first (single-token wall)");
    const node = findViewNodeById(this._view.layers, leafId);
    if (!node || node.isGroup) throw new Error(`strokeBegin: leaf missing or is a group (id=${leafId})`);
    const layer = node as ViewLeaf;
    const twoD = this._requireBrush("strokeBegin");
    // 快照钉细（接口文件 §snapshot）：扁平 ResolvedBrush 字段 + 可选 mode；缺字段用递进来的笔自己的 defaults 兜底
    //（user mental model：console 设一下工具也能画——MCP 只传 {size,color} 也出完整可画的笔）。
    const settings = Object.freeze({ ...twoD.defaults, ...brush }) as ResolvedBrush;
    if (!settings.pixelMode) this._requireGl("strokeBegin");   // 落层要栅格：开令牌之前就说，不等到抬笔（像素笔直接写图层，用不到）
    const mode = (brush as { mode?: unknown }).mode === "erase" ? "erase" : "brush";
    // 平滑推导 = common/smooth-defaults.ts resolveSmooth（三维那边也调它）：常数吃出厂表（headless 无 prefs，
    // 决定论要求常数固定）；deadzone 单位 = doc px（无 viewport，scale = 1）。pixelMode 无平滑（同壳）。
    const smooth = settings.pixelMode ? {} : resolveSmooth(settings.streamline, settings.stabilization, 1);
    const engine = twoD.createEngine();
    // 预览宿（census §3.4）：buffered=overlay（headless 下即「无」——描边活在 smoother，零 substrate 写）；
    // pixelMode=livesync（stroke 档合法的令牌内真层写）。session 构造即 wp2.begin 开令牌（fail-loud）。
    const session = new StrokeSession(this._strokeSessionDeps(), engine, [layer],
      { historyType: "stroke", finalize: true }, settings.pixelMode ? "livesync" : "overlay");
    const id = ++this._strokeSeq;
    this._stroke = { id, session, engine, settings, mode, smooth, begun: false };
    return id;
  }

  strokeAppend(id: StrokeId, points: Float32Array): void {
    this._guard();
    const st = this._requireStroke(id);
    if (points.length % 4 !== 0) throw new Error("strokeAppend: points must be a stride-4 (x,y,p,t) sequence");
    for (let i = 0; i < points.length; i += 4) {
      const x = points[i], y = points[i + 1], p = points[i + 2], t = points[i + 3];
      const tt = Number.isFinite(t) ? t : null;
      if (!st.begun) {
        // 引擎 begin 迟到首点（strokeBegin 无坐标）；t = 事件钟起点锚（压感 LPF/平滑同一口钟，ADR-0009）。
        st.engine.beginStroke(st.session.targets[0], st.settings, x, y, p, st.mode, st.smooth, tt);
        st.begun = true;
      } else {
        st.session.extend(x, y, p, tt);
      }
    }
  }

  strokeEnd(id: StrokeId): boolean {
    this._guard();
    const st = this._requireStroke(id);
    this._stroke = null;
    const before = this._histRev;
    st.session.end();   // GPU/软 bake + 选区 finalize + 令牌 commit（S8 语义，StrokeSession SSoT）
    return this._histRev > before;   // no-op 笔画（collector 空）不 push → false
  }

  strokeCancel(id: StrokeId): void {
    this._guard();
    const st = this._requireStroke(id);
    this._stroke = null;
    st.session.cancel();   // 引擎丢状态 + 令牌 cancel（livesync 时 collector 倒序回滚），无痕
  }
  // ── 多步事务档口 · filter 档（C8 接通：filters-adjust surrogate 的 headless 升格——
  //    begin 冻结源 + 开令牌；setParams 纯函数从冻结源重 bake（不累积）；commit 落层一步；
  //    cancel 无痕（真层零写，预览全在 out buffer）。kernel 清单 = backend/filters/index.ts）
  // 两条路（2026-12-17，三维绘制返工工单第 20 刀）：
  //    kernel.perPixel = setParams 只记参数，commit 时一个图块一个图块地算、变了的当场写回，手上只有一个图块大的缓冲；
  //      alpha 是 0 的像素不碰（和选区的遮罩并在一起）：图层里空白的地方调完还是原样，不白占图块和撤销记录。
  //    别的（马赛克、网点、彩色玻璃）= 整块算，行为和以前一样；它们会改空白处的 alpha，所以「不碰空白」不管它们。──

  private _requireFilter(id: FilterSessionId) {
    const fs = this._filter;
    if (!fs || fs.id !== id) throw new Error(`filter gate: no such open filter session (id=${id})`);
    return fs;
  }

  filterBegin(leafId: number, filterId: string): FilterSessionId {
    this._guard();
    if (this._stroke) throw new Error("filterBegin: open stroke in progress — strokeEnd/strokeCancel first (single-token wall)");
    if (this._filter) throw new Error("filterBegin: a filter session is already open — Commit/Cancel first (single-token wall, loud reject, no queueing)");
    const kernel = getFilterKernel(filterId);   // 未注册 id → 响亮 throw
    const node = findViewNodeById(this._view.layers, leafId);
    if (!node || node.isGroup) throw new Error(`filterBegin: leaf missing or is a group (id=${leafId})`);
    const leaf = node as ViewLeaf;
    const bw = leaf.bboxW, bh = leaf.bboxH;
    if (bw <= 0 || bh <= 0) throw new Error(`filterBegin: layer has no pixels (id=${leafId}) — region filter is meaningless on an empty layer`);
    // begin 即开令牌（adjust surrogate 同语义：预览期真层零写，collector 空 → cancel 无痕）。
    const token = this._wp2.begin("adjust");
    let whole: FilterWhole | null = null;
    if (!kernel.perPixel) {
      const bx = leaf.bboxX, by = leaf.bboxY, src = leaf.pixels.getRegion(bx, by, bw, bh);
      whole = { bx, by, bw, bh, src, out: src.slice(), mask: this._view.selection?.materializeMaskRegion(bx, by, bw, bh) ?? null };
    }
    const id = ++this._filterSeq;
    this._filter = { id, kernel, leaf, token, params: kernel.defaults(), touched: false, whole };
    return id;
  }

  filterSetParams(id: FilterSessionId, params: Record<string, unknown>): void {
    this._guard();
    const fs = this._requireFilter(id);
    // 部分参数合并到 defaults 底座（MCP 只传 {brightness:50} 也是完整参数集）；重算永远从冻结源起。
    fs.params = { ...fs.params, ...params };
    fs.touched = true;
    const w = fs.whole;
    if (w) fs.kernel.bake(w.src, w.out, fs.params, w.mask, w.bw, w.bh);
  }

  /** perPixel 的滤镜落层：只走这个图层真有的图块。令牌开着，读到的就是 begin 时的样子。 */
  private _bakeTiles(kernel: FilterKernel, leaf: ViewLeaf, params: FilterParams): void {
    const S = TILE_SIZE, sel = this._view.selection, mask = new Uint8Array(S * S), out = new Uint8ClampedArray(4 * S * S);
    leaf.pixels.forEachTile((tx, ty, px) => {
      const chosen = sel ? sel.materializeMaskRegion(tx * S, ty * S, S, S) : null;
      let any = false;
      for (let i = 0; i < mask.length; i++) {
        mask[i] = px[4 * i + 3] === 0 ? 0 : chosen ? chosen[i] : 255;
        if (mask[i] >= 128) any = true;
      }
      if (!any) return;
      kernel.bake(px, out, params, mask, S, S);
      leaf.applyRegionDiff(tx * S, ty * S, S, S, out);   // 和旧的一样 = 不换；换的是新的一块，旧的归撤销记录
    });
  }

  filterCommit(id: FilterSessionId): boolean {
    this._guard();
    const fs = this._requireFilter(id);
    this._filter = null;
    const before = this._histRev;
    // 逐 tile memcmp 只封真变 tile（adjust C6 顺手账同款）——identity bake → 零扣押 → 不占步。
    try {
      const w = fs.whole;
      if (w) fs.leaf.applyRegionDiff(w.bx, w.by, w.bw, w.bh, w.out);
      else if (fs.touched) this._bakeTiles(fs.kernel, fs.leaf, fs.params);
      fs.token.commit();
    } finally { if (fs.token.open) fs.token.cancel(); }   // 算到一半抛了 = 写过的图块放回去
    return this._histRev > before;
  }

  filterCancel(id: FilterSessionId): void {
    this._guard();
    const fs = this._requireFilter(id);
    this._filter = null;
    fs.token.cancel();   // 真层从未被写（预览全在 out）→ collector 空，无痕收口
  }

  // ── 事件 ──

  onChange(cb: (ev: BackendChangeEvent) => void): () => void {
    this._listeners.add(cb);
    return () => { this._listeners.delete(cb); };
  }

  private _emit(): void {
    if (this._disposed || this._listeners.size === 0) return;
    const ev: BackendChangeEvent = { canUndo: this._history.canUndo(), canRedo: this._history.canRedo(), isDirty: this._wp2.isDirty() };
    for (const cb of this._listeners) cb(ev);
  }
}

export type { PaintingData, PaintingDataNode };
