// src/user-space/tools/handles.ts —— 操纵手柄（大刀第四十二刀第 4 步）：哪一家把手、轴朝哪、按在哪个把手上、提示行怎么说、这一帧画什么。底座（base.ts）用它；工具只从 ctx.grip 读这一下的锁。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。规矩从老的 src/editor/tools/mesh-handles.ts 原样搬（老文件不动），一条不改；当时去掉了「变换」那一家（新的线没有那把工具）。
// 2026-11-30（Claude Opus 5.5；user 11-30「把移动旋转缩放三个按钮sunset，换成一个transform」）：「变换」那一家照老的 mesh-handles.ts 搬回来——三家把手合租（箭头 = 挪、环 = 转、
//   缩放块 = 缩、平面片 = 在面里挪、中心 = 随手挪、等比块 = 等比缩，2026-11-30 起是第一卦限那一角的黄方块；同日加了视线环 = 绕视线转），抓到的把手带 op（做哪种）；变换的手柄有选区就挂着，不看 show（底座管）。
// 手柄 = 锁轴 / 锁面的另一个入口（user 10-29、10-30；设计稿 ai-docs/20261027-gizmo-design.md）：
//   · 有选区才有；原点 = 选区的点的平均（世界）；轴 = 朝向（物件 = 这一层的坐标架、和 X / Y / Z 锁轴同一套 / 世界 / 法向 = 选中的面的法向当 Z，边 / 点 = 连着的面的平均）。
//   · 按在哪个把手上：屏距最近；中心 / 箭头 / 方块 / 平面块先比，都不在圈里才看环（handle-pick.ts）。
//   · 开没开、朝向：住工作台 tool_options 的 handles 组（几把工具共用）；读写都归底座。
import { uiText } from "../../controller/ui-language.ts";
import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import type { PointerFrame, Viewport } from "../../systems/pointer-frame/index.ts";
import { worldPerPx } from "../../view/camera.ts";
import { type AxisName, type XformGizmo, POSITIVE_SIDES, facingSides, type XformHandle, type XformLayout, hitXformGizmo, planeAxes, planeRingPoints, screenDistToPolyline, slideArrowSegs, splitArrowSegs, splitWedges, xformGizmoGeom } from "../../view/transform-gizmo.ts";
import { pickHandle } from "../../view/handle-pick.ts";
import type { HandleDraw, HandlePart } from "../../view/handle-aux.ts";
import { HIT_PX, XG_ARROW_PX, XG_COMPACT_ARROW_PX, XG_COMPACT_ARROW_START_PX, XG_CUBE_PX } from "../../controller/feel.ts";
import type { PointerSample, ToolCtx } from "./tool.ts";
import { hypot } from "../../utilities/exact-math/index.ts";
import { aimAt, onScreen } from "../../systems/pointer-frame/aim.ts";

/** 哪一家：移动 / 旋转 / 缩放 / 挤出（箭头 + 中心）/ 变换（三家合租）。 */
/** plus = 只有一个圆圈加号（UX 表第 75 件，2026-12-02；user「环切如果有选择边的话是有一个小加号的圆钮，按一下切，或者是一个可以拖动的东西」「圆圈里一个加号你做一下，全家统一」）：
 *  按住拖 = 这把工具定量；点一下 = 这把工具用默认的量做一次（别的家点一下把手什么都不做，2026-12-11 起不再换朝向）。环切挂它；复制的把手中心画的是同一个圆圈加号。
 *  plusSlide = 圆圈加号 + 两边沿 ±X 的两根箭头（user 2026-12-03「加号旁边能不能加左右移动的箭头，然后箭头拖动preview，加号commit」）：拖箭头 = 预览，点加号 = 落定。环切挂它（X = 那条边的方向）。
 *  split = 从一点往外分开的几根箭头（方向由工具交：HandleGizmo.dirs）；抓任意一根都一样，拖 = 沿那一根往外（user 2026-12-03 倒角：「两根往外分的箭头……意思是『这条边要裂成两条』。拖任意一根 = 宽度」）。倒角挂它。
 *  arrow = 只有一根法向的箭头（2026-12-08，膨胀 / 收缩；挤出那一家去掉圆点：每个点各沿各的法向走，没有「任意拖」）：拖 = 沿法向定量。
 *  ring = 只有一圈环，躺在选区的平面里（垂直于法向）、和选区一样大（user 2026-12-02「插入应该是一个环，你可以往两个方向拖」、12-03「插入的环能不能和选区一样大而且是3d的」）：抓住环往里、往外拖 = 这把工具定量。插入挂它。 */
