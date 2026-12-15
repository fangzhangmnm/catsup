// minccino/contract/render-provider.ts —— **画的供货商**的契约（刀 f，v0.17.23；user 10-29「three配不上叫后端，而只是一个provider。后端反而是我们无头骑士里面的无头骑士」）：
// three 那层只是拿 GL 画画的库，可换（WebGPU / 无头各一个，住 providers/）；「后端」这个词留给无头的小栗鼠本体 / 几何引擎。
// 编辑器只持这张脸（RenderProvider），由 app 层决定 new 哪个供货商。和内容的 SceneSource 对称：一个供画、一个供内容。
// 原 backend/backend.ts（步 2 立、6c 填 FrameInput）。created 2026-10-29 by Claude Fable 5.1
// edited 2026-11-29 by Claude Opus 5.5（上岸表第 102 件）：标记加「点」（PointSlot），点长什么样每帧问画风（FrameInput.pointLook → PointLook）；引擎里不写点的任何数。
// edited 2026-11-29 by Claude Opus 5.5（上岸表第 110 件；user 11-29「以后显示相关的都尽量归画风」「只有selected才用编辑标记」「画风能识别在编辑的那一层（不包括它的孩子）」）：
//   一帧的输入多「正在编辑的那一层」（FrameInput.editing）：那一层的全部点、软边淡线由画风画（pointLook.point / softEdgeLook），不再走标记；标记里的点只剩选中的。
import type { ProviderCaps, Measurement } from "./cost.ts";
import type { BudgetReport } from "../budget.ts";
import type { Vec3 } from "./geometry.ts";
import type { HeldSource, PoolId, SceneSource } from "./scene-source.ts";
import type { MarkColors } from "../recipe/colors.ts";
import type { Look } from "./look.ts";
import type { CameraSource, ViewportSize } from "./view.ts";
import type { Frame3 } from "./geometry.ts";
import type { OverlayCtx, OverlayItem, OverlayPoints } from "../overlay/index.ts";

/**
 * 一帧的输入（消费方 → 后端；6c）：相机 + 视口 + XR 近平面 + 地面网格 + 叠加层（含选中高亮）。
 * **内容不在这里**——走内容那一道（`setSource`，引擎开一本账、每帧取）。编辑器的 ViewState 是编辑器自己的类型，后端只看到这几样。
 */
/** 面的材质槽（标记用）：风格的材质表给每个槽一种画法（白模 = 换成状态色、写实 = 叠色、Tron = Clu 橙 + 辉光）。 */
export type FaceSlot = "faceSelected" | "faceActive" | "faceHover" | "faceDim";
/** 线的材质槽（标记用）：edgeSelected / edgeHot / edgeWarn = 按段换材质（选中蓝 / 刮擦·悬停红 / 检查橙；点线面同一个标准，不走叠加层，2026-10-29 Opus）；edgeDim = 淡出的边（整块换材质）。被挡住的那段再画一遍不是标记：一帧输入的 hiddenEdges（2026-12-15 之前是槽 edgeHidden）。 */
export type LineSlot = "edgeDim" | "edgeSelected" | "edgeActive" | "edgeHot" | "edgeWarn";
/** 点的样子有两种（上岸表第 102、110 件）：point = 正在编辑的那一层的点（FrameInput.editing 那一层的全部点，不是标记）；pointSelected = 选中的点（标记）。样子归画风（FrameInput.pointLook）。 */
export type PointSlot = "point" | "pointSelected" | "pointActive";
/** 一种点的画法（画风给的；引擎只认这些 GL 量）：屏幕大小（CSS px）、圆或方、往相机拉多少（null = 不拉）、被挡住时画不画（visible = 被挡住不画；through = 照画）、
 *  透明度、叠放次序、排在后处理之后（stage 1）、原分辨率（resolution native），颜色（sRGB）。和辅助几何的点同一套量（OverlayPoints）。 */
