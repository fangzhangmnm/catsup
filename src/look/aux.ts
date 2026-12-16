// 〔2026-12-16（画风和 UX 之间的接口工单第 3 刀，Claude Fable 5.2）：新程序不再经这个文件——画风和 UX 之间的接口 = src/look/ux/（词表、画风的函数）。这里只剩老程序（src/editor）用，不往里加东西。〕
// look/aux.ts —— 画风翻译器的辅助几何那一半（窄接口设计稿 §7.1；账本 T124）。created 2026-10-29 by Claude Opus 5.5
// user 10-29「画风翻译器也需要定义辅助几何」「小栗鼠不应该认识gizmos」「原则上一切都得按照渲染分辨率画，然后跳过某一层后处理……都得白名单」。
//
// 三方各说各的话：
//   · 编辑器只说「这是什么」：语义种类（AuxRole，闭集）+ 几何 + 颜色角色（AuxColor，闭集）。没有线宽、深度、层、颜色值。
//   · 这里（画风表）把种类翻成小栗鼠认的 GL 量（线宽 / 深度模式 / 透明度 / 叠放次序 / 点的形状……），把颜色角色翻成颜色值。
//     一张标准表 + 照画风的轴推出来的覆盖（lookAux；2026-12-10 画风工单第 2 刀起不再按画风的名字查表）。
//   · 小栗鼠只认 GL 量，不认识 gizmo / 顶点 / 量角器这些词。
// 一条线想换样子 = 改这里的一行；编辑器里不许出现 GL 量（守卫测试 test/aux-look-guard.test.ts）。
// 第 1 步（v0.17.34）= 纯搬家：表里的值逐字照搬以前编辑器里的 LOOK / DOT / MARK / TRI 和散落的颜色常数。
// 第 2 步（v0.17.35）：没有「叠加层那一遍」了——每行可写 stage（排在后处理之后）/ resolution（原分辨率），**缺省 = 跟内容一起、主分辨率，标准表一行都没写**；
// 世界里的字（空场景的「1 m」）在这里排成折线（stroke-font.ts），引擎不认识文字。
import type { Look, MarkerGeom, OverlayCtx, OverlayItem, OverlayLines, OverlayMarker, OverlayPoints, OverlayTris, Vec3 } from "../minccino/index.ts";
import { PALETTE, hexToLinear } from "../minccino/index.ts";
import { strokeText, textWidthEm } from "./stroke-font.ts";

// ---------------- 颜色角色（闭集）→ 颜色值 ----------------
/** 色板的底色（2026-12-02 收到一处、12-03 并过一轮，Claude Fable 5.2；user「画风的配色不应该太碎太多，画风的配色收一下总结一下」「做」）：下面那张表里的四十几个名字是「用在哪」（语义），
 *  真正不同的颜色只有这里的十种彩色、五级灰，加上画风自己的几种（PALETTE：三根轴、边、选中、悬停、警告、背景）。
 *  新加一种用法 = 在下面的表里加一个名字、指到这里已有的一种；这里加一种新颜色之前先问 user。总结 = ai-docs/20261202-look-palette-summary.md。 */
const BASE = { blue: 0x2b6cb0, blueLight: 0x6fa8dc, teal: 0x00a5a5, green: 0x2e8b57, yellow: 0xe6b800, orange: 0xd97706, red: 0xcc3333, magenta: 0xd6249f, violet: 0x8b5cf6, violetPale: 0xd4d0f5 } as const;
/** 五级灰（2026-12-03 从十二级并的，user「做」）：ink = 最深（墨色、顶点、把手的中心）；dark = 深（框选的圈、参考线、软边淡线）；mid = 中（中性、灰着的、世界里的小字）；
 *  light = 浅（吸到网格）；pale = 最浅（视线环）。 */
