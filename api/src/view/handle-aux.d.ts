import type { AuxItem } from "../look/aux.ts";
import { type XformGizmoGeom } from "./transform-gizmo.ts";
/** 手柄的几样东西：不给 parts = 全画移动箭头 + 旋转环 + 缩放块 + 平面片 + 中心；视线环、等比块（2026-11-30）只有点名要的那一家画。 */
export type HandlePart = "arrows" | "rings" | "viewRing" | "uniform" | "cubes" | "planes" | "center";
/** 这一帧要画的手柄：几何（transform-gizmo.ts xformGizmoGeom 的输出）+ 悬停 / 拖着的那一个 + 画哪几样。 */
export interface HandleDraw extends XformGizmoGeom {
    readonly hot: string | null;
    readonly parts?: readonly HandlePart[];
}
export declare function handleAux(xg: HandleDraw): AuxItem[];