export type PointLook = Pick<OverlayPoints, "sizePx" | "shape" | "pull" | "depth" | "alpha" | "layer" | "stage" | "resolution"> & { readonly color: number };
/** 改画的段（大刀第三十三刀；第五十三刀起摆放认 id，不认第几个）：哪一份几何的哪一个摆放上（id = 位置表 ids 里的那一个），哪几张面 / 哪几条边 / 哪几个点（面那张表 / 边那张表 / 点那张表的行号）换一个材质槽画。rows 不给 = 这个摆放上的全部。
 *  变淡 = 整个摆放的一条（faceDim / edgeDim，不给 rows）。指着不在的行、不在的摆放 = 当没有。
 *  点（第 110 件起）：点的标记只有 pointSelected = 那几个点画成选中的样子（叠在正在编辑的那一层的点上面）。 */
export interface Mark { readonly pool: PoolId; readonly id: number; readonly domain: "face" | "edge" | "point"; readonly rows?: ArrayLike<number>; readonly material: FaceSlot | LineSlot | "pointSelected" | "pointActive" }
/** 软边淡线的画法（上岸表第 110 件；画风给）：颜色（sRGB）、不透明度（不给 = 1）。画成 1 像素线，被挡住不画。 */
export interface SoftEdgeLook { readonly color: number; readonly alpha?: number }
/** 编辑线长什么样：颜色（2026-12-14 起由画风给；编辑线不借画风的线，也不用模型顶点上的颜色）。 */
export interface EditLineLook { readonly color: number }
export interface FrameInput {
  readonly camera: CameraSource;
  readonly viewport: ViewportSize;
  /** XR 会话里透视近平面（米）；不给 = 0.05。 */
  readonly near?: number;
  /** 地面网格：跟哪个坐标架、格距（米）；不给 = 世界帧、1 m。 */
  /** 地面网格：帧 + 进位表（米，从细到粗、相邻整数倍；引擎每帧按视角挑几层画——minccino/grid-ladder.ts）。2026-10-30 起不再是一个格距（user「自动缩放grid也要注意不同的进位」）。 */
  readonly grid?: { readonly frame: Frame3; readonly ladder: readonly number[] } | null;
  /** 标记（选中 / 悬停的面 / 边换材质槽）；取完账之后才调；不给 = 没有。 */
  readonly marks?: () => readonly Mark[];
  /** 叠加层内容（消费方算，引擎给量尺）；不给 = 没有。 */
  readonly overlay?: (ctx: OverlayCtx) => readonly OverlayItem[];
  /** 点长什么样（上岸表第 102 件）：每种点的槽一种画法，由画风给（ctx.style = 这一帧的画风，ctx.marks = 这一帧选中的那一套标记色：画风写明、视图「选中色」可以整组换）。
   *  不给 = 不画点（引擎里没有点的缺省样子）。 */
  readonly pointLook?: (ctx: OverlayCtx) => Readonly<Record<PointSlot, PointLook>>;
  /** 正在编辑的那一层（上岸表第 110 件）：哪一份几何的哪一个摆放，只算这个摆放自己的几何，不算它的孩子。不给 / null = 没有在编辑的。
   *  只说是哪一层（事实）。共面时它赢（面的深度偏移档）；编辑叠加层开着时，这一层的编辑线、全部点（pointLook.point）、软边淡线（softEdgeLook）画在它上面。
   *  2026-12-14 起没有 front 了（user：「它和 editing 是同一个事实」），共面时谁赢由这一格推出来。 */
  readonly editing?: () => { readonly pool: PoolId; readonly id: number } | null;
  /** 编辑叠加层开没开（user 12-14：编辑线和画风的线「两种线，两个主人，互不借用」；画不画由模式定）：开 = 正在编辑的那一层画编辑线、点、软边淡线；
   *  关 = 都不画，那一层的线和别的摆放一样只跟画风。不给 = 开。选区的标记由给的人自己照同一格交不交，引擎不管。 */
  readonly editOverlay?: () => boolean;
  /** 被挡住的边画不画（2026-12-15；这之前是每一份摆放一条 edgeHidden 标记）：开 = 画着的每一份摆放的边，被挡住的那一段淡淡地再画一遍。
   *  一帧一个值；和有没有标记、编辑叠加层开没开无关。不给 = 不画。 */
  readonly hiddenEdges?: () => boolean;
  /** 软边淡线长什么样（上岸表第 110 件）：由画风给；交回 null 或不给 = 这个画风不画软边淡线。 */
  readonly softEdgeLook?: (ctx: OverlayCtx) => SoftEdgeLook | null;
  /** 编辑线长什么样（编辑叠加层开着时正在编辑的那一层的边）：由画风给；不给 = 标准的边线色。 */
  readonly editLineLook?: (ctx: OverlayCtx) => EditLineLook;
}

