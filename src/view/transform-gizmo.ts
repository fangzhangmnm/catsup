// src/view/transform-gizmo.ts —— 操纵手柄的几何和拾取（纯数学、零 DOM）：三根箭头 = 沿手柄的 X / Y / Z 移动，三个环 = 绕它们转，轴上 / 平面 / 等比缩放块。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十二刀「操纵手柄」第 2 步；施工单 ai-docs/20261121-big-knife-workorder.md 那一节）。
// 从老的 src/editor/transform-gizmo.ts 搬进新的线（老文件不动，老程序清掉时删）：照第四十刀的做法，只换了来源——
//   向量从 src/utilities/exact-math/vec3.ts、指针帧从新的线自己的 src/view/pointer-frame.ts、射线和平面 / 轴的交从 src/view/camera.ts；
//   worldPerPx 从老的 src/editor/plane-gizmo.ts 原样抄进这里（手柄只用到它这一个）。算法、常数、名字一字不改。
// 老文件头上的话（user 2026-10-25「或者其实scale改名就是move rotate scale全家？我们没必要学sketchup的麻烦的地方」「以后有move rotate了也这样」= 和缩放柄一样透视画、埋在几何里也点得中）：
// 尺寸按屏幕像素定（不随缩放变）；坐标一律世界系。画在 src/view/handle-aux.ts（辅助几何 → 画风表 translateAux）。
import { type Pt3, add3, cross3, dot3, normalize3, scale3, sub3 } from "../utilities/exact-math/vec3.ts";
import type { PointerFrame, Viewport } from "../systems/pointer-frame/index.ts";
import { onScreen } from "../systems/pointer-frame/aim.ts";
import { closestOnAxis, rayPlane } from "../utilities/exact-math/vec3.ts";
import { XG_ARROW_PX, XG_ARROW_START_PX, XG_SCALE_PX, XG_CUBE_PX, XG_RING_PX, XG_PLANE_PX, XG_PLANE_HALF_PX, XG_UNIFORM_PX } from "../controller/feel.ts";   // 像素数值住手感表
import { atan2, cos, hypot, sin } from "../utilities/exact-math/index.ts";

/** 世界里 1 CSS px 有多长（在点 p 那里、沿垂直视线的方向量；投不出来 → null）。老的 src/editor/plane-gizmo.ts 同名函数原样抄。 */
export function worldPerPx(pf: PointerFrame, vp: Viewport, p: Pt3): number | null {
  if (!pf.project) return null;
  const w = pf.viewDir(p), u = normalize3(cross3(w, Math.abs(w.z) < 0.9 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 }));
  const a = pf.project(p, vp), b = pf.project(add3(p, u), vp);
  if (!a || !b) return null;
  const d = hypot(a.x - b.x, a.y - b.y);
  return d > 1e-9 ? 1 / d : null;
}