const GRAY = { ink: 0x222222, dark: 0x666666, mid: 0x888888, light: 0x9ca3af, pale: 0xbdbdbd } as const;
/** 标准色板：每个颜色角色一个值（0xRRGGBB，sRGB）。画风覆盖其中几项（STYLE_AUX.palette）。 */
const STANDARD_PALETTE = {
  ink: GRAY.ink,            // 黑线（卷尺量线、量角器参考边、交点类吸附）
  neutral: GRAY.mid,        // 不属于哪根轴的线（锁面时的另一根 / u v）
  disabled: GRAY.mid,       // 切不出来的刀线
  edge: PALETTE.edge,       // 断口小垂线（= 边线色）
  selected: PALETTE.edgeSelected,   // 选中（点 / 参考几何 / 刀线可切）
  preselect: BASE.blueLight,      // 预选：光标下这一下按下去会作用在谁（2026-11-30；比选中的蓝淡一档，颜色只有 user 能判、可能改）
  remove: BASE.red,          // 按下去会被删掉、溶掉、切开的那一样（橡皮、溶解橡皮的预选；刀会落刀的那一样）；2026-12-03，user「和刀一样悬浮的是红的」
  pick: BASE.orange,           // 拾取高亮：多步工具里这一下吸到 / 拾到的点、边、面（UX 表第 6 件，2026-11-30；和选中、预选的蓝分开，颜色只有 user 能判、可能改）
  scrub: PALETTE.edgeHot,   // 刮擦 / 悬停将删
  warn: PALETTE.edgeWarn,   // 检查：微折软边
  axisX: PALETTE.axisX, axisY: PALETTE.axisY, axisZ: PALETTE.axisZ,   // 参考轴（小三轴 / 刻度 / 锁轴线 / 轴向吸附）：画风可以换（Tron = 主色调）
  /** 法向，和别的不沿坐标架任何一根轴的方向（N / T 锁出来的线、把手的法向箭头）：品红。和三根轴是一套：把手、参考轴、锁轴线都读这四个名字，
   *  画风可以覆盖（STYLE_AUX 的 palette），不写就是这里的默认（user 2026-12-02「全家统一一下三轴和法向的配色。画风可以覆盖。不写就默认」）。以前叫 axisDir。 */
  axisN: BASE.magenta,
  construct: BASE.violet,      // 构造类：量角器圈、充能点
  chargedExt: BASE.violetPale,     // 充能边的淡延长线
  mirror: BASE.violet,         // 镜像中缝上的点
  guide: GRAY.dark,          // 参考线 / 参考点
  softEdge: GRAY.dark,       // 软边淡线（正在编辑的那一层；怎么画在 ./points.ts 末尾）
  vert: GRAY.ink,           // 自由建模的全部顶点
  editEdge: PALETTE.edge,   // 编辑线（正在编辑的那一层的边；编辑叠加层开着时画，不借画风的线；2026-12-14 起由画风交颜色，怎么画在 ./points.ts）
  gizmo: BASE.orange, gizmoOneHot: BASE.yellow,   /* 只有一种拖法的把手（插入 / 倒角的环、挤出的法向箭头和圆点、环切的圆圈加号和两根箭头）= 橙，指着 / 拖着 = 黄（2026-12-03，user「以后把手都橙色吧。甚至是法线拖拽也是，因为只有一个箭头，没有歧义」；原来是蓝、指着变橙）。分三根轴的把手照旧红绿蓝、指着变橙（gizmoHot） */ gizmoHot: BASE.orange, gizmoUniform: BASE.yellow,   // 等比环 = 黄（2026-11-30，user「等比缩放的handle颜色应该是黄色才更conventional吧」；同日改成环、又改回第一卦限的块）
  gizmoCenter: GRAY.ink,
  gizmoView: GRAY.pale,      // 视线环（屏幕空间的旋转环）：浅灰，照 Blender（2026-11-30；颜色只有 user 能判、可能改）
  angle: BASE.orange,          // 量角器量出来的那根边
  handle: BASE.green, handleHot: BASE.orange,   // 缩放柄
  ok: BASE.green, bad: BASE.red,             // 落点 / 胶囊：能放 / 不能放
  // 吸附（SU 的老规矩：端点绿、中点青、在边上红、在面上蓝、推断紫）
  snapEndpoint: BASE.green, snapMid: BASE.teal, snapEdge: BASE.orange,   /* 在边上 = 橙（2026-12-03 从红改：user「吸附在边上是红 这个是奇怪，改成橙色，我一开始以为是刀才是红的」；红只留给会被删掉、切开的） */ snapFace: BASE.blue, snapInfer: BASE.violet,
  snapIntersect: GRAY.ink, snapStep: BASE.orange, snapGuide: GRAY.dark, snapGrid: GRAY.light,
  layerBox: GRAY.dark,       // 打开的组件的外框（八个角，2026-12-07）
  areaSelect: GRAY.dark,     // 框选 / 套索那一圈（以前页面上的 SVG 的 #666；UX 表第 37 件）
  labelInk: GRAY.mid,       // 世界里的小字（空场景的「1 m」）
  paper: PALETTE.background,   // 字的底板 = 画布背景（「背景颜色的小字」盖住后面的网格线）；画风有自己的背景色时自动跟它（col()）
} as const;
export type AuxColor = keyof typeof STANDARD_PALETTE;