export type HandleFamily = "move" | "rotate" | "scale" | "pull" | "arrow" | "transform" | "plus" | "plusSlide" | "ring" | "split";
/** 点一下把手是这把工具的事的那几家；别的家点一下把手 = 取消这一下，什么都不做（2026-12-11 起不再换朝向）。 */
export const TAP_ACTS: ReadonlySet<HandleFamily> = new Set(["plus", "plusSlide"]);
/** 变换那一家抓到的把手做哪种：m / 平面片 / 中心 = 挪，r = 转，s / su = 缩（老的 mesh-handles.ts OP_OF 原样）。 */
export type HandleOp = "move" | "rotate" | "scale";
/** 按下抓到的把手：axis = 只沿 / 绕这根（世界、单位长）；plane = 只在这个面里（它的法向）；两个都没有 = 中心（这把工具的默认做法）。say = 提示行里怎么说。 */
export interface Grip { readonly id: XformHandle | "mc"; readonly axis: Pt3 | null; readonly plane: Pt3 | null; readonly say: string; /** 变换那一家：这个把手做哪种；别的家 = 没有（做哪种看工具）。 */ readonly op?: HandleOp }
/** 朝向（每把工具各记各的，user 2026-12-03）：axes = 坐标架（坐标架工具还没做，这一档在仪表盘上灰着；真读到 = 照物体）。 */
export type Orient = "axes" | "object" | "world" | "normal";
/** 变换中心（user 10-26 定的词；每把工具各记各的）：object = 物体（这一层的原点）、center = 中间（包围盒的中心；只选着一个部件 = 它的原点，第 6 刀）、bottom = 底面中间。把手摆在变换中心上（照 Blender）。 */
export type Pivot = "object" | "center" | "bottom";
/** 这一刻的手柄（和相机无关的那一半）：哪一家、原点、三根轴、悬停 / 正抓着的那个。画的时候 handleDraw 按相机算像素尺寸。 */
/** 工具挂的手柄（大刀第四十七刀，统筹定的「甲」）：哪一家 + 这一刻的原点和三根轴由工具交（有选区才有；没有 = null）。底座只画、只抓把手，不读网格。 */
export interface ToolHandles { readonly family: HandleFamily; gizmo(ctx: ToolCtx, orient: Orient, pivot: Pivot): HandleGizmo | null;
  /** 改轴时点了一下（UX 表第 76 件，2026-12-03）：照点中的东西给新的变换中心、朝向（点 = 只挪中心；边 = 中心在边上、最贴着这条边的那根轴顺着边；面 = 中心在点中处、Z = 面的法向）。
   *  cur = 这一刻的手柄（已经带着改过的轴）。点空 / 认不出 = null。不写 = 这一家没法改轴。读网格的事归引擎（自由建模 = handle-gizmo.ts 的 freeformAlignTo）。 */
  alignTo?(ctx: ToolCtx, at: PointerSample, cur: HandleGizmo): CustomFrame | null;
  /** 这副把手拖下去不是这一家平常的意思：copy = 复制出一份再照这个把手做（复制工具挂的变换那一整家）。写了 = 把手的中心画成圆圈加号、提示行照这个意思说
   *  （user 2026-12-02「复制的gizmos要披露是复制，不要和变换搞混」）。有哪几种归交互；记号长什么样归画风。 */
  readonly purpose?: HandlePurpose }
export type HandlePurpose = "copy";
/** 改过的轴（UX 表第 76 件；讨论 = ai-docs/talks/20261203-gizmo-axis-edit.md）：只活在这一次变换里——落定、换选区、换工具、没手势时按 Esc = 没了（底座管）。
 *  origin = 改过的变换中心（世界）；axes = 改过的三根轴（世界、单位长、右手系）。null = 那一样照规则档。不进配置、不进文件。 */