export type AxisName = "x" | "y" | "z";
/** 把手：m 移动箭头 / r 旋转环 / rv 视线环（屏幕空间的旋转环，2026-11-30）/ s 单轴缩放块 / su 等比块（第一卦限那一角的黄方块）/ p 平面（双轴）缩放块（2026-10-26，user「以及变换你还是没给我xy yz xz的手柄」）。 */
export type XformHandle = "mx" | "my" | "mz" | "rx" | "ry" | "rz" | "rv" | "sx" | "sy" | "sz" | "su" | "pxy" | "pyz" | "pxz";
/** 等比缩放块：轴心在屏上的位置往右、往上各这么多（CSS px）。 */
// 比例（2026-10-26 改，user「然后比例也不对，看的好难受」+ 坦克截图：环套住整辆车、箭头细短、方块过大）：照 Blender 合在一起的样子——
// 环小（56）、箭头在环外（64 → 100，实心锥头）、轴上缩放块在环里（32，半边 3.5）；环和箭头不相交，抓的时候不含糊。
export const AXIS_NAMES: readonly AxisName[] = ["x", "y", "z"];
/** 箭头尖离原点多远（CSS px）。 */
/** 箭头从原点外多少开始（CSS px；在环外面）。 */
/** 单轴缩放块在轴上离原点多远（CSS px）（2026-10-26，user「我们也需要scale的手柄」）。中心点 = 移动、等比缩放块在中心右上方（屏幕把手，工具自己拾）。 */
/** 缩放块半边长（CSS px，画用；拾取按点）。 */
/** 旋转环半径（CSS px）：箭头在环外、缩放块在环里（Blender 合在一起时的布局）——环和箭头不相交，抓的时候不含糊。 */
/** 平面缩放块：中心离轴心沿两根轴各这么远（CSS px）/ 方块半边长（CSS px）。在缩放块和环之间。 */
export const PLANE_HANDLES = ["pxy", "pyz", "pxz"] as const;
/** 平面块的两根轴 + 垂直于它的那根（上色用，Blender 同款：xy 块 = 蓝）。 */
export const planeAxes = (h: XformHandle): { a: AxisName; b: AxisName; n: AxisName } => (h === "pxy" ? { a: "x", b: "y", n: "z" } : h === "pyz" ? { a: "y", b: "z", n: "x" } : { a: "x", b: "z", n: "y" });
export const isPlaneHandle = (h: XformHandle): boolean => h[0] === "p";
/** 环画多少段。 */
export const XG_RING_SEGS = 48;

/** 一个变换 gizmo：原点 + 三根单位轴（上下文帧）。 */
export interface XformGizmo { origin: Pt3; axes: Readonly<Record<AxisName, Pt3>>; }
/** 这一帧的几何（世界）：箭头长、环半径、箭头起点、缩放块位置 / 半边长。 */
export interface XformGizmoGeom extends XformGizmo { arrow: number; ring: number; start: number; cube: number; cubeHalf: number; plane: number; planeHalf: number;
  /** 移动箭头、轴上缩放块在每根轴的两头都有（XformLayout.mirror）。 */ mirror: boolean;
  /** 平面片在每根轴的哪一侧（1 = 正、−1 = 负）：每个面一片，放在 planeSide[a]、planeSide[b] 那个象限（XformLayout.planeSide）。 */ planeSide: Readonly<Record<AxisName, 1 | -1>>;
  /** 视线环（半径 = ring）在垂直于 view 的平面里；view = 从原点望向镜头的单位方向。 */ view: Pt3; }
/** 等比块在世界里的位置（2026-12-11 搬到视线环外面）：朝镜头的那一角（planeSide 那三侧的对角线）在屏幕上的方向，离原点 XG_UNIFORM_PX 个屏幕像素。
 *  在垂直于视线的面里量，所以对角线正对镜头时也不会缩回环里；对角线和视线平行 = 屏幕右上方。 */
