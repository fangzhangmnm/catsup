import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import type { PointerFrame, Viewport } from "../../systems/pointer-frame/index.ts";
import { type AxisName, type XformGizmo, type XformHandle } from "../../view/transform-gizmo.ts";
import type { HandleDraw } from "../../view/handle-aux.ts";
import type { PointerSample, ToolCtx } from "./tool.ts";
/** 哪一家：移动 / 旋转 / 缩放 / 挤出（箭头 + 中心）/ 变换（三家合租）。 */
/** plus = 只有一个圆圈加号（UX 表第 75 件，2026-12-02；user「环切如果有选择边的话是有一个小加号的圆钮，按一下切，或者是一个可以拖动的东西」「圆圈里一个加号你做一下，全家统一」）：
 *  按住拖 = 这把工具定量；点一下 = 这把工具用默认的量做一次（别的家点一下把手 = 换朝向）。环切挂它；复制的把手中心画的是同一个圆圈加号。
 *  plusSlide = 圆圈加号 + 两边沿 ±X 的两根箭头（user 2026-12-03「加号旁边能不能加左右移动的箭头，然后箭头拖动preview，加号commit」）：拖箭头 = 预览，点加号 = 落定。环切挂它（X = 那条边的方向）。
 *  split = 从一点往外分开的几根箭头（方向由工具交：HandleGizmo.dirs）；抓任意一根都一样，拖 = 沿那一根往外（user 2026-12-03 倒角：「两根往外分的箭头……意思是『这条边要裂成两条』。拖任意一根 = 宽度」）。倒角挂它。
 *  arrow = 只有一根法向的箭头（2026-12-08，膨胀 / 收缩；挤出那一家去掉圆点：每个点各沿各的法向走，没有「任意拖」）：拖 = 沿法向定量。
 *  ring = 只有一圈环，躺在选区的平面里（垂直于法向）、和选区一样大（user 2026-12-02「插入应该是一个环，你可以往两个方向拖」、12-03「插入的环能不能和选区一样大而且是3d的」）：抓住环往里、往外拖 = 这把工具定量。插入挂它。 */
export type HandleFamily = "move" | "rotate" | "scale" | "pull" | "arrow" | "transform" | "plus" | "plusSlide" | "ring" | "split";
/** 点一下把手是这把工具的事（不是换朝向）的那几家。 */
export declare const TAP_ACTS: ReadonlySet<HandleFamily>;
/** 没有朝向可换的那几家（挤出永远朝法向；环面朝相机）：点一下把手 = 取消这一下，什么都不做。 */
export declare const FIXED_ORIENT: ReadonlySet<HandleFamily>;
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
/** 朝向（每把工具各记各的，user 2026-12-03）：axes = 坐标架（坐标架工具还没做，这一档在仪表盘上灰着；真读到 = 照物体）。 */
export type Orient = "axes" | "object" | "world" | "normal";
/** 变换中心（user 10-26 定的词；每把工具各记各的）：object = 物体（这一层的原点）、center = 中间（包围盒的中心；只选着一个部件 = 它的原点，第 6 刀）、bottom = 底面中间。把手摆在变换中心上（照 Blender）。 */
export type Pivot = "object" | "center" | "bottom";
/** 这一刻的手柄（和相机无关的那一半）：哪一家、原点、三根轴、悬停 / 正抓着的那个。画的时候 handleDraw 按相机算像素尺寸。 */
/** 工具挂的手柄（大刀第四十七刀，统筹定的「甲」）：哪一家 + 这一刻的原点和三根轴由工具交（有选区才有；没有 = null）。底座只画、只抓把手，不读网格。 */
export interface ToolHandles {
    readonly family: HandleFamily;
    gizmo(ctx: ToolCtx, orient: Orient, pivot: Pivot): HandleGizmo | null;
    /** 改轴时点了一下（UX 表第 76 件，2026-12-03）：照点中的东西给新的变换中心、朝向（点 = 只挪中心；边 = 中心在边上、最贴着这条边的那根轴顺着边；面 = 中心在点中处、Z = 面的法向）。
     *  cur = 这一刻的手柄（已经带着改过的轴）。点空 / 认不出 = null。不写 = 这一家没法改轴。读网格的事归引擎（自由建模 = handle-gizmo.ts 的 freeformAlignTo）。 */
    alignTo?(ctx: ToolCtx, at: PointerSample, cur: HandleGizmo): CustomFrame | null;
    /** 这副把手拖下去不是这一家平常的意思：copy = 复制出一份再照这个把手做（复制工具挂的变换那一整家）。写了 = 把手的中心画成圆圈加号、提示行照这个意思说
     *  （user 2026-12-02「复制的gizmos要披露是复制，不要和变换搞混」）。有哪几种归交互；记号长什么样归画风。 */
    readonly purpose?: HandlePurpose;
}
export type HandlePurpose = "copy";
/** 改过的轴（UX 表第 76 件；讨论 = ai-docs/talks/20261203-gizmo-axis-edit.md）：只活在这一次变换里——落定、换选区、换工具、没手势时按 Esc = 没了（底座管）。
 *  origin = 改过的变换中心（世界）；axes = 改过的三根轴（世界、单位长、右手系）。null = 那一样照规则档。不进配置、不进文件。 */
export interface CustomFrame {
    readonly origin: Pt3 | null;
    readonly axes: Readonly<Record<AxisName, Pt3>> | null;
}
/** 工具交的手柄：原点 + 三根轴，外加这一次提供哪几种操作（不给 = 这一家全有）。选区只有一个点时变换工具只给「挪」——转和缩绕的就是这个点本身，做了等于没做（2026-11-30，user「对于点的情况能不能把rotate scale不显示」）。
 *  只筛变换那一家（别的家一个把手一种做法，操作看工具）。 */
export interface HandleGizmo extends XformGizmo {
    readonly ops?: readonly HandleOp[]; /** 环那一家：环的半径（世界长度；环躺在 X、Y 平面里，Z = 法向）。不给 = 屏幕上固定大小（和变换把手的环一样大）。 */
    readonly radius?: number;
    /** 分开那一家：几根箭头的方向（世界、单位长），从原点往外。 */ readonly dirs?: readonly Pt3[];
    /** 分开那一家：给了 = 每个方向画成一块实心的楔子（三角），底边沿这个方向（倒角 = 边）；不给 = 圆锥头的箭头。 */ readonly wedgeAlong?: Pt3;
}
export interface HandleFrame {
    readonly family: HandleFamily;
    readonly origin: Pt3;
    readonly axes: Readonly<Record<AxisName, Pt3>>;
    readonly hot: string | null;
    readonly ops?: readonly HandleOp[];
    readonly purpose?: HandlePurpose;
    readonly radius?: number;
    readonly dirs?: readonly Pt3[];
    readonly wedgeAlong?: Pt3;
}
/** 按下处抓到哪个把手（按 TIER 一档一档比，档里屏距最近）；没抓到 = null。 */
export declare function gripAt(g: HandleGizmo, family: HandleFamily, pf: PointerFrame, vp: Viewport, sx: number, sy: number): Grip | null;
/** 下一个朝向（物体 → 世界 → 法向 → 物体；坐标架那一档没做，不在轮换里）和提示行那一句。 */
export declare function nextOrient(cur: string): {
    orient: Orient;
    say: string;
};
/** 助残 gizmo 刚出来时提示行那一句。 */
export declare function handlesSay(family: HandleFamily, purpose?: HandlePurpose): string;
export declare function handleDraw(h: HandleFrame, pf: PointerFrame, vp: Viewport): HandleDraw;