export interface CustomFrame { readonly origin: Pt3 | null; readonly axes: Readonly<Record<AxisName, Pt3>> | null }
/** 工具交的手柄：原点 + 三根轴，外加这一次提供哪几种操作（不给 = 这一家全有）。选区只有一个点时变换工具只给「挪」——转和缩绕的就是这个点本身，做了等于没做（2026-11-30，user「对于点的情况能不能把rotate scale不显示」）。
 *  只筛变换那一家（别的家一个把手一种做法，操作看工具）。 */
export interface HandleGizmo extends XformGizmo { readonly ops?: readonly HandleOp[]; /** 环那一家：环的半径（世界长度；环躺在 X、Y 平面里，Z = 法向）。不给 = 屏幕上固定大小（和变换把手的环一样大）。 */ readonly radius?: number;
  /** 分开那一家：几根箭头的方向（世界、单位长），从原点往外。 */ readonly dirs?: readonly Pt3[];
  /** 分开那一家：给了 = 每个方向画成一块实心的楔子（三角），底边沿这个方向（倒角 = 边）；不给 = 圆锥头的箭头。 */ readonly wedgeAlong?: Pt3 }
export interface HandleFrame { readonly family: HandleFamily; readonly origin: Pt3; readonly axes: Readonly<Record<AxisName, Pt3>>; readonly hot: string | null; readonly ops?: readonly HandleOp[]; readonly purpose?: HandlePurpose; readonly radius?: number; readonly dirs?: readonly Pt3[]; readonly wedgeAlong?: Pt3 }

/** 每一家有哪几样把手（设计稿 §1：移动 = 箭头、旋转 = 环、缩放 = 方头；中心 = 默认做法；平面块 = 在两根轴张成的面里，移动和缩放都有）。 */
const PARTS: Readonly<Record<HandleFamily, readonly HandlePart[]>> = {
  move: ["arrows", "planes", "center"],
  rotate: ["rings", "center"],
  scale: ["cubes", "planes", "center"],
  pull: ["normalArrow", "center"],   // 挤出：一根法向的箭头（建议的拖动方向）+ 中心的圆点（任意拖）；user 2026-12-02「一个圆点任意拖动，一个法向的箭头是建议拖动方向」
  arrow: ["normalArrow"],   // 膨胀 / 收缩：只有法向的箭头
  transform: ["arrows", "rings", "viewRing", "uniform", "cubes", "planes", "center"],
  plus: ["center"],
  plusSlide: ["center", "slideArrows"],
  ring: ["dragRing"],
  split: [],
};
/** 变换那一家的每样把手做哪种（筛 ops 用）。 */
const PART_OP: Readonly<Record<HandlePart, HandleOp>> = { arrows: "move", planes: "move", center: "move", normalArrow: "move", slideArrows: "move", dragRing: "move", rings: "rotate", viewRing: "rotate", cubes: "scale", uniform: "scale" };
const partsOf = (family: HandleFamily, ops?: readonly HandleOp[]): readonly HandlePart[] => (family === "transform" && ops ? PARTS[family].filter((p) => ops.includes(PART_OP[p])) : PARTS[family]);
/** 拾取分档（2026-11-30，user「合理安排一下拾取优先级」）：前一档有在圈里的就不看后面的；同一档里屏距最近的赢（pickHandle）。
 *  0 = 小把手（中心、箭头、轴上缩放块、平面片、等比块）；1 = 视线环（user「优先拾取」，排在三个旋转环前面）；2 = 三个旋转环。
 *  正对某根轴看时那个旋转环和视线环在屏上重合、一律算视线环：那时绕视线转和绕那根轴转是同一个转法。 */