export function uniformCenter(G: XformGizmoGeom): Pt3 {
  const s = G.planeSide, w = normalize3(G.view);
  const d = add3(add3(scale3(G.axes.x, s.x), scale3(G.axes.y, s.y)), scale3(G.axes.z, s.z));
  let p = sub3(d, scale3(w, dot3(d, w)));
  if (dot3(p, p) < 1e-12) { const { u, v } = screenBasis(w); p = add3(u, v); }
  return add3(G.origin, scale3(normalize3(p), (XG_UNIFORM_PX / XG_RING_PX) * G.ring));
}
/** 垂直于视线的面里的两根单位轴（视线环、等比块用）。 */
function screenBasis(n: Pt3): { u: Pt3; v: Pt3 } {
  const u = normalize3(cross3(n, Math.abs(n.z) < 0.9 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 }));
  return { u, v: cross3(n, u) };
}
/** 平面块中心（世界）：sa、sb = 在两根轴的正（1）还是负（−1）那一侧（四个象限）。 */
export function planeHandleCenter(G: XformGizmoGeom, h: XformHandle, sa: 1 | -1 = 1, sb: 1 | -1 = 1): Pt3 { const { a, b } = planeAxes(h); return add3(G.origin, scale3(add3(scale3(G.axes[a], sa), scale3(G.axes[b], sb)), G.plane)); }
/** 箭头、轴上缩放块画几侧：mirror = 两侧（1、−1），否则只有正的那一侧。 */
export const sidesOf = (G: XformGizmoGeom): readonly (1 | -1)[] => (G.mirror ? [1, -1] : [1]);
/** 平面块 h 的中心（世界），在 G.planeSide 定的那个象限。 */
export function planeCenterOf(G: XformGizmoGeom, h: XformHandle): Pt3 { const { a, b } = planeAxes(h); return planeHandleCenter(G, h, G.planeSide[a], G.planeSide[b]); }
export const POSITIVE_SIDES: Readonly<Record<AxisName, 1 | -1>> = { x: 1, y: 1, z: 1 };
/** 平面片朝相机：每根轴取它朝镜头的那一侧（toCam = 从原点望向镜头的单位方向）。回滞：轴和视线差不多垂直（|cos| < dead）时照 prev 不翻，转视角跨过边界时不来回跳。 */
export function facingSides(axes: Readonly<Record<AxisName, Pt3>>, toCam: Pt3, prev: Readonly<Record<AxisName, 1 | -1>> = POSITIVE_SIDES, dead = 0.15): Readonly<Record<AxisName, 1 | -1>> {
  const one = (ax: AxisName): 1 | -1 => { const c = dot3(axes[ax], toCam); return c > dead ? 1 : c < -dead ? -1 : prev[ax]; };
  return { x: one("x"), y: one("y"), z: one("z") };
}

/** 摆法：缺省 = 硬表面变换工具那样（缩放块在环里、箭头在环外）；cubePx = 轴上缩放块离原点多远（CSS px）——自由建模的缩放手柄没有箭头，方块放到箭头尖那里当「方头」（老的 tools/mesh-handles.ts 那样）。 */
/** mirror = 移动箭头、轴上缩放块在每根轴的两头都有（user 2026-12-11「move axis, move plane, scale可以其他象限也做全吗，不然有时候不好点」）；两头是同一个把手（同一个 id），哪头都一样抓。
 *  planeSide = 平面片放在哪个象限（缺 = 正的那个）；平面片不放全四个象限，翻到朝相机的那个（user 同日「比起全象限，不如判断用户的视角方向自动判断」→ 混合：箭头、方块两头，平面片朝相机）。
 *  等比块、环不受影响。 */
export interface XformLayout { /** 箭头尖离原点多远（CSS px）；缺省 = XG_ARROW_PX。 */ readonly arrowPx?: number; readonly mirror?: boolean; readonly planeSide?: Readonly<Record<AxisName, 1 | -1>>; readonly cubePx?: number; /** 箭杆从离原点多远起（CSS px）；缺省 = 环外面（变换那一家的摆法）。挤出只有一根法向的箭头，杆从中心的圆点旁边起（2026-12-02）。 */ readonly arrowStartPx?: number }
export function xformGizmoGeom(g: XformGizmo, pf: PointerFrame, vp: Viewport, lay: XformLayout = {}): XformGizmoGeom {
  // 量尺的方向垂直于视线（2026-10-26；现在由 worldPerPx 自己保证）：沿红轴量的话，红轴斜着时别的轴箭头在屏上短一截，红轴正对镜头时整个手柄被算得巨大
  const wpp = worldPerPx(pf, vp, g.origin) ?? 0.01;
  return { ...g, arrow: (lay.arrowPx ?? XG_ARROW_PX) * wpp, ring: XG_RING_PX * wpp, start: (lay.arrowStartPx ?? XG_ARROW_START_PX) * wpp, cube: (lay.cubePx ?? XG_SCALE_PX) * wpp, cubeHalf: XG_CUBE_PX * wpp, plane: XG_PLANE_PX * wpp, planeHalf: XG_PLANE_HALF_PX * wpp,
    view: pf.viewDir(g.origin), mirror: !!lay.mirror, planeSide: lay.planeSide ?? POSITIVE_SIDES };
}
/** 三个旋转环只画朝镜头的半圈（v0.23.80 试过）还是整圈：user 2026-12-11「试一下画完整的环」→ 先整圈；半圈的那一支留着对比。 */
export const RING_HALF = false;
/** 环几乎正对镜头（环面的法向和视线夹角很小）时前后两半分不出来：环上离镜头最近那一侧的「朝镜头」分量小于这个数 = 画整圈。 */
export const RING_FACE_ON = 0.1;
/** 绕 axis 的环上看得见的那一段：朝镜头的半圈（用过原点、垂直于视线的那个面——视线环所在的面——截掉后半圈；user 2026-12-11「轴环只做180度」）；
 *  正对镜头时整圈（闭合：首尾相同）。画和拾取用同一份。 */
