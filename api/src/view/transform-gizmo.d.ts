import { type Pt3 } from "../utilities/exact-math/vec3.ts";
import type { PointerFrame, Viewport } from "../systems/pointer-frame/index.ts";
/** 世界里 1 CSS px 有多长（在点 p 那里、沿垂直视线的方向量；投不出来 → null）。老的 src/editor/plane-gizmo.ts 同名函数原样抄。 */
export declare function worldPerPx(pf: PointerFrame, vp: Viewport, p: Pt3): number | null;
export type AxisName = "x" | "y" | "z";
/** 把手：m 移动箭头 / r 旋转环 / rv 视线环（屏幕空间的旋转环，2026-11-30）/ s 单轴缩放块 / su 等比块（第一卦限那一角的黄方块）/ p 平面（双轴）缩放块（2026-10-26，user「以及变换你还是没给我xy yz xz的手柄」）。 */
export type XformHandle = "mx" | "my" | "mz" | "rx" | "ry" | "rz" | "rv" | "sx" | "sy" | "sz" | "su" | "pxy" | "pyz" | "pxz";
/** 等比缩放块：轴心在屏上的位置往右、往上各这么多（CSS px）。 */
export declare const AXIS_NAMES: readonly AxisName[];
/** 箭头尖离原点多远（CSS px）。 */
/** 箭头从原点外多少开始（CSS px；在环外面）。 */
/** 单轴缩放块在轴上离原点多远（CSS px）（2026-10-26，user「我们也需要scale的手柄」）。中心点 = 移动、等比缩放块在中心右上方（屏幕把手，工具自己拾）。 */
/** 缩放块半边长（CSS px，画用；拾取按点）。 */
/** 旋转环半径（CSS px）：箭头在环外、缩放块在环里（Blender 合在一起时的布局）——环和箭头不相交，抓的时候不含糊。 */
/** 平面缩放块：中心离轴心沿两根轴各这么远（CSS px）/ 方块半边长（CSS px）。在缩放块和环之间。 */
export declare const PLANE_HANDLES: readonly ["pxy", "pyz", "pxz"];
/** 平面块的两根轴 + 垂直于它的那根（上色用，Blender 同款：xy 块 = 蓝）。 */
export declare const planeAxes: (h: XformHandle) => {
    a: AxisName;
    b: AxisName;
    n: AxisName;
};
export declare const isPlaneHandle: (h: XformHandle) => boolean;
/** 环画多少段。 */
export declare const XG_RING_SEGS = 48;
/** 一个变换 gizmo：原点 + 三根单位轴（上下文帧）。 */
export interface XformGizmo {
    origin: Pt3;
    axes: Readonly<Record<AxisName, Pt3>>;
}
/** 这一帧的几何（世界）：箭头长、环半径、箭头起点、缩放块位置 / 半边长。 */
export interface XformGizmoGeom extends XformGizmo {
    arrow: number;
    ring: number;
    start: number;
    cube: number;
    cubeHalf: number;
    plane: number;
    planeHalf: number;
    /** 移动箭头、轴上缩放块在每根轴的两头都有（XformLayout.mirror）。 */ mirror: boolean;
    /** 平面片在每根轴的哪一侧（1 = 正、−1 = 负）：每个面一片，放在 planeSide[a]、planeSide[b] 那个象限（XformLayout.planeSide）。 */ planeSide: Readonly<Record<AxisName, 1 | -1>>;
    /** 视线环（半径 = ring）在垂直于 view 的平面里；view = 从原点望向镜头的单位方向。 */ view: Pt3;
}
/** 等比块在世界里的位置（2026-12-11 搬到视线环外面）：朝镜头的那一角（planeSide 那三侧的对角线）在屏幕上的方向，离原点 XG_UNIFORM_PX 个屏幕像素。
 *  在垂直于视线的面里量，所以对角线正对镜头时也不会缩回环里；对角线和视线平行 = 屏幕右上方。 */