// ---------------- 语义种类（闭集）→ GL 量 ----------------
/** 每行 = 小栗鼠认的 GL 量；stage / resolution 缺省（= 跟内容一起、主分辨率）就不写——写了就是白名单上的一行（守卫测试逐行打印）。 */
type LineLook = Pick<OverlayLines, "widthPx" | "depth" | "alpha" | "layer" | "depthWrite" | "shared" | "stage" | "resolution">;
type PointLook = Pick<OverlayPoints, "sizePx" | "shape" | "pull" | "depth" | "alpha" | "layer" | "stage" | "resolution">;
/** sizePx = 提交方没给大小时这个标记多大（CSS px；按它所在那一点处一像素多长换成世界长度）。 */
type MarkerLook = Pick<OverlayMarker, "geom" | "depth" | "depthWrite" | "alpha" | "doubleSide" | "layer" | "stage" | "resolution"> & { readonly sizePx?: number };
/** 屏幕坐标的线：线宽、虚线（画几个 CSS px、空几个；null = 实线）、叠放次序……都是 GL 量；永远压在最上。 */
type ScreenLook = Pick<OverlayLines, "widthPx" | "alpha" | "layer" | "stage" | "resolution"> & { readonly dashPx: readonly [number, number] | null };
type TriLook = Pick<OverlayTris, "alpha" | "doubleSide" | "depth" | "layer" | "stage" | "resolution">;
/** 字：字号（CSS px；主分辨率被下采样时至少 minMainPx 格高）、底板留白（CSS px）、墨色 / 底板色角色。 */
interface TextLook { readonly emPx: number; readonly minMainPx: number; readonly padX: number; readonly padY: number; readonly ink: AuxColor; readonly plate: AuxColor | null }
const HINT_PX = 1.2, ARC_PX = 2.5;
const plain = (widthPx: number): LineLook => ({ widthPx, depth: "visible" });
const onTop = (widthPx: number, layer: number, alpha?: number): LineLook => (alpha === undefined ? { widthPx, depth: "through", layer } : { widthPx, depth: "through", layer, alpha });
const LINE_LOOKS = {
  snapHint: plain(HINT_PX),
  teleportArc: plain(ARC_PX),
  capsule: { widthPx: ARC_PX, depth: "through", depthWrite: true, layer: 9 },
  protractor: plain(HINT_PX),
  guide: plain(HINT_PX),
  tape: plain(HINT_PX),
  knife: onTop(HINT_PX + 0.5, 10),
  charged: plain(HINT_PX),
  /** 断口小垂线 / 轴刻度：线宽跟线稿粗细走（鼓包，不是另一种线）。 */
  tick: { widthPx: "edge", depth: "visible" },
  poolAxes: onTop(HINT_PX, 10),
  emptyAxes: onTop(HINT_PX, 10),
  originAxes: onTop(HINT_PX, 10, 0.4),
  lock: onTop(HINT_PX, 11, 0.75),
  /** 选中的部件的外框（上岸表第 103 件，user 11-29「改成不涂选中色而是画外框吧」）。 */
  selectionBox: plain(2),   // 2026-12-07 改成八个角的短线之后加粗一点（短线细了看不出来）
  /** 打开的组件（正在编辑的那一层）的外框：和选中的部件一样的八个角、一样粗，颜色是灰（2026-12-07，user「框还是和选择的框一个样式，只是颜色不一样」）。 */
  layerBox: plain(2),
  /** 预选（2026-11-30，user 11-30「拾取高亮也要清晰」）：边 / 面的边线 / 部件的外框，比选中的粗一点，压在边线上面。 */
  preselect: { widthPx: 2.5, depth: "visible", layer: 3 },
  /** 拾取高亮（UX 表第 6 件，user 11-30「拾取高亮也要清晰」）：比预选再粗一点、压在预选上面。 */
  pick: { widthPx: 3.5, depth: "visible", layer: 3.2 },
  remove: { widthPx: 3.5, depth: "visible", layer: 3.2 },
  planeGizmo: onTop(HINT_PX * 1.5, 11),
  xformGizmo: onTop(HINT_PX * 1.5, 11),
  /** 变换手柄的旋转环：比箭杆细（user 11-30「transform的弧线还是恢复360度的，然后细一点」）；拾取不看线宽。 */
  xformRing: onTop(1, 11),
  /** 把手中心的记号（复制的圆圈加号）：压在把手所有小件的上面——正对着第一卦限的对角线看时，等比块正好落在中心上，记号不能被它盖住（2026-12-03）。 */
  xformCenterMark: onTop(HINT_PX * 1.5, 13),
  /** 线块里没有的高亮边（被刮擦 / 检查标的软边）：后端边线自己的材质（shared），定死最后画（layer 2）。 */
  markedEdge: { widthPx: 1.6, depth: "visible", layer: 2, shared: "edge" },
  /** 世界里的字（折线；排版在 translateAux 里）。 */
  text: { widthPx: 1, depth: "visible", layer: 3 },
} as const satisfies Record<string, LineLook>;
// 白名单第一批（2026-10-29 Opus；user「像素里面点应该遮住线，而不是被线遮住」）：顶点类的点排在后处理之后画（stage 1）——还在同一张小图、同一块深度，
// 只是不被像素描边涂成线色、不被 1-bit 抖、不发光。没有后处理的画风里 stage 不起作用（一遍画完，点本来就压在线上面）。
const POINT_LOOKS = {
  selVert: { sizePx: 9, shape: "round", pull: 0.994, depth: "visible", layer: 4, stage: 1 },
  vert: { sizePx: 5, shape: "round", pull: 0.996, depth: "visible", layer: 3, stage: 1 },
  seam: { sizePx: 7, shape: "round", pull: 0.995, depth: "visible", layer: 3.5, stage: 1 },
  /** 预选的点（2026-11-30）：比选中的点大一圈。 */
  preselect: { sizePx: 12, shape: "round", pull: 0.993, depth: "visible", layer: 4.5, stage: 1 },
  /** 拾取高亮的点（UX 表第 6 件）：比预选的点再大一圈。 */
  pick: { sizePx: 14, shape: "round", pull: 0.992, depth: "visible", layer: 4.7, stage: 1 },
  remove: { sizePx: 14, shape: "round", pull: 0.992, depth: "visible", layer: 4.7, stage: 1 },
} as const satisfies Record<string, PointLook>;
const MARKER_LOOKS = {
  snap: { geom: "sphere", depth: "visible", sizePx: 5 },   // 吸附小球 5 px（老的 src/editor/overlay.ts SNAP_MARKER_PX 原样；UX 表第 37 件从壳搬来）
  landing: { geom: "ring", depth: "through", depthWrite: true, alpha: 0.85, doubleSide: true, layer: 9 },
  handle: { geom: "box", depth: "through", layer: 10 },
  xgCube: { geom: "box", depth: "through", layer: 12 },
  xgCenter: { geom: "sphereHalf", depth: "through", layer: 12 },
  xgCone: { geom: "cone", depth: "through", layer: 12 },
  xgPlane: { geom: "plane", depth: "through", alpha: 0.85, doubleSide: true, layer: 12 },
} as const satisfies Record<string, MarkerLook & { geom: MarkerGeom }>;
const TRI_LOOKS = {
  gizmoQuad: { alpha: 0.12, doubleSide: true, depth: "through", layer: 10 },
  /** 把手上扁平的箭头头部（倒角往外分的箭头：平躺在垂直于边的截面里；2026-12-03）：实心、不被挡。 */
  xgFlatHead: { doubleSide: true, depth: "through", layer: 12 },
  /** 预选的面（2026-11-30）：淡淡涂一层，边线另画。 */
  preselect: { alpha: 0.25, doubleSide: true, depth: "visible", layer: 2.5 },
  /** 拾取高亮的面（UX 表第 6 件）：涂得比预选浓一点。 */
  pick: { alpha: 0.32, doubleSide: true, depth: "visible", layer: 2.6 },
  remove: { alpha: 0.32, doubleSide: true, depth: "visible", layer: 2.6 },
  /** 字的底板。 */
  textPlate: { doubleSide: true, depth: "visible", layer: 2.9 },
} as const satisfies Record<string, TriLook>;
const SCREEN_LOOKS = {
  /** 框选 / 套索那一圈（UX 表第 37 件；以前页面上的 SVG：1 px、虚线 4 3）。排在后处理之后、画布原分辨率：像素化的画风里也是一条细线。 */
  areaSelect: { widthPx: 1, dashPx: [4, 3], layer: 20, stage: 1, resolution: "native" },
} as const satisfies Record<string, ScreenLook>;
const TEXT_LOOKS = {
  /** 空场景 X 轴上一格处的「1 m」（以前的位图字样式 scale：11 px、#7a776f、底色 = 背景、留白 3 / 1）。 */
  unitLabel: { emPx: 11, minMainPx: 8, padX: 3, padY: 1, ink: "labelInk", plate: "paper" },
} as const satisfies Record<string, TextLook>;
export type LineRole = keyof typeof LINE_LOOKS;
export type PointRole = keyof typeof POINT_LOOKS;
export type MarkerRole = keyof typeof MARKER_LOOKS;
export type TriRole = keyof typeof TRI_LOOKS;
export type TextRole = keyof typeof TEXT_LOOKS;
export type ScreenRole = keyof typeof SCREEN_LOOKS;

