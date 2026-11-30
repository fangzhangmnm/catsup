import type { ScreenIndex } from "../../../derived-data/screen-index/index.ts";
import { type Pt3 } from "../../../utilities/exact-math/vec3.ts";
import type { PointerFrame, Ray, Viewport } from "../../pointer-frame/index.ts";
import { type AlignHand, type AxName, type DrawPlane, type Snap3, type ToolTarget, type SnapFeel } from "./solve.ts";
import type { SnapWorld } from "../../../derived-data/snap-world/index.ts";
export declare function mkAxisPlane(n: Pt3, through: Pt3): DrawPlane;
export declare const axisPlanesThrough: (p: Pt3) => DrawPlane[];
/**
 * 宽锥三轴三选一（SU move 的方向推断；user 2026-09-07：「effectively 就是三个轴三选一，因为 360 度去掉六个 60 度的吸附 cone 也没剩下
 * 太多东西了。也许这样的话我们能做的纯激光笔，不需要手势」）：光标相对锚点在角度尺上的方向，与三条世界轴在锚点处的投影方向比，
 * 最小夹角 ≤ coneDeg（默认 30° = 六个 60° 锥）的轴胜出；点 = 射线到该轴的公垂点。射线与轴近平行（|cos| > 0.985）或轴在角度尺上
 * 投影退化 → 该轴不参赛。edited by Claude Fable 5.1 2026-09-07
 */
export declare function inferAxisByDirection(pf: PointerFrame, vp: Viewport, anchor: Pt3, sx: number, sy: number, coneDeg?: number, keep?: {
    axis: AxName;
    coneDeg: number;
}): {
    axis: AxName;
    p: Pt3;
} | null;
/** 擦射线：射线与平面夹角 < minDeg → 交点会甩到无穷远，调用方保持上一帧（user 2026-09-07「最后会甩到顶面平面无限远的地方。这个是 bug」）。 */
export declare function grazing(plane: DrawPlane, ray: Ray, minDeg?: number): boolean;
/** 唯一平面挑选器：底面偏置 > 面向度。 */
export declare function pickByFacing(pf: PointerFrame, arr: readonly DrawPlane[]): DrawPlane;
/** 轴系平面本体（d=0）——自由落点兜底。 */
export declare function axisPlane(pf: PointerFrame): DrawPlane;
/** 网格开着时的「空处落点平面」= 网格面（user 2026-10-24「grid可以配置成xy yz xz，这样方便我吸附画立面」）；网格关着 = null。
 *  新的线里还没有网格这份数据（等它回来接，见 targets.ts 文件头「没出的目标」）：现在一律 null。 */
export declare function gridDrawPlane(_world: SnapWorld, _through?: Pt3): DrawPlane | null;
/** 过 through 的轴向平面（锚定在几何上的点用）。 */
export declare function cameraPlane(pf: PointerFrame, through: Pt3): DrawPlane;
/**
 * 平面求解（字典序见文件头）。p1 无 = 首点查询（facePlane=调用方 raycast 的面锁候选）；
 * p1 有 = 第二点查询（含点平面拉动）。fixed=面锁成立（裸落膜内）。
 */
export declare function resolvePlane(world: SnapWorld, pf: PointerFrame, vp: Viewport, sx: number, sy: number, tolPx: number, 
/** 手感（桌面帧的容差表）：调用方递进来（上岸表第 101 件）。 */
feel: SnapFeel, opts: {
    p1?: Pt3 | null;
    facePlane?: DrawPlane | null;
    alignSources?: readonly Pt3[] | null;
    hand: AlignHand;
    /** 首点所在平面（如地面）：无膜承接时的兜底平面——不再按指针面向度挑轴平面（2026-09-07 VR：站着画远处地面俯仰 < 20° 就翻成竖直面 =「画线突然跳到空中」）。 */
    basePlane?: DrawPlane | null;
    /** 工具自带目标（B22；按平面基算的话由调用方按上一帧平面给）。 */
    toolTargets?: readonly ToolTarget[] | null;
    /** 屏幕索引（src/systems/snap/cache.ts 给的）；不给 = 全扫。结果一样。 */
    index?: ScreenIndex | null;
}): {
    plane: DrawPlane;
    fixed: boolean;
    snap: Snap3;
};
/** 薄壳（历史 API；语义=resolvePlane 第二点查询）。 */
export declare function resolveRectPlane(world: SnapWorld, pf: PointerFrame, vp: Viewport, p1: Pt3, sx: number, sy: number, tolPx: number, feel: SnapFeel, alignSources: readonly Pt3[] | undefined, hand: AlignHand, basePlane?: DrawPlane | null, toolTargets?: readonly ToolTarget[] | null): {
    plane: DrawPlane;
    snap: Snap3;
};
