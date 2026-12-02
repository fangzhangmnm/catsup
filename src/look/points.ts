// look/points.ts —— 画风里「网格的点长什么样」那一张表（上岸表第 102 件）。created 2026-11-29 by Claude Opus 5.5
// user 11-28 夜：点「补成和面、边同一条路 同意，做」；「然后是可以配置的画风，以后我会说规则，你让渲染可以配置就行」。
//
// 渲染引擎只认 GL 量（PointLook：大小、圆或方、往相机拉多少、被挡住时画不画、叠放次序、排在后处理前后、颜色），不写任何数；
// 每种点的槽（PointSlot：普通的点 / 选中的点）长什么样只写在这里：一张标准表 + 每个画风的覆盖（按渲染引擎的画风 id）。
// user 以后说规则 = 只改这个文件。
// edited 2026-11-29 by Claude Opus 5.5（上岸表第 110 件；user「淡线归画风」「以后显示相关的都尽量归画风」「画风能识别在编辑的那一层（不包括它的孩子）」）：
//   普通的点 = 正在编辑的那一层（渲染引擎的 FrameInput.editing，只这一个摆放、不含孩子）的全部点，不再是标记；同一层的软边淡线也在这个文件（文件末尾）。
//
// 起点照搬老程序的数（src/look/aux.ts 的 POINT_LOOKS.vert / selVert，和 1-bit 画风把点的颜色换成墨的那一项）：
//   · 像素化的画风里点排在后处理之后（stage 1）：还在同一张小图、同一块深度，不被像素描边涂成线色、不被 1-bit 抖、不发光
//     （user 10-29「像素里面点应该遮住线，而不是被线遮住」）；没有后处理的画风里 stage 不起作用。
//   · 选中的点的颜色 = 这一帧的状态色「选中」（ctx.status.selected）：和选中的边同一个来源，视图的「选中色」换了点跟着换；
//     画风自己定标记色的（1-bit / Tron）照画风的。
//   · Active Selection 那一个点（UX 表第 39 件）= 这一帧的状态色「Active」（ctx.status.active：和 Active 的边同一个来源）。
//   · 普通的点的颜色 = 画风色板里的 vert（src/look/aux.ts 的色板：标准 #2a2a2a，1-bit = 墨）。
import type { OverlayCtx, PointLook, PointSlot, SoftEdgeLook } from "../minccino/index.ts";
import { auxColor } from "./aux.ts";

/** 一种点的画法，颜色写成「从哪来」（vert = 画风色板里的点色；selected = 这一帧的状态色「选中」）。 */
type PointShape = Omit<PointLook, "color"> & { readonly color: "vert" | "selected" | "active" };
const STANDARD: Readonly<Record<PointSlot, PointShape>> = {
  point: { sizePx: 5, shape: "round", pull: 0.996, depth: "visible", layer: 3, stage: 1, color: "vert" },
  pointSelected: { sizePx: 9, shape: "round", pull: 0.994, depth: "visible", layer: 4, stage: 1, color: "selected" },
  pointActive: { sizePx: 9, shape: "round", pull: 0.994, depth: "visible", layer: 5, stage: 1, color: "active" },   // Active Selection 那一个点（UX 表第 39 件）：和选中的点一样大，颜色 = 状态色「Active」
};
/** 画风 id → 覆盖。没写的画风 = 标准表原样（颜色另走 aux.ts 的色板覆盖：1-bit 的点色是墨）。 */
const STYLE_POINTS: Readonly<Record<string, Partial<Record<PointSlot, Partial<PointShape>>>>> = {};

/** 这一帧每种点的画法（交给渲染引擎的 FrameInput.pointLook）。 */
export function pointLooks(ctx: OverlayCtx): Readonly<Record<PointSlot, PointLook>> {
  const o = STYLE_POINTS[ctx.style] ?? {};
  const one = (sl: PointSlot): PointLook => {
    const { color, ...rest } = { ...STANDARD[sl], ...o[sl] };
    return { ...rest, color: color === "selected" ? ctx.status.selected : color === "active" ? ctx.status.active : auxColor(ctx.style, color) };
  };
  return { point: one("point"), pointSelected: one("pointSelected"), pointActive: one("pointActive") };
}

// ---- 软边淡线（上岸表第 110 件）----
// 软边 = 标了 soft 或者按角度自动算成平滑的边；平时照 SketchUp 不画（只在转成外轮廓时画）。正在编辑的那一层上，软边另外画成一条淡线：
// 这里定每个画风画不画、什么颜色；渲染引擎只认颜色和不透明度（SoftEdgeLook），画成 1 像素线、被挡住不画。
// 起点照搬老程序（src/look/aux.ts 色板的 softEdge，标准 #6e6e6e；老程序自由建模里正在编辑的那一层每个画风都画）。
/** 画风 id → 覆盖；null = 这个画风不画软边淡线。没写的画风 = 标准：色板的 softEdge、不透明。 */
const STYLE_SOFT: Readonly<Record<string, SoftEdgeLook | null>> = {};

/** 这一帧软边淡线的画法（交给渲染引擎的 FrameInput.softEdgeLook）。 */
export function softEdgeLook(ctx: OverlayCtx): SoftEdgeLook | null {
  if (ctx.style in STYLE_SOFT) return STYLE_SOFT[ctx.style];
  return { color: auxColor(ctx.style, "softEdge") };
}