export function ringPoints(G: XformGizmoGeom, ax: AxisName): Pt3[] {
  const n = G.axes[ax], ref = ax === "z" ? G.axes.x : ax === "x" ? G.axes.y : G.axes.z;
  const u = normalize3(sub3(ref, scale3(n, dot3(ref, n)))), v = cross3(n, u), out: Pt3[] = [];
  const c = dot3(u, G.view), s = dot3(v, G.view), at = (a: number): Pt3 => add3(G.origin, add3(scale3(u, G.ring * cos(a)), scale3(v, G.ring * sin(a))));
  if (!RING_HALF || hypot(c, s) < RING_FACE_ON) { for (let i = 0; i <= XG_RING_SEGS; i++) out.push(at((2 * Math.PI * i) / XG_RING_SEGS)); return out; }
  const mid = atan2(s, c), half = XG_RING_SEGS / 2;   // 朝镜头最多的那个角度；前后各 90°
  for (let i = 0; i <= half; i++) out.push(at(mid - Math.PI / 2 + (Math.PI * i) / half));
  return out;
}
/** 正对镜头的环上的点（闭合）：在过原点、垂直于视线的平面里，半径 radius（视线环 = G.ring）。 */
export function screenRingPoints(G: XformGizmoGeom, radius: number): Pt3[] {
  const { u, v } = screenBasis(normalize3(G.view)), out: Pt3[] = [];
  for (let i = 0; i <= XG_RING_SEGS; i++) { const a = (2 * Math.PI * i) / XG_RING_SEGS; out.push(add3(G.origin, add3(scale3(u, radius * cos(a)), scale3(v, radius * sin(a))))); }
  return out;
}

