import type { Pt3 } from "../utilities/exact-math/vec3.ts";
import type { UxItem } from "../look/ux/words.ts";
import { type XformGizmoGeom } from "./transform-gizmo.ts";
/** 手柄的几样东西：不给 parts = 全画移动箭头 + 旋转环 + 缩放块 + 平面片 + 中心；视线环、等比块（2026-11-30）只有点名要的那一家画。 */
/** normalArrow = 只有一根箭头，沿把手的 Z（工具把法向放在 Z 上），用法向的颜色（挤出那一家：建议的拖动方向）。 */
/** dragRing = 只有一圈环，躺在把手的 X、Y 平面里（Z = 法向）、和选区一样大，抓住往里、往外拖（插入那一家；user 2026-12-03「插入的环能不能和选区一样大而且是3d的」）。 */
/** slideArrows = 圆圈加号两边沿 ±X 的两根箭头（环切：拖 = 沿边滑）。 */
export type HandlePart = "arrows" | "normalArrow" | "slideArrows" | "dragRing" | "rings" | "viewRing" | "uniform" | "cubes" | "planes" | "center";
/** 这一帧要画的手柄：几何（transform-gizmo.ts xformGizmoGeom 的输出）+ 悬停 / 拖着的那一个 + 画哪几样。 */
export interface HandleDraw extends XformGizmoGeom {
    readonly hot: string | null;
    readonly parts?: readonly HandlePart[];
    /** 中心画成什么：不写 = 一个小方点；plus = 圆圈里一个加号（面朝相机；这副把手拖下去会多出一份：复制。user 2026-12-02「把中心那个黑点画成加号 同意，或者圆圈加号」）。 */
    readonly center?: "plus";
    /** 只有一种拖法的把手（不分三根轴）：画成橙、指着变黄（颜色的意思见画风的色板）。 */
    readonly single?: true;
    /** 分开那一家：几根箭头的方向（世界）。 */
    readonly splitDirs?: readonly Pt3[];
    /** 分开那一家：给了 = 每个方向一块实心楔子，底边沿它；没有 = 圆锥头的箭头。 */
    readonly splitWedgeAlong?: Pt3;
    /** dragRing 那一圈环的半径（世界长度）：环躺在 X、Y 张成的平面里。 */
    readonly dragRadius?: number;
}
export declare function handleAux(xg: HandleDraw): UxItem[];