export declare function uniformCenter(G: XformGizmoGeom): Pt3;
/** 平面块中心（世界）：sa、sb = 在两根轴的正（1）还是负（−1）那一侧（四个象限）。 */
export declare function planeHandleCenter(G: XformGizmoGeom, h: XformHandle, sa?: 1 | -1, sb?: 1 | -1): Pt3;
/** 箭头、轴上缩放块画几侧：mirror = 两侧（1、−1），否则只有正的那一侧。 */
export declare const sidesOf: (G: XformGizmoGeom) => readonly (1 | -1)[];
/** 平面块 h 的中心（世界），在 G.planeSide 定的那个象限。 */
export declare function planeCenterOf(G: XformGizmoGeom, h: XformHandle): Pt3;
export declare const POSITIVE_SIDES: Readonly<Record<AxisName, 1 | -1>>;
/** 平面片朝相机：每根轴取它朝镜头的那一侧（toCam = 从原点望向镜头的单位方向）。回滞：轴和视线差不多垂直（|cos| < dead）时照 prev 不翻，转视角跨过边界时不来回跳。 */
export declare function facingSides(axes: Readonly<Record<AxisName, Pt3>>, toCam: Pt3, prev?: Readonly<Record<AxisName, 1 | -1>>, dead?: number): Readonly<Record<AxisName, 1 | -1>>;
/** 摆法：缺省 = 硬表面变换工具那样（缩放块在环里、箭头在环外）；cubePx = 轴上缩放块离原点多远（CSS px）——自由建模的缩放手柄没有箭头，方块放到箭头尖那里当「方头」（老的 tools/mesh-handles.ts 那样）。 */
/** mirror = 移动箭头、轴上缩放块在每根轴的两头都有（user 2026-12-11「move axis, move plane, scale可以其他象限也做全吗，不然有时候不好点」）；两头是同一个把手（同一个 id），哪头都一样抓。
 *  planeSide = 平面片放在哪个象限（缺 = 正的那个）；平面片不放全四个象限，翻到朝相机的那个（user 同日「比起全象限，不如判断用户的视角方向自动判断」→ 混合：箭头、方块两头，平面片朝相机）。
 *  等比块、环不受影响。 */
export interface XformLayout {
    readonly arrowPx?: number;
    readonly mirror?: boolean;
    readonly planeSide?: Readonly<Record<AxisName, 1 | -1>>;
    readonly cubePx?: number; /** 箭杆从离原点多远起（CSS px）；缺省 = 环外面（变换那一家的摆法）。挤出只有一根法向的箭头，杆从中心的圆点旁边起（2026-12-02）。 */
    readonly arrowStartPx?: number;
}
export declare function xformGizmoGeom(g: XformGizmo, pf: PointerFrame, vp: Viewport, lay?: XformLayout): XformGizmoGeom;
/** 三个旋转环只画朝镜头的半圈（v0.23.80 试过）还是整圈：user 2026-12-11「试一下画完整的环」→ 先整圈；半圈的那一支留着对比。 */
export declare const RING_HALF = false;
/** 环几乎正对镜头（环面的法向和视线夹角很小）时前后两半分不出来：环上离镜头最近那一侧的「朝镜头」分量小于这个数 = 画整圈。 */
export declare const RING_FACE_ON = 0.1;
/** 绕 axis 的环上看得见的那一段：朝镜头的半圈（用过原点、垂直于视线的那个面——视线环所在的面——截掉后半圈；user 2026-12-11「轴环只做180度」）；
 *  正对镜头时整圈（闭合：首尾相同）。画和拾取用同一份。 */