/** 躺在把手的 X、Y 张成的平面里（垂直于 Z）、半径是世界长度的一圈环上的点（闭合：首尾相同）。插入的环用：Z = 选区的法向，半径 = 选区多大（2026-12-03）。 */
export function planeRingPoints(g: XformGizmo, radius: number): Pt3[] {
  const u = normalize3(g.axes.x), v = normalize3(g.axes.y), out: Pt3[] = [];
  for (let i = 0; i <= XG_RING_SEGS; i++) { const a = (2 * Math.PI * i) / XG_RING_SEGS; out.push(add3(g.origin, add3(scale3(u, radius * cos(a)), scale3(v, radius * sin(a))))); }
  return out;
}
/** 圆圈加号两边的两根滑动箭头（沿把手的 ±X）：每根 = [杆的起点, 箭头尖]（世界）。起点、长度照小方块的大小定（CSS 像素固定）。画和抓用同一份（2026-12-03）。 */
export const SLIDE_ARROW_START = 5, SLIDE_ARROW_END = 17;
/** 分开那一家的箭头从原点（边上）起，多长（小方块半边长的几倍）。 */
export const SPLIT_ARROW_LEN = 13;
export function slideArrowSegs(G: XformGizmoGeom): readonly (readonly [Pt3, Pt3])[] {
  const x = normalize3(G.axes.x), at = (k: number): Pt3 => add3(G.origin, scale3(x, k * G.cubeHalf));
  return [[at(SLIDE_ARROW_START), at(SLIDE_ARROW_END)], [at(-SLIDE_ARROW_START), at(-SLIDE_ARROW_END)]];
}
/** 分开那一家的几根箭头：每根 = [杆的起点, 箭头尖, 方向]（世界）。长短照小方块的大小定（CSS 像素固定），和滑动箭头一样长。画和抓用同一份（2026-12-03）。 */
export function splitArrowSegs(G: XformGizmoGeom, dirs: readonly Pt3[]): readonly (readonly [Pt3, Pt3, Pt3])[] {
  return dirs.map((d0) => { const d = normalize3(d0); return [G.origin, add3(G.origin, scale3(d, SPLIT_ARROW_LEN * G.cubeHalf)), d] as const; });   // 从边上起（user 2026-12-03「箭头要初始于边」）
}
/** 分开那一家画成楔子（倒角；user 2026-12-03 画的草图「这样，用比较宽的实心三角」）：每个方向一块实心三角，平躺在「沿边 along × 这个方向」张成的平面里，
 *  底边和边平行、离边一小段，尖朝这个方向。交回每块的三个角 [底左, 底右, 尖] 和方向。大小照小方块的大小定（CSS 像素固定）。画和抓用同一份。 */
export const WEDGE_GAP = 1.5, WEDGE_HALF_BASE = 7, WEDGE_HEIGHT = 6;
export function splitWedges(G: XformGizmoGeom, dirs: readonly Pt3[], along: Pt3): readonly (readonly [Pt3, Pt3, Pt3, Pt3])[] {
  const t = normalize3(along), k = G.cubeHalf;
  return dirs.map((d0) => { const d = normalize3(d0), b = add3(G.origin, scale3(d, WEDGE_GAP * k)); return [add3(b, scale3(t, -WEDGE_HALF_BASE * k)), add3(b, scale3(t, WEDGE_HALF_BASE * k)), add3(b, scale3(d, WEDGE_HEIGHT * k)), d] as const; });
}
/** 屏幕上一点到一条折线（世界里的点）最近多少像素；整条都投不出来 = null。 */
export function screenDistToPolyline(pf: PointerFrame, vp: Viewport, sx: number, sy: number, pts: readonly Pt3[]): number | null {
  let best: number | null = null;
  for (let i = 0; i + 1 < pts.length; i++) { const r = screenSeg(pf, vp, sx, sy, pts[i], pts[i + 1]); if (r && (best === null || r.d < best)) best = r.d; }
  return best;
}
/** 屏幕上点到线段的距离 + 最近点的参数 t∈[0,1]；投不出来、最近点在屏外 → null。 */
function screenSeg(pf: PointerFrame, vp: Viewport, sx: number, sy: number, a: Pt3, b: Pt3): { d: number; t: number } | null {
  if (!pf.project) return null;
  const A = pf.project(a, vp), B = pf.project(b, vp);
  if (!A || !B) return null;
  const dx = B.x - A.x, dy = B.y - A.y, L2 = dx * dx + dy * dy;
  const t = L2 > 1e-12 ? Math.min(1, Math.max(0, ((sx - A.x) * dx + (sy - A.y) * dy) / L2)) : 0;
  const q = { x: A.x + dx * t, y: A.y + dy * t };
  return onScreen(vp, q) ? { d: hypot(sx - q.x, sy - q.y), t } : null;
}