// ---------------- 编辑器交过来的语义项 ----------------
/** 一组线段（世界坐标，a b 成对）：colors = 每段一个颜色角色；没给 = 整组 color。 */
export interface AuxLines { readonly kind: "lines"; readonly role: LineRole; readonly id: string; readonly key: string; readonly positions: readonly number[]; readonly colors?: readonly AuxColor[]; readonly color?: AuxColor }
/** 一组点：colors = 每点一个颜色角色；没给 = 整组 color。 */
export interface AuxPoints { readonly kind: "points"; readonly role: PointRole; readonly id: string; readonly key: string; readonly positions: readonly number[]; readonly colors?: readonly AuxColor[]; readonly color?: AuxColor }
export interface AuxMarker { readonly kind: "marker"; readonly role: MarkerRole; readonly id: string; readonly at: OverlayMarker["at"]; /** 不给 = 多大由画风表那一行的 sizePx 定。 */ readonly scale?: OverlayMarker["scale"]; readonly color: AuxColor; readonly orient?: OverlayMarker["orient"] }
export interface AuxTris { readonly kind: "tris"; readonly role: TriRole; readonly id: string; readonly key: string; readonly positions: readonly number[]; readonly color: AuxColor }
/** 世界里的一行字：挂在 at、面朝相机、固定屏幕大小；anchor = 字在点的哪一侧，gapPx = 和点之间留几 CSS px。 */
export interface AuxText { readonly kind: "text"; readonly role: TextRole; readonly id: string; readonly text: string; readonly at: Vec3; readonly anchor: "below" | "above" | "left" | "right" | "center"; readonly gapPx?: number }
/** 屏幕坐标的一条折线（UX 表第 37 件）：点 = 画布本地 CSS 像素（左上角是原点，y 朝下）；closed = 末点连回首点。不在世界里，不跟相机动；没有屏幕的视图（XR）里不画。 */
export interface AuxScreenPath { readonly kind: "screenPath"; readonly role: ScreenRole; readonly id: string; readonly points: readonly { readonly x: number; readonly y: number }[]; readonly closed: boolean; readonly color: AuxColor }
export type AuxItem = AuxLines | AuxPoints | AuxMarker | AuxTris | AuxText | AuxScreenPath;

