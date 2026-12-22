import { type Pt3 } from "../../../utilities/exact-math/vec3.ts";
import type { PointerFrame, Viewport } from "../../pointer-frame/index.ts";
import type { Live, LivePart } from "../../../derived-data/snap-world/live.ts";
import type { SnapWorld } from "../../../derived-data/snap-world/index.ts";
import type { ScreenIndex } from "../../../derived-data/screen-index/index.ts";
import type { DrawPlane } from "./solve.ts";
/** 第 f 张面的三角形在 tris 里的范围 [lo, hi)（tris 按面的先后排）。 */
export declare function trisOf(lp: LivePart, f: number): [number, number];
/** 点 q（已在这张面的平面上，容差内）落在这张面里 = 落在它的某个三角形里（边上算在里面，容差 = 共面容差）。 */
export declare function inFace(lp: LivePart, f: number, q: Pt3): boolean;
/** 第 f 张面（世界里）的绘图平面：平面 + 基（planeBasis）+ 来自哪张面。 */
export declare function drawPlaneOf(world: SnapWorld, lp: LivePart, f: number): DrawPlane;
/** 平面来自一张面、而且 p 落在那张面里 → 「面上」；平面不带面或者点在面外 → false。 */
export declare function insideFace(L: Live, plane: DrawPlane, p: Pt3): boolean;
/** 查询锁面所指向的这次出现，用它自己的容差。 */
export declare function lockTolerance(world: SnapWorld, plane: DrawPlane, fallback: number): number;
/** 光标射线先碰到的那张面（最近的）的平面；没碰到、碰到的面不平 → null（不平的面当作没有面）。 */
export declare function faceUnderCursor(world: SnapWorld | Live, pf: PointerFrame, vp: Viewport, sx: number, sy: number, index?: ScreenIndex | null): DrawPlane | null;
/** 光标射线先碰到的那个三角形：哪一份摆放、哪张面（faces 里的下标）、碰到的那一点（世界）；没碰到 = null。按三角形算，平不平都算（大刀第三十七刀抽出来）。 */
export declare function hitUnderCursor(world: SnapWorld | Live, pf: PointerFrame, vp: Viewport, sx: number, sy: number, index?: ScreenIndex | null): {
    lp: LivePart;
    f: number;
    p: Pt3;
} | null;
/** 硬表面查三角形覆盖，网格沿用原有的单圈度量。 */
export declare function faceDistance(lp: LivePart, f: number, pf: PointerFrame, vp: Viewport, x: number, y: number): number;
/** 含 p1 的平的面里，剪影（屏幕多边形）离光标 ≤ tol 的最近一张 → 它的平面；没有 → null。
 *  无历史、纯几何（老的 2026-09-06 / 09-07 两案的规矩照旧）。 */
export declare function nearFaceContaining(world: SnapWorld | Live, pf: PointerFrame, vp: Viewport, sx: number, sy: number, p1: Pt3, tol: number, index?: ScreenIndex | null): DrawPlane | null;
