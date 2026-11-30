// src/interface/tools/handles.ts —— 操纵手柄（大刀第四十二刀第 4 步）：哪一家把手、轴朝哪、按在哪个把手上、提示行怎么说、这一帧画什么。底座（base.ts）用它；工具只从 ctx.grip 读这一下的锁。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。规矩从老的 src/editor/tools/mesh-handles.ts 原样搬（老文件不动），一条不改；当时去掉了「变换」那一家（新的线没有那把工具）。
// 2026-11-30（Claude Opus 5.5；user 11-30「把移动旋转缩放三个按钮sunset，换成一个transform」）：「变换」那一家照老的 mesh-handles.ts 搬回来——三家把手合租（箭头 = 挪、环 = 转、
//   缩放块 = 缩、平面片 = 在面里挪、中心 = 随手挪、中心右上方的等比块 = 等比缩），抓到的把手带 op（做哪种）；变换的手柄有选区就挂着，不看 show（底座管）。
// 手柄 = 锁轴 / 锁面的另一个入口（user 10-29、10-30；设计稿 ai-docs/20261027-gizmo-design.md）：
//   · 有选区才有；原点 = 选区的点的平均（世界）；轴 = 朝向（物件 = 这一层的坐标架、和 X / Y / Z 锁轴同一套 / 世界 / 法向 = 选中的面的法向当 Z，边 / 点 = 连着的面的平均）。
//   · 按在哪个把手上：屏距最近；中心 / 箭头 / 方块 / 平面块先比，都不在圈里才看环（handle-pick.ts）。
//   · 开没开、朝向：住工作台 tool_options 的 handles 组（几把工具共用）；读写都归底座。
import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import type { PointerFrame, Viewport } from "../../systems/pointer-frame/index.ts";
import { type AxisName, type XformGizmo, type XformHandle, type XformLayout, hitXformGizmo, planeAxes, xformGizmoGeom } from "../../view/transform-gizmo.ts";
import { pickHandle } from "../../view/handle-pick.ts";
import type { HandleDraw, HandlePart } from "../../view/handle-aux.ts";
import { HIT_PX, XG_ARROW_PX, XG_CUBE_PX, XG_UNIFORM_OFFSET_PX } from "../../controller/feel.ts";
import { dot3, rayPlane } from "../../utilities/exact-math/vec3.ts";
import type { ToolCtx } from "./tool.ts";
import { hypot } from "../../utilities/exact-math/index.ts";

/** 哪一家：移动 / 旋转 / 缩放 / 挤出（箭头 + 中心）/ 变换（三家合租）。 */
export type HandleFamily = "move" | "rotate" | "scale" | "pull" | "transform";
/** 变换那一家抓到的把手做哪种：m / 平面片 / 中心 = 挪，r = 转，s / su = 缩（老的 mesh-handles.ts OP_OF 原样）。 */
export type HandleOp = "move" | "rotate" | "scale";
/** 按下抓到的把手：axis = 只沿 / 绕这根（世界、单位长）；plane = 只在这个面里（它的法向）；两个都没有 = 中心（这把工具的默认做法）。say = 提示行里怎么说。 */
export interface Grip { readonly id: XformHandle | "mc"; readonly axis: Pt3 | null; readonly plane: Pt3 | null; readonly say: string; /** 变换那一家：这个把手做哪种；别的家 = 没有（做哪种看工具）。 */ readonly op?: HandleOp }
export type Orient = "object" | "world" | "normal";
/** 这一刻的手柄（和相机无关的那一半）：哪一家、原点、三根轴、悬停 / 正抓着的那个。画的时候 handleDraw 按相机算像素尺寸。 */
/** 工具挂的手柄（大刀第四十七刀，统筹定的「甲」）：哪一家 + 这一刻的原点和三根轴由工具交（有选区才有；没有 = null）。底座只画、只抓把手，不读网格。 */
export interface ToolHandles { readonly family: HandleFamily; gizmo(ctx: ToolCtx, orient: Orient): XformGizmo | null }
export interface HandleFrame { readonly family: HandleFamily; readonly origin: Pt3; readonly axes: Readonly<Record<AxisName, Pt3>>; readonly hot: string | null }

/** 每一家有哪几样把手（设计稿 §1：移动 = 箭头、旋转 = 环、缩放 = 方头；中心 = 默认做法；平面块 = 在两根轴张成的面里，移动和缩放都有）。 */
const PARTS: Readonly<Record<HandleFamily, readonly HandlePart[]>> = {
  move: ["arrows", "planes", "center"],
  rotate: ["rings", "center"],
  scale: ["cubes", "planes", "center"],
  pull: ["arrows", "center"],
  transform: ["arrows", "rings", "cubes", "planes", "center"],   // + 等比块（gripAt / handleDraw 单算）
};
const PART_OF = (h: XformHandle): HandlePart => (h[0] === "m" ? "arrows" : h[0] === "r" ? "rings" : h[0] === "p" ? "planes" : "cubes");
/** 缩放没有箭头：方块挪到箭头尖那里、杆从环外画到方块（= 方头箭头）；不挤在中心旁边，手指也分得开。 */
const LAYOUT: Readonly<Record<HandleFamily, XformLayout>> = { move: {}, rotate: {}, scale: { cubePx: XG_ARROW_PX - XG_CUBE_PX }, pull: {}, transform: {} };
const CENTER_SAY: Readonly<Record<HandleFamily, string>> = { move: "中心 = 随手拖", rotate: "中心 = 绕视线转", scale: "中心 = 等比缩放", pull: "中心 = 换一种拖法", transform: "中心 = 随手挪" };
const OP_OF = (h: XformHandle | "mc"): HandleOp => (h === "mc" || h[0] === "m" || h[0] === "p" ? "move" : h[0] === "r" ? "rotate" : "scale");
const OP_SAY: Readonly<Record<HandleOp, string>> = { move: "挪", rotate: "转", scale: "缩放" };
/** 朝向的轮换顺序（点第二下以后每点一下换一个）。 */
const ORIENTS: readonly Orient[] = ["object", "world", "normal"];
const ORIENT_SAY: Readonly<Record<Orient, string>> = { object: "物件（这个网格体自己的轴）", world: "世界", normal: "法向（选中的东西的法向 = Z）" };   // 第四十四刀开头：老的那句「选中的面朝外」只对面说得通，选边 / 点时法向 = 连着的面的平均（axesOf）