// ---------------- 画风覆盖 ----------------
interface StyleAux {
  readonly palette?: Partial<Record<AuxColor, number>>;
  readonly lines?: Partial<Record<LineRole, Partial<LineLook>>>;
  readonly points?: Partial<Record<PointRole, Partial<PointLook>>>;
  readonly markers?: Partial<Record<MarkerRole, Partial<MarkerLook>>>;
  readonly tris?: Partial<Record<TriRole, Partial<TriLook>>>;
  readonly screen?: Partial<Record<ScreenRole, Partial<ScreenLook>>>;
}
const hexOf = (c: string): number => parseInt(c.slice(1), 16);
/** 画风的覆盖：照轴的值推（画风工单第 2 刀，2026-12-10；以前按画风的名字查一张表，表里只有 Tron 和 1-bit 两行，规则原样搬过来）。没有一条推得出来的 = 标准表原样。
 *  · 发光的线：参考轴（小三轴 / 刻度 / 锁轴线）用线色（Tron，user 10-29「tron三色轴换成主色调」；地面的三根由渲染引擎照同一条画）；gizmo 的 XYZ 照旧红绿蓝。
 *  · 有色板：点排在抖动之后（不被抖），点和镜像面的颜色直接用色板最暗的那一色（1-bit 的墨；半透明会混出色板之外的颜色）。 */
