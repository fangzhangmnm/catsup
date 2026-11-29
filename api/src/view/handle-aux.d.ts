import type { Pt3 } from "../utilities/exact-math/vec3.ts";
import type { AuxItem } from "../look/aux.ts";
import type { XformGizmoGeom } from "./transform-gizmo.ts";
/** 手柄的几样东西：不给 parts = 全画（移动箭头 + 旋转环 + 缩放块 + 平面片 + 中心）。 */
export type HandlePart = "arrows" | "rings" | "cubes" | "planes" | "center";
/** 这一帧要画的手柄：几何（transform-gizmo.ts xformGizmoGeom 的输出）+ 等比块的位置（屏幕把手，没有 = 不画）+ 悬停 / 拖着的那一个 + 画哪几样。 */
export interface HandleDraw extends XformGizmoGeom {
    readonly uniform?: Pt3 | null;
    readonly hot: string | null;
    readonly parts?: readonly HandlePart[];
}
export declare function handleAux(xg: HandleDraw): AuxItem[];