const TIER = (h: XformHandle | "mc"): number => (h === "rv" ? 1 : h !== "mc" && h[0] === "r" ? 2 : 0);
/** 这一家里这个把手抓不抓得到：挤出那一家只有沿 Z 的那一根箭头（法向）。 */
const grabbable = (family: HandleFamily, parts: readonly HandlePart[], h: XformHandle): boolean => (family === "pull" || family === "arrow" ? h === "mz" : family === "ring" ? h === "rv" : parts.includes(PART_OF(h)));
const PART_OF = (h: XformHandle): HandlePart => (h === "rv" ? "viewRing" : h === "su" ? "uniform" : h[0] === "m" ? "arrows" : h[0] === "r" ? "rings" : h[0] === "p" ? "planes" : "cubes");
/** 挤出那一根法向的箭头，杆从离中心的圆点多远起（CSS 像素）。 */
const PULL_ARROW_START_PX = 12;
/** 缩放没有箭头：方块挪到箭头尖那里、杆从环外画到方块（= 方头箭头）；不挤在中心旁边，手指也分得开。 */
const LAYOUT: Readonly<Record<HandleFamily, XformLayout>> = { move: { mirror: true }, rotate: {}, scale: { mirror: true, cubePx: XG_ARROW_PX - XG_CUBE_PX }, pull: { arrowStartPx: PULL_ARROW_START_PX }, arrow: { arrowStartPx: PULL_ARROW_START_PX }, transform: { mirror: true }, plus: {}, plusSlide: {}, ring: {}, split: {} };   // mirror：箭头、缩放块两头都有，平面片四个象限都有（user 2026-12-11）
/** 这一帧的摆法：这一家的摆法 + 平面片朝哪个象限；只有轴、没有环（挪那一家、变换只给挪）= 箭头往里收（user 2026-12-11「只有轴的时候可以画的小一点啊」）。画和拾取用同一份。 */
const layoutOf = (family: HandleFamily, parts: readonly HandlePart[]): XformLayout => ({ ...LAYOUT[family], planeSide: shownSides,
  ...(parts.includes("arrows") && !parts.includes("rings") ? { arrowStartPx: XG_COMPACT_ARROW_START_PX, arrowPx: XG_COMPACT_ARROW_PX } : {}) });
const CENTER_SAY: Readonly<Record<HandleFamily, string>> = { move: "中心 = 随手拖", rotate: "中心 = 绕视线转", scale: "中心 = 等比缩放", pull: "圆点 = 任意拖", arrow: "", transform: "中心 = 随手挪", plus: "按住拖 = 定量，点一下 = 照默认的量做", plusSlide: "点一下 = 落定", ring: "", split: "" };
const OP_OF = (h: XformHandle | "mc"): HandleOp => (h === "mc" || h[0] === "m" || h[0] === "p" ? "move" : h[0] === "r" ? "rotate" : "scale");
const OP_SAY: Readonly<Record<HandleOp, string>> = { move: uiText("挪", "Nudge"), rotate: "转", scale: uiText("缩放", "Scale") };
/** 朝向的轮换顺序（点第二下以后每点一下换一个）。 */