/** 按下处抓到哪个把手（屏距最近；中心 / 箭头 / 方块 / 平面块先比，都不在圈里才看环）；没抓到 = null。 */
export function gripAt(g: XformGizmo, family: HandleFamily, pf: PointerFrame, vp: Viewport, sx: number, sy: number): Grip | null {
  const parts = PARTS[family], pts: { id: XformHandle | "mc"; d: number; z: number }[] = [], rings: typeof pts = [];
  const q = pf.project?.(g.origin, vp);
  if (q) pts.push({ id: "mc", d: hypot(q.x - sx, q.y - sy), z: -1 });
  if (q && family === "transform") pts.push({ id: "su", d: hypot(q.x + XG_UNIFORM_OFFSET_PX - sx, q.y - XG_UNIFORM_OFFSET_PX - sy), z: -1 });   // 等比块：屏上中心右上方
  for (const c of hitXformGizmo(g, pf, vp, sx, sy, LAYOUT[family])) if (parts.includes(PART_OF(c.handle))) (c.handle[0] === "r" ? rings : pts).push({ id: c.handle, d: c.d, z: c.z });
  const hit = pf.eps?.(vp).hit ?? HIT_PX, i = pickHandle(pts, hit), j = i < 0 ? pickHandle(rings, hit) : -1;
  const p = i >= 0 ? pts[i] : j >= 0 ? rings[j] : null;
  if (!p) return null;
  const op = family === "transform" ? { op: OP_OF(p.id) } : {}, tail = family === "transform" ? OP_SAY[OP_OF(p.id)] : "";
  if (p.id === "mc") return { id: "mc", axis: null, plane: null, say: CENTER_SAY[family], ...op };
  if (p.id === "su") return { id: "su", axis: null, plane: null, say: "等比缩放", ...op };
  if (p.id[0] === "p") { const { a, b, n } = planeAxes(p.id); return { id: p.id, axis: null, plane: g.axes[n], say: `在 ${a.toUpperCase()}${b.toUpperCase()} 面里${tail}`, ...op }; }
  const ax = p.id[1] as AxisName;
  return { id: p.id, axis: g.axes[ax], plane: null, say: `${p.id[0] === "r" ? "绕" : "沿"} ${ax.toUpperCase()} 轴${tail}`, ...op };
}
/** 下一个朝向（物件 → 世界 → 法向 → 物件）和提示行那一句。 */
export function nextOrient(cur: string): { orient: Orient; say: string } {
  const next = ORIENTS[(ORIENTS.indexOf(cur as Orient) + 1) % ORIENTS.length];
  return { orient: next, say: `手柄朝向：${ORIENT_SAY[next]}（再点一下换下一个；右下「朝向」直接选）` };
}
/** 手柄刚出来时提示行那一句。 */
export function handlesSay(family: HandleFamily): string {
  const tail = "；再点一下 = 换朝向，点空处收起";
  return family === "move" ? `手柄：拖箭头 = 沿那根轴、拖小方片 = 在那个面里、拖中心 = 随手拖${tail}`
    : family === "rotate" ? `手柄：拖哪个环 = 绕哪根轴转、拖中心 = 绕视线转${tail}`
      : family === "scale" ? `手柄：拖方头箭头 = 沿那根轴、拖小方片 = 在那个面里、拖中心 = 等比${tail}`
        : family === "transform" ? "手柄：拖箭头 / 小方片 = 挪、拖环 = 转、拖小方块 = 沿那根轴缩、拖右上的方块 = 等比缩、拖中心 = 随手挪；点一下手柄 = 换朝向"
        : `手柄：拖箭头 = 沿那根轴挤、拖中心 = 换一种拖法（面 = 随手拖、边 / 点 = 沿各自的垂直方向）${tail}`;
}
/** 点了别处、手柄收起之后，还有选区时提示行那一句。 */
export const TAP_SAY = "选中了；再点一下选中的东西 = 出手柄（快速点两下 = 双击，那是另一回事）";
/** 这一帧画什么：按相机算像素尺寸（xformGizmoGeom），带上这一家画哪几样。 */
export function handleDraw(h: HandleFrame, pf: PointerFrame, vp: Viewport): HandleDraw {
  let uniform: Pt3 | null = null;   // 变换的等比块：屏上中心右上方那一点，落在过原点、正对相机的平面上（老的 mesh-handles.ts view 原样）
  const q = h.family === "transform" ? pf.project?.(h.origin, vp) : null;
  if (q) { const r = pf.ray(q.x + XG_UNIFORM_OFFSET_PX, q.y - XG_UNIFORM_OFFSET_PX, vp), n = pf.viewDir(h.origin); uniform = rayPlane(r.origin, r.dir, n, dot3(n, h.origin)); }
  return { ...xformGizmoGeom({ origin: h.origin, axes: h.axes }, pf, vp, LAYOUT[h.family]), hot: h.hot, uniform, parts: PARTS[h.family] };
}