/** XR 会话面（vr.ts 消费；three 对象一律 any，不出本文件）。 */
export type XRHand = "left" | "right";
export interface XRFacade {
  isPresenting(): boolean;
  setSession(session: XRSession | null): Promise<void>;
  session(): XRSession | null;
  frame(): XRFrame | null;
  refSpace(): XRReferenceSpace | null;
  on(type: "sessionstart" | "sessionend", cb: () => void): void;
}
/** XR rig 姿态（player 每帧同步；与 player/player.ts RigPose 同形的那两样）。 */
export interface XRRigPose { readonly origin: Vec3; readonly heading: number }
/** 世界射线（与 player/world-query.ts Ray 同形）。 */
export interface XRRay { readonly origin: Vec3; readonly dir: Vec3 }

// 调色板 PALETTE 住 ../../palette.ts（6c 搬出：编辑器拿颜色不再碰后端）；POOL_AXES_PX / LOCK_LINE_SPAN_PX 住编辑器 overlay-lines.ts。


/** 线稿风格：pixel = 原生 GL 线 1 设备像素（默认）；thick = 屏幕像素宽粗线（LineSegments2）。 */
export type LineStyle = "pixel" | "thick";
/**
 * 画的供货商：编辑器 / app 用到的全部（= 现状 three 那份的公开面；加一个供货商 = 实现这张脸）。
 * 分组：画一帧 / 内容流 / 视图设定（线稿 / 风格）/ XR / 回执。什么都不认识编辑器（守卫 ③）。
 */