function lookAux(look: Look): StyleAux {
  const palette: Partial<Record<AuxColor, number>> = {};
  if (look.line.edges !== "none" && look.line.edge_style.kind === "glow") {
    const g = hexOf(look.line.edge_style.color); palette.axisX = g; palette.axisY = g; palette.axisZ = g;
    // 编辑叠加层（编辑线、点、软边淡线）也用线色：发光的画风面近黑，标准的深色编辑线和点在上面看不见（2026-12-14，v0.23.113 拆开编辑线之后露出来；「PSP屏幕效果与VGA显示器」会话报的）
    palette.editEdge = g; palette.vert = g; palette.softEdge = ((((g >> 16) & 255) >> 1) << 16) | ((((g >> 8) & 255) >> 1) << 8) | ((g & 255) >> 1);
  }
  if (look.color.palette) { const d = hexOf(look.color.palette.colors[0]!); palette.vert = d; palette.mirror = d; palette.editEdge = d; }
  return { palette };
}
const lin = (hex: number): [number, number, number] => hexToLinear(hex);
const srgb = (hex: number): [number, number, number] => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];

/** 这个画风里一个颜色角色的值（底板色没被覆盖时跟画风环境的背景色走）。选中 / 将删 / 检查不在这：引擎每帧算好放在 ctx.status（视口设置 > 画风 > 全局默认），translateAux 直接用。 */
export function auxColor(look: Look, c: AuxColor): number {
  const o = lookAux(look).palette?.[c];
  if (o !== undefined) return o;
  if (c === "paper") return look.environment.kind === "override" ? hexOf(look.environment.background) : STANDARD_PALETTE.paper;   // 字的底板 = 画风环境的背景色
  return STANDARD_PALETTE[c];
}

