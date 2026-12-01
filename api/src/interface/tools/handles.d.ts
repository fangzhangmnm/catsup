import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import type { PointerFrame, Viewport } from "../../systems/pointer-frame/index.ts";
import { type AxisName, type XformGizmo, type XformHandle } from "../../view/transform-gizmo.ts";
import type { HandleDraw } from "../../view/handle-aux.ts";
import type { ToolCtx } from "./tool.ts";
/** 哪一家：移动 / 旋转 / 缩放 / 挤出（箭头 + 中心）/ 变换（三家合租）。 */
export type HandleFamily = "move" | "rotate" | "scale" | "pull" | "transform";
/** 变换那一家抓到的把手做哪种：m / 平面片 / 中心 = 挪，r = 转，s / su = 缩（老的 mesh-handles.ts OP_OF 原样）。 */
export type HandleOp = "move" | "rotate" | "scale";
/** 按下抓到的把手：axis = 只沿 / 绕这根（世界、单位长）；plane = 只在这个面里（它的法向）；两个都没有 = 中心（这把工具的默认做法）。say = 提示行里怎么说。 */
export interface Grip {
    readonly id: XformHandle | "mc";
    readonly axis: Pt3 | null;
    readonly plane: Pt3 | null;
    readonly say: string; /** 变换那一家：这个把手做哪种；别的家 = 没有（做哪种看工具）。 */
    readonly op?: HandleOp;
}
export type Orient = "object" | "world" | "normal";
/** 这一刻的手柄（和相机无关的那一半）：哪一家、原点、三根轴、悬停 / 正抓着的那个。画的时候 handleDraw 按相机算像素尺寸。 */
/** 工具挂的手柄（大刀第四十七刀，统筹定的「甲」）：哪一家 + 这一刻的原点和三根轴由工具交（有选区才有；没有 = null）。底座只画、只抓把手，不读网格。 */
export interface ToolHandles {
    readonly family: HandleFamily;
    gizmo(ctx: ToolCtx, orient: Orient): HandleGizmo | null;
}
/** 工具交的手柄：原点 + 三根轴，外加这一次提供哪几种操作（不给 = 这一家全有）。选区只有一个点时变换工具只给「挪」——转和缩绕的就是这个点本身，做了等于没做（2026-11-30，user「对于点的情况能不能把rotate scale不显示」）。
 *  只筛变换那一家（别的家一个把手一种做法，操作看工具）。 */
export interface HandleGizmo extends XformGizmo {
    readonly ops?: readonly HandleOp[];
}
export interface HandleFrame {
    readonly family: HandleFamily;
    readonly origin: Pt3;
    readonly axes: Readonly<Record<AxisName, Pt3>>;
    readonly hot: string | null;
    readonly ops?: readonly HandleOp[];
}
/** 按下处抓到哪个把手（按 TIER 一档一档比，档里屏距最近）；没抓到 = null。 */
export declare function gripAt(g: HandleGizmo, family: HandleFamily, pf: PointerFrame, vp: Viewport, sx: number, sy: number): Grip | null;
/** 下一个朝向（物件 → 世界 → 法向 → 物件）和提示行那一句。 */
export declare function nextOrient(cur: string): {
    orient: Orient;
    say: string;
};
/** 手柄刚出来时提示行那一句。 */
export declare function handlesSay(family: HandleFamily): string;
/** 点了别处、手柄收起之后，还有选区时提示行那一句。 */
export declare const TAP_SAY = "\u9009\u4E2D\u4E86\uFF1B\u518D\u70B9\u4E00\u4E0B\u9009\u4E2D\u7684\u4E1C\u897F = \u51FA\u624B\u67C4\uFF08\u5FEB\u901F\u70B9\u4E24\u4E0B = \u53CC\u51FB\uFF0C\u90A3\u662F\u53E6\u4E00\u56DE\u4E8B\uFF09";
/** 这一帧画什么：按相机算像素尺寸（xformGizmoGeom），带上这一家画哪几样。 */
export declare function handleDraw(h: HandleFrame, pf: PointerFrame, vp: Viewport): HandleDraw;