/** 视口设置「选中色」：选中 = selected（面 = 它往白调淡）；它和将删 / 检查撞色时一起给让开的颜色（比如选中红 → 将删让成橙）。没写的 = 默认。 */
/** 视图「选中色」：整组换掉画风的选中那一套（2026-12-02，user 选「换整组」）；scrub / warn = 撞色时将删 / 检查让开的颜色，缺 = 画风的警示。 */
export interface MarkAccent { readonly marks: MarkColors; readonly scrub?: number; readonly warn?: number }
/** 大刀第四十五刀：引擎也给名单用（HeldSource：取账 / 全部重拿 / 手里每份形状的摘要）。 */
export interface RenderProvider extends HeldSource {
  readonly name: string;
  caps(): ProviderCaps;
  /** 释放一切 GPU 资源（丢上下文 / 换供货商 / 测试结束）。 */
  dispose(): void;
  // ---- 画一帧 ----
  render(input: FrameInput): void;
  resize(vp: ViewportSize, dpr: number): void;
  /** 离屏截图（缩略图）：照现在的画风拍，RGBA、行序自上而下。viewport = CSS 尺寸（同 resize）；dpr = 几个像素算一个 CSS 像素（缺省 1）：交回 (w × dpr) × (h × dpr) 个像素，线宽、像素块照它算。 */
  captureRgba(input: FrameInput, dpr?: number): Uint8Array;
  setLoop(cb: ((timeMs: number, frame?: unknown) => void) | null): void;
  // ---- 内容（引擎开账、每帧取；null = 不画内容）----
  setSource(src: SceneSource | null): void;
  /** 共用显卡画面（绘制工单第 14 刀；user 2026-12-10：「可以开」）：交出引擎画画用的那块显卡画面，上游在上面画自己的贴图，再经 SceneSource.texture 交回来（TextureOnGraphics）。
   *  three 那一家 = WebGL2RenderingContext；这一家没有这样的画面 = null。
   *  交出去之后的分工：引擎每次自己碰显卡之前，把自己记着的显卡状态作废（上游用完不用通知）；上游每次碰之前把自己依赖的状态设好（上游不知道引擎留下了什么）。
   *  上游只许画进自己的帧缓冲、只许删自己建的对象。显卡画面丢了又恢复：两边各听各的（同一块画布上的事件）、各自重建，引擎全部重拿贴图。 */
  sharedGraphics(): unknown;
  // ---- 视图设定 ----
  setLineStyle(style: LineStyle): void;
  getLineStyle(): LineStyle;
  /** 实际画的线（像素化的风格锁 1 px）。 */
  lineStyleInUse(): LineStyle;
  setLineWeight(w: number): void;
  getLineWeight(): number;
  /** 画风 = 七条轴的值（画风工单第 2 刀）：引擎不认识画风的名字，只照这一份值画。setLook 之前 = 引擎自己的那一份（跟相机的平光 + 线稿）。
   *  VR 里、拍缩略图时照引擎自己的那一份画，收进来的这一份留着。 */
  setLook(look: Look): void;
  getLook(): Look;
  /** 收进来的这一份里引擎画不出来、照最近的画了的几样（每样一句话；空 = 都照着画了）。 */
  lookGaps(): readonly string[];
  /** 画完一帧之后还要接着画多少秒画面才停下来（屏幕轴的残影淡完；没有 = 0）。引擎不自己循环：画面变过之后，叫的人照这个数接着叫 render。 */
  settleSeconds(): number;
  /** 色阶量化曲线：上一帧照画面统计出来的推荐值（让画出来的东西落到正中间的伽马；不量化、还没画 = null）。「自动」用的就是它。 */
  quantCurveSuggestion(): number | null;
  /** 视口设置「选中色」（sRGB；null = 跟画风）。颜色轴标了 keep 的（1-bit / Tron）不覆盖。 */
  setAccent(a: MarkAccent | null): void;
  getAccent(): MarkAccent | null;
  // ---- XR（会话钩子 + 手上的东西）----
  readonly xr: XRFacade;
  setXRQuality(q: { foveation?: number; framebufferScale?: number }): void;
  setPointerVisual(hand: XRHand, v: { length: number; color: number } | null): void;
  attachWristPanel(canvas: HTMLCanvasElement, widthM: number, heightM: number, hand: XRHand): void;
  detachWristPanel(): void;
  attachSubtitle(canvas: HTMLCanvasElement, widthM: number, heightM: number): void;
  detachSubtitle(): void;
  /** rig 姿态（玩家每帧同步）/ 手腕面板纹理脏了 / 控制器射线打在手腕面板的哪一格。 */
  setRig(pose: XRRigPose): void;
  updateWristTexture(): void;
  wristHit(ray: XRRay): { u: number; v: number; dist: number } | null;
  // ---- 回执（app 接）----
  onMeasured: ((b: BudgetReport | null, m: Measurement) => void) | null;
  onRedrawWanted: (() => void) | null;
  lastBudget: BudgetReport | null;
  lastMeasurement: Measurement | null;
  lastPlan: { order: readonly string[]; pruned: readonly string[] } | null;
  /** 探针：这个 id 的辅助几何这一帧画着没有 / 画着的那些的 id 和键（键里有什么归提交方）。 */
  overlayVisible(id: string): boolean;
  auxKeys(): { id: string; key: string }[];
  /** 探针：这一帧画着的辅助几何里，不在主分辨率画的（resolution native）/ 排在后处理之后的（stage 1）id——缺省两张都是空的，画风表开了白名单才有。 */
  nativeIds(): string[];
  lateIds(): string[];
}