/** 光标下每个把手的屏距（箭头 = 到箭杆、环 = 到环线）+ 离相机的深度（叠在一起时近的赢）。 */
export function hitXformGizmo(g: XformGizmo, pf: PointerFrame, vp: Viewport, sx: number, sy: number, lay: XformLayout = {}): { handle: XformHandle; d: number; z: number }[] {
  const G = xformGizmoGeom(g, pf, vp, lay), ray = pf.ray(sx, sy, vp), out: { handle: XformHandle; d: number; z: number }[] = [];
  const depth = (p: Pt3): number => dot3(sub3(p, ray.origin), ray.dir);
  for (const ax of AXIS_NAMES) for (const sg of sidesOf(G)) {   // 移动箭头、轴上缩放块：两头（mirror）同一个把手
    const d = scale3(G.axes[ax], sg), a = add3(G.origin, scale3(d, G.start)), b = add3(G.origin, scale3(d, G.arrow));
    const h = screenSeg(pf, vp, sx, sy, a, b);
    if (h) out.push({ handle: `m${ax}` as XformHandle, d: h.d, z: depth(add3(a, scale3(sub3(b, a), h.t))) });
    const cp = add3(G.origin, scale3(d, G.cube));
    if (pf.project) { const q = pf.project(cp, vp); if (q && onScreen(vp, q)) out.push({ handle: `s${ax}` as XformHandle, d: hypot(q.x - sx, q.y - sy), z: depth(cp) }); }
  }
  for (const ax of AXIS_NAMES) {
    const pts = ringPoints(G, ax);
    let best: { d: number; z: number } | null = null;
    for (let i = 0; i < pts.length - 1; i++) { const r = screenSeg(pf, vp, sx, sy, pts[i], pts[i + 1]); if (r && (!best || r.d < best.d)) best = { d: r.d, z: depth(add3(pts[i], scale3(sub3(pts[i + 1], pts[i]), r.t))) }; }
    if (best) out.push({ handle: `r${ax}` as XformHandle, d: best.d, z: best.z });
  }
  { const pts = screenRingPoints(G, G.ring); let best: { d: number; z: number } | null = null;   // 视线环（2026-11-30）
    for (let i = 0; i < pts.length - 1; i++) { const r = screenSeg(pf, vp, sx, sy, pts[i], pts[i + 1]); if (r && (!best || r.d < best.d)) best = { d: r.d, z: depth(add3(pts[i], scale3(sub3(pts[i + 1], pts[i]), r.t))) }; }
    if (best) out.push({ handle: "rv", d: best.d, z: best.z }); }
  { const uc = uniformCenter(G), q = pf.project?.(uc, vp); if (q && onScreen(vp, q)) out.push({ handle: "su", d: hypot(q.x - sx, q.y - sy), z: depth(uc) }); }   // 等比块
  for (const h of PLANE_HANDLES) { const pc = planeCenterOf(G, h), q = pf.project?.(pc, vp); if (q && onScreen(vp, q)) out.push({ handle: h, d: hypot(q.x - sx, q.y - sy), z: depth(pc) }); }   // 平面片：在 planeSide 那个象限
  return out;   // 中心点（= 移动，按移动工具的吸附）是屏幕把手，归工具自己拾
}