/** 按下处抓到哪个把手（按 TIER 一档一档比，档里屏距最近）；没抓到 = null。 */
export function gripAt(g: HandleGizmo, family: HandleFamily, pf: PointerFrame, vp: Viewport, cx: number, cy: number): Grip | null {
  const aim = aimAt(vp, cx, cy);   // 指着的那一格的正中（拾取基座 src/systems/pointer-frame/aim.ts）
  if (!aim) return null;   // 屏外没有格；把手伸到屏外的那一截也抓不到（onScreen、src/view/transform-gizmo.ts 的 screenSeg）
  const { x: sx, y: sy } = aim;
  if (family === "ring") {   // 环那一家：只有那一圈环（世界里的大小），离它够近就抓到
    const d = screenDistToPolyline(pf, vp, sx, sy, planeRingPoints(g, g.radius ?? ringRadius(g, pf, vp)));   // 没给半径 = 屏幕上固定大小（和变换把手的环一样大）
    return d !== null && d <= (pf.eps?.(vp).hit ?? HIT_PX) ? { id: "rv", axis: null, plane: null, say: "往里拖 / 往外拖" } : null;
  }
  if (family === "split") {   // 分开的几根箭头：离哪一根够近就抓哪一根，axis = 它的方向
    const hitPx = pf.eps?.(vp).hit ?? HIT_PX, G = xformGizmoGeom(g, pf, vp);
    let best: { d: number; dir: Pt3 } | null = null;
    if (g.wedgeAlong) for (const [l, r, tip, dir] of splitWedges(G, g.dirs ?? [], g.wedgeAlong)) {   // 楔子：按在三角里 = 0，不然离三条边多远
      const P = [l, r, tip].map((p) => pf.project?.(p, vp));
      const inside = P.every(Boolean) && insideTri(sx, sy, P as { x: number; y: number }[]);
      const d = inside ? 0 : screenDistToPolyline(pf, vp, sx, sy, [l, r, tip, l]);
      if (d !== null && d <= hitPx && (!best || d < best.d)) best = { d, dir };
    }
    else for (const [a, b, dir] of splitArrowSegs(G, g.dirs ?? [])) { const d = screenDistToPolyline(pf, vp, sx, sy, [a, b]); if (d !== null && d <= hitPx && (!best || d < best.d)) best = { d, dir }; }
    return best ? { id: "mx", axis: best.dir, plane: null, say: "往外拖 = 宽" } : null;
  }
  if (family === "plusSlide") {   // 圆圈加号 + 两根滑动箭头：先看加号，再看箭头
    const hitPx = pf.eps?.(vp).hit ?? HIT_PX, q = pf.project?.(g.origin, vp);
    if (q && onScreen(vp, q) && hypot(q.x - sx, q.y - sy) <= hitPx) return { id: "mc", axis: null, plane: null, say: CENTER_SAY[family] };
    const G = xformGizmoGeom(g, pf, vp);
    for (const [a, b] of slideArrowSegs(G)) { const d = screenDistToPolyline(pf, vp, sx, sy, [a, b]); if (d !== null && d <= hitPx) return { id: "mx", axis: g.axes.x, plane: null, say: "拖 = 沿边滑（预览），点加号 = 落定" }; }
    return null;
  }
  const parts = partsOf(family, g.ops), tiers: { id: XformHandle | "mc"; d: number; z: number }[][] = [[], [], [], []];
  const q = parts.includes("center") ? pf.project?.(g.origin, vp) : null;
  if (q && onScreen(vp, q)) tiers[0].push({ id: "mc", d: hypot(q.x - sx, q.y - sy), z: -1 });
  for (const c of hitXformGizmo(g, pf, vp, sx, sy, layoutOf(family, parts))) if (grabbable(family, parts, c.handle)) tiers[TIER(c.handle)].push({ id: c.handle, d: c.d, z: c.z });
  const hit = pf.eps?.(vp).hit ?? HIT_PX;
  let p: { id: XformHandle | "mc"; d: number; z: number } | null = null;
  for (const t of tiers) { const i = pickHandle(t, hit); if (i >= 0) { p = t[i]; break; } }
  if (!p) return null;
  const op = family === "transform" ? { op: OP_OF(p.id) } : {}, tail = family === "transform" ? OP_SAY[OP_OF(p.id)] : "";
  if (p.id === "mc") return { id: "mc", axis: null, plane: null, say: CENTER_SAY[family], ...op };
  if (family === "pull" || family === "arrow") return { id: p.id, axis: g.axes.z, plane: null, say: "沿法向" };
  if (p.id === "su") return { id: "su", axis: null, plane: null, say: "等比缩放", ...op };
  if (p.id === "rv") return { id: "rv", axis: null, plane: null, say: "绕视线转", ...op };   // 视线环：不给轴 = 转动绕过轴心、朝镜头的那根（transform.ts 旋转那一段）
  if (p.id[0] === "p") { const { a, b, n } = planeAxes(p.id); return { id: p.id, axis: null, plane: g.axes[n], say: `在 ${a.toUpperCase()}${b.toUpperCase()} 面里${tail}`, ...op }; }
  const ax = p.id[1] as AxisName;
  return { id: p.id, axis: g.axes[ax], plane: null, say: `${p.id[0] === "r" ? "绕" : "沿"} ${ax.toUpperCase()} 轴${tail}`, ...op };
}
/** 助残 gizmo 刚出来时提示行那一句。 */
export function handlesSay(family: HandleFamily, purpose?: HandlePurpose): string {
  if (family === "split") return "往外分的箭头：按住往外拖 = 宽，松手落定";
  if (family === "arrow") return "法向的箭头：按住往外拖 = 膨胀、往里拖 = 收缩，松手落定";
  if (family === "ring") return "环：抓住环往里拖、往外拖 = 定量，松手落定";
  if (family === "plusSlide") return "圆圈加号：点一下 = 落定；两边的箭头：按住拖 = 沿边滑（预览）";
  if (family === "plus") return "圆圈加号：按住拖 = 定量，松手落定；点一下 = 照默认的量做一次";
  if (purpose === "copy") return "复制的手柄（中心是圆圈加号）：拖箭头 / 小方片 = 复制出一份挪开、拖环 = 复制出一份再转、拖小方块 = 复制出一份再缩";
  const tail = "";   // 点一下把手不再换朝向（user 2026-12-11「把变换球双击换axis的方法去掉，不舒服」）；朝向只在工具仪表盘上选
  return family === "move" ? `手柄：拖箭头 = 沿那根轴、拖小方片 = 在那个面里、拖中心 = 随手拖${tail}`
    : family === "rotate" ? `手柄：拖哪个环 = 绕哪根轴转、拖中心 = 绕视线转${tail}`
      : family === "scale" ? `手柄：拖方头箭头 = 沿那根轴、拖小方片 = 在那个面里、拖中心 = 等比${tail}`
        : family === "transform" ? "手柄：拖箭头 / 小方片 = 挪、拖彩色环 = 绕那根轴转、拖灰环 = 绕视线转、拖小方块 = 沿那根轴缩、拖环外面的黄方块 = 等比缩、拖中心 = 随手挪"
        : "手柄：拖箭头 = 沿法向挤、拖圆点 = 任意拖";
}
/** 这一帧画什么：按相机算像素尺寸（xformGizmoGeom），带上这一家画哪几样。 */
/** 屏幕上一点在不在一个三角里（三个角都是屏幕坐标）。 */
const insideTri = (x: number, y: number, [a, b, c]: readonly { x: number; y: number }[]): boolean => {
  const s = (p: { x: number; y: number }, q: { x: number; y: number }): number => (q.x - p.x) * (y - p.y) - (q.y - p.y) * (x - p.x);
  const d1 = s(a, b), d2 = s(b, c), d3 = s(c, a);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
};
/** 只有一种拖法的几家（不分三根轴）：画成橙、指着变黄（user 2026-12-03「以后把手都橙色吧」）。 */
const SINGLE: ReadonlySet<HandleFamily> = new Set(["pull", "arrow", "plus", "plusSlide", "ring", "split"]);
/** 环那一家没给半径时环多大（CSS 像素）：照 Blender 插入工具的圆圈（VIEW3D_GGT_tool_generic_handle_free 的 radius 75）。2026-12-03，user「默认的环是不是应该大一点好」（原来借变换把手的环，约 57）。 */
const RING_PX = 100;   // 75（Blender 插入工具的圆圈）试过，user 12-03「改成100吧」
/** 环在世界里的半径：RING_PX 个像素在把手原点那里有多长。 */
const ringRadius = (g: XformGizmo, pf: PointerFrame, vp: Viewport): number => RING_PX * (worldPerPx(pf, vp, g.origin) ?? 0.01);
/** 平面片这一刻摆在哪个象限：画的时候照视线定（facingSides，带回滞），按下的时候照屏幕上画着的抓（gripAt 只读不改）。
 *  指着某个把手（hot）时不翻：不让光标底下的平面片跳走（user 2026-12-11 平面片朝相机）。 */
let shownSides: Readonly<Record<AxisName, 1 | -1>> = POSITIVE_SIDES;
export function handleDraw(h: HandleFrame, pf: PointerFrame, vp: Viewport): HandleDraw {
  if (h.hot === null) shownSides = facingSides(h.axes, pf.viewDir(h.origin), shownSides);
  const G = xformGizmoGeom({ origin: h.origin, axes: h.axes }, pf, vp, layoutOf(h.family, partsOf(h.family, h.ops)));
  return { ...G, hot: h.hot, parts: partsOf(h.family, h.ops), ...(h.purpose === "copy" || h.family === "plus" || h.family === "plusSlide" ? { center: "plus" as const } : {}), ...(h.radius !== undefined ? { dragRadius: h.radius } : h.family === "ring" ? { dragRadius: ringRadius(h, pf, vp) } : {}), ...(SINGLE.has(h.family) ? { single: true as const } : {}), ...(h.dirs ? { splitDirs: h.dirs } : {}), ...(h.wedgeAlong ? { splitWedgeAlong: h.wedgeAlong } : {}) };   // 画和拾取用同一张筛过的表
}