/** 一行字 → 一组线（折线字）+ 一块底板（两个三角），排在点的哪一侧按 anchor；大小按 CSS px 换成世界长度（这一点处一像素多长），面朝相机。 */
function layoutText(it: AuxText, ctx: OverlayCtx, col: (c: AuxColor) => number, style: string): OverlayItem[] {   // style = 画风的缓存键（ctx.lookKey）
  const T: TextLook = TEXT_LOOKS[it.role], wpp = ctx.worldPerPx(it.at), R = ctx.right, U = ctx.up;
  const emPx = Math.max(T.emPx, T.minMainPx * ctx.feelPerRenderPixel), padX = Math.max(T.padX, ctx.feelPerRenderPixel), padY = Math.max(T.padY, ctx.feelPerRenderPixel);
  const w = textWidthEm(it.text) * emPx + padX * 2, h = 0.7 * emPx + padY * 2, gap = it.gapPx ?? 3;
  // 底板左下角（屏幕 px，相对挂点）
  const [x0, y0] = it.anchor === "below" ? [-w / 2, -gap - h] : it.anchor === "above" ? [-w / 2, gap] : it.anchor === "left" ? [-gap - w, -h / 2] : it.anchor === "right" ? [gap, -h / 2] : [-w / 2, -h / 2];
  const at = (x: number, y: number): Vec3 => ({ x: it.at.x + (R.x * x + U.x * y) * wpp, y: it.at.y + (R.y * x + U.y * y) * wpp, z: it.at.z + (R.z * x + U.z * y) * wpp });
  const key = `${it.text}|${emPx}|${wpp.toExponential(3)}|${R.x.toFixed(4)},${R.y.toFixed(4)},${R.z.toFixed(4)}|${U.x.toFixed(4)},${U.y.toFixed(4)},${U.z.toFixed(4)}|${it.at.x},${it.at.y},${it.at.z}|${it.anchor}|${style}`;
  const out: OverlayItem[] = [];
  if (T.plate) {
    const a = at(x0, y0), b = at(x0 + w, y0), c = at(x0 + w, y0 + h), d = at(x0, y0 + h);
    out.push({ kind: "tris", id: `${it.id}/plate`, key, positions: [a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z], color: col(T.plate), ...TRI_LOOKS.textPlate });
  }
  out.push({ kind: "lines", id: it.id, key, positions: strokeText(it.text, at(x0 + padX, y0 + padY), R, U, emPx * wpp), colors: null, color: col(T.ink), ...LINE_LOOKS.text } as OverlayLines);
  return out;
}

/** 屏幕坐标的折线 → 一组线段：虚线在屏幕像素里切好，每个端点用引擎的量尺换成世界里的点（ctx.atScreen）。这个视图没有屏幕 = 不画。 */
function layoutScreenPath(it: AuxScreenPath, ctx: OverlayCtx, look: ScreenLook, color: number): OverlayItem[] {
  const pts = it.closed && it.points.length > 2 ? [...it.points, it.points[0]] : it.points;
  if (pts.length < 2 || !ctx.atScreen(0, 0)) return [];
  const positions: number[] = [];
  const seg = (ax: number, ay: number, bx: number, by: number): void => { const a = ctx.atScreen(ax, ay)!, b = ctx.atScreen(bx, by)!; positions.push(a.x, a.y, a.z, b.x, b.y, b.z); };
  const on = look.dashPx ? look.dashPx[0] : Infinity, period = look.dashPx ? look.dashPx[0] + look.dashPx[1] : Infinity;
  let s = 0;   // 沿着折线走过的长度（虚线的相位跨过拐角接着数）
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], L = Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y));
    if (L === 0) continue;
    if (!look.dashPx) { seg(a.x, a.y, b.x, b.y); continue; }
    const at = (t: number): [number, number] => [a.x + ((b.x - a.x) * t) / L, a.y + ((b.y - a.y) * t) / L];
    for (let t = 0; t < L;) {
      const ph = (s + t) % period, step = ph < on ? on - ph : period - ph, e = Math.min(L, t + step);
      if (ph < on) { const [x0, y0] = at(t), [x1, y1] = at(e); seg(x0, y0, x1, y1); }
      t = e;
    }
    s += L;
  }
  const { dashPx: _dash, ...gl } = look;
  return [{ kind: "lines", id: it.id, key: `${positions.join(",")}|${ctx.lookKey}`, positions, colors: null, color, depth: "through", ...gl } as OverlayLines];
}

