import type { Viewport } from "./index.ts";
/** 屏上一点（手感像素）→ 它所在的鼠标位置的像素的正中。视口没带格（VR、没有屏）= 原样。 */
export declare const aimAt: (vp: Viewport, x: number, y: number) => {
    x: number;
    y: number;
};
/** 一下指针 → 指着的那一下：位置换成那一格的正中，别的照旧。 */
export declare const pointedSample: <S extends {
    readonly x: number;
    readonly y: number;
    readonly vp: Viewport;
}>(s: S) => S;
