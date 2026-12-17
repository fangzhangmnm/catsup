import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import type { PointerFrame, Viewport } from "./index.ts";
/** 屏上一点（手感像素）→ 它所在的鼠标位置的子像素的正中；屏外 = null（没有格）。视口没带格（VR、没有屏）= 原样。 */
export declare const aimAt: (vp: Viewport, x: number, y: number) => {
    x: number;
    y: number;
} | null;
/** 屏上一点在不在屏里（有没有格）。候选投到屏上的那一点、一下按下都问它。视口没带格 = 永远在。 */
export declare const onScreen: (vp: Viewport, p: {
    readonly x: number;
    readonly y: number;
}) => boolean;
/** 世界里的一点看上去在不在屏里：投不上 = 不在。没有投影的指针（VR）、视口没带格 = 永远在。 */
export declare const seenOnScreen: (pf: PointerFrame, vp: Viewport, p: Pt3) => boolean;
/** 一下指针 → 指着的那一下：位置换成那一格的正中，别的照旧；屏外没有格可取 = 照连续的位置（拖出屏的框角、套索的点）。 */
export declare const pointedSample: <S extends {
    readonly x: number;
    readonly y: number;
    readonly vp: Viewport;
}>(s: S) => S;