/** 编辑器的语义项 → 小栗鼠的辅助几何项（照 ctx.look 这个画风推覆盖；字按 ctx 的量尺排）。键带上画风的缓存键：换画风 = 颜色可能变了，后端重建。 */
const statusOf = (look: Look): { selected: number; scrub: number; warn: number } => { const n = (c: string): number => parseInt(c.slice(1), 16), m = look.marks; return { selected: n(m.edge_selected), scrub: n(m.warn), warn: n(m.warn) }; };   // 2026-12-16：引擎的 ctx.status 没了（接口工单第 5 刀）；这个文件只剩老程序用
export function translateAux(items: readonly AuxItem[], ctx: OverlayCtx): OverlayItem[] {
  const style = ctx.lookKey, S = lookAux(ctx.look), st = statusOf(ctx.look);
  const col = (c: AuxColor): number => (c === "selected" ? st.selected : c === "scrub" ? st.scrub : c === "warn" ? st.warn : auxColor(ctx.look, c));   // 状态色 = 引擎那一份（面 / 边的标记材质同一组）
  const bk = `|${st.selected.toString(16)}.${st.scrub.toString(16)}.${st.warn.toString(16)}`;   // 状态色变了（换设置 / 换画风）：每顶点色烘在几何里的要换几何
  const out: OverlayItem[] = [];
  for (const it of items) {
    switch (it.kind) {
      case "lines": {
        const look = { ...LINE_LOOKS[it.role], ...S.lines?.[it.role] };
        let colors: number[] | null = null;
        if (it.colors) { colors = []; for (const c of it.colors) { const [r, g, b] = lin(col(c)); colors.push(r, g, b, r, g, b); } }
        out.push({ kind: "lines", id: it.id, key: `${it.key}|${style}${bk}`, positions: it.positions, colors, ...(it.color !== undefined ? { color: col(it.color) } : {}), ...look } as OverlayLines);
        break;
      }
      case "points": {
        const look = { ...POINT_LOOKS[it.role], ...S.points?.[it.role] };
        const colors = it.colors ? it.colors.flatMap((c) => srgb(col(c))) : null;   // 点的 shader 直接出 sRGB
        out.push({ kind: "points", id: it.id, key: `${it.key}|${style}${bk}`, positions: it.positions, colors, color: it.color !== undefined ? col(it.color) : null, ...look } as OverlayPoints);
        break;
      }
      case "marker": {
        const look = { ...MARKER_LOOKS[it.role], ...S.markers?.[it.role] };
        out.push({ kind: "marker", id: it.id, at: it.at, scale: it.scale ?? (look as MarkerLook).sizePx! * ctx.worldPerPx(it.at), color: col(it.color), ...(it.orient ? { orient: it.orient } : {}), ...look } as OverlayMarker);
        break;
      }
      case "tris": {
        const look = { ...TRI_LOOKS[it.role], ...S.tris?.[it.role] };
        out.push({ kind: "tris", id: it.id, key: `${it.key}|${style}`, positions: it.positions, color: col(it.color), ...look } as OverlayTris);
        break;
      }
      case "text": out.push(...layoutText(it, ctx, col, style)); break;
      case "screenPath": out.push(...layoutScreenPath(it, ctx, { ...SCREEN_LOOKS[it.role], ...S.screen?.[it.role] }, col(it.color))); break;
    }
  }
  return out;
}