/** 拖动开始时记下的东西：移动 / 单轴缩放 = 抓点沿轴的参数；转动 = 起始方向；等比缩放 = 抓点离原点的屏距。 */
export interface XformGrab { handle: XformHandle; g0: XformGizmo; axis: Pt3; t0: number; dir0: Pt3 | null; }
/** 把手的那根轴（等比缩放块 su 没有轴，给 x 占位）。 */
export const axisOf = (h: XformHandle): AxisName => (h === "su" ? "x" : (h[1] as AxisName));
export function grabXform(g: XformGizmo, handle: XformHandle, pf: PointerFrame, vp: Viewport, sx: number, sy: number): XformGrab {
  const axis = g.axes[axisOf(handle)], ray = pf.ray(sx, sy, vp);
  if (handle === "su") { const q = pf.project?.(g.origin, vp); return { handle, g0: g, axis, t0: q ? Math.max(hypot(q.x - sx, q.y - sy), 6) : 6, dir0: null }; }
  if (isPlaneHandle(handle)) {   // 平面块：抓点落在那个平面上，倍率按沿两轴对角线的距离比量（axis = 对角线方向）
    const { a, b, n } = planeAxes(handle), nn = g.axes[n], q = rayPlane(ray.origin, ray.dir, nn, dot3(nn, g.origin));
    const v = q ? sub3(q, g.origin) : null, sgn = (x: number): number => (x < 0 ? -1 : 1);   // 对角线朝抓点所在的那个象限（四个象限的平面片）
    const diag = normalize3(add3(scale3(g.axes[a], v ? sgn(dot3(v, g.axes[a])) : 1), scale3(g.axes[b], v ? sgn(dot3(v, g.axes[b])) : 1))), t = v ? dot3(v, diag) : 0;
    return { handle, g0: g, axis: diag, t0: Math.abs(t) < 1e-9 ? 1e-9 : t, dir0: null };
  }
  if (handle[0] === "m" || handle[0] === "s") { const q = closestOnAxis(g.origin, axis, ray.origin, ray.dir); const t = q ? dot3(sub3(q, g.origin), axis) : 0; return { handle, g0: g, axis, t0: handle[0] === "s" && Math.abs(t) < 1e-9 ? 1e-9 : t, dir0: null }; }
  const q = rayPlane(ray.origin, ray.dir, axis, dot3(axis, g.origin));
  return { handle, g0: g, axis, t0: 0, dir0: q ? normalize3(sub3(q, g.origin)) : null };
}
/** 移动：沿轴从抓点算起走了多远（世界长度）；射线和轴平行 → null。 */
export function dragMove(grab: XformGrab, pf: PointerFrame, vp: Viewport, sx: number, sy: number): number | null {
  const ray = pf.ray(sx, sy, vp), q = closestOnAxis(grab.g0.origin, grab.axis, ray.origin, ray.dir);
  return q ? dot3(sub3(q, grab.g0.origin), grab.axis) - grab.t0 : null;
}
/** 转动：从起始方向转到光标方向的有向角（弧度，(−π, π]，右手绕轴）；看不出来 → null。连续化归调用方（unwrapAngle）。 */
export function dragRotate(grab: XformGrab, pf: PointerFrame, vp: Viewport, sx: number, sy: number): number | null {
  if (!grab.dir0) return null;
  const ray = pf.ray(sx, sy, vp), q = rayPlane(ray.origin, ray.dir, grab.axis, dot3(grab.axis, grab.g0.origin));
  if (!q) return null;
  const d1 = sub3(q, grab.g0.origin);
  if (dot3(d1, d1) < 1e-18) return null;
  const n1 = normalize3(d1);
  return atan2(dot3(cross3(grab.dir0, n1), grab.axis), dot3(grab.dir0, n1));
}
/** 缩放：单轴块 = 抓点沿轴到原点的距离比（过了原点 = 负数，镜像）；等比块 = 光标离原点的屏距比（≥ 0）。看不出来 → null。 */
export function dragScale(grab: XformGrab, pf: PointerFrame, vp: Viewport, sx: number, sy: number): number | null {
  if (grab.handle === "su") { const q = pf.project?.(grab.g0.origin, vp); return q ? hypot(q.x - sx, q.y - sy) / grab.t0 : null; }
  const ray = pf.ray(sx, sy, vp);
  if (isPlaneHandle(grab.handle)) { const nn = grab.g0.axes[planeAxes(grab.handle).n], q = rayPlane(ray.origin, ray.dir, nn, dot3(nn, grab.g0.origin)); return q ? dot3(sub3(q, grab.g0.origin), grab.axis) / grab.t0 : null; }
  const q = closestOnAxis(grab.g0.origin, grab.axis, ray.origin, ray.dir);
  return q ? dot3(sub3(q, grab.g0.origin), grab.axis) / grab.t0 : null;
}