export declare function ringPoints(G: XformGizmoGeom, ax: AxisName): Pt3[];
/** 正对镜头的环上的点（闭合）：在过原点、垂直于视线的平面里，半径 radius（视线环 = G.ring）。 */
export declare function screenRingPoints(G: XformGizmoGeom, radius: number): Pt3[];
/** 躺在把手的 X、Y 张成的平面里（垂直于 Z）、半径是世界长度的一圈环上的点（闭合：首尾相同）。插入的环用：Z = 选区的法向，半径 = 选区多大（2026-12-03）。 */
export declare function planeRingPoints(g: XformGizmo, radius: number): Pt3[];
/** 圆圈加号两边的两根滑动箭头（沿把手的 ±X）：每根 = [杆的起点, 箭头尖]（世界）。起点、长度照小方块的大小定（CSS 像素固定）。画和抓用同一份（2026-12-03）。 */
export declare const SLIDE_ARROW_START = 5, SLIDE_ARROW_END = 17;
/** 分开那一家的箭头从原点（边上）起，多长（小方块半边长的几倍）。 */
export declare const SPLIT_ARROW_LEN = 13;
export declare function slideArrowSegs(G: XformGizmoGeom): readonly (readonly [Pt3, Pt3])[];
/** 分开那一家的几根箭头：每根 = [杆的起点, 箭头尖, 方向]（世界）。长短照小方块的大小定（CSS 像素固定），和滑动箭头一样长。画和抓用同一份（2026-12-03）。 */
export declare function splitArrowSegs(G: XformGizmoGeom, dirs: readonly Pt3[]): readonly (readonly [Pt3, Pt3, Pt3])[];
/** 分开那一家画成楔子（倒角；user 2026-12-03 画的草图「这样，用比较宽的实心三角」）：每个方向一块实心三角，平躺在「沿边 along × 这个方向」张成的平面里，
 *  底边和边平行、离边一小段，尖朝这个方向。交回每块的三个角 [底左, 底右, 尖] 和方向。大小照小方块的大小定（CSS 像素固定）。画和抓用同一份。 */
export declare const WEDGE_GAP = 1.5, WEDGE_HALF_BASE = 7, WEDGE_HEIGHT = 6;
export declare function splitWedges(G: XformGizmoGeom, dirs: readonly Pt3[], along: Pt3): readonly (readonly [Pt3, Pt3, Pt3, Pt3])[];
/** 屏幕上一点到一条折线（世界里的点）最近多少像素；整条都投不出来 = null。 */
export declare function screenDistToPolyline(pf: PointerFrame, vp: Viewport, sx: number, sy: number, pts: readonly Pt3[]): number | null;
/** 光标下每个把手的屏距（箭头 = 到箭杆、环 = 到环线）+ 离相机的深度（叠在一起时近的赢）。 */
export declare function hitXformGizmo(g: XformGizmo, pf: PointerFrame, vp: Viewport, sx: number, sy: number, lay?: XformLayout): {
    handle: XformHandle;
    d: number;
    z: number;
}[];
/** 拖动开始时记下的东西：移动 / 单轴缩放 = 抓点沿轴的参数；转动 = 起始方向；等比缩放 = 抓点离原点的屏距。 */
export interface XformGrab {
    handle: XformHandle;
    g0: XformGizmo;
    axis: Pt3;
    t0: number;
    dir0: Pt3 | null;
}
/** 把手的那根轴（等比缩放块 su 没有轴，给 x 占位）。 */
export declare const axisOf: (h: XformHandle) => AxisName;
export declare function grabXform(g: XformGizmo, handle: XformHandle, pf: PointerFrame, vp: Viewport, sx: number, sy: number): XformGrab;
/** 移动：沿轴从抓点算起走了多远（世界长度）；射线和轴平行 → null。 */
export declare function dragMove(grab: XformGrab, pf: PointerFrame, vp: Viewport, sx: number, sy: number): number | null;
/** 转动：从起始方向转到光标方向的有向角（弧度，(−π, π]，右手绕轴）；看不出来 → null。连续化归调用方（unwrapAngle）。 */
export declare function dragRotate(grab: XformGrab, pf: PointerFrame, vp: Viewport, sx: number, sy: number): number | null;
/** 缩放：单轴块 = 抓点沿轴到原点的距离比（过了原点 = 负数，镜像）；等比块 = 光标离原点的屏距比（≥ 0）。看不出来 → null。 */
export declare function dragScale(grab: XformGrab, pf: PointerFrame, vp: Viewport, sx: number, sy: number): number | null;
