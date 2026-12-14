import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { ApiCall } from "../../systems/api/index.ts";
import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import type { AxisName } from "../../view/transform-gizmo.ts";
import type { CustomFrame, HandleGizmo } from "./handles.ts";
import type { PointerSample, ToolCtx } from "./tool.ts";
/** 3 × 4 行优先的矩阵。 */
export type M34 = readonly number[];
export interface ElementRows {
    readonly point: readonly number[];
    readonly edge: readonly number[];
    readonly face: readonly number[];
}
export interface TransformElements {
    /** 这几个点、边、面带着动的点：行号（升序、不重）和它们在这份几何自己的坐标里的位置（米）。这一层不是这一家的几何 = null。 */
    points(ctx: ToolCtx, layer: Guid, sel: ElementRows): {
        readonly rows: readonly number[];
        readonly local: readonly Pt3[];
    } | null;
    /** 朝向「法向」那一档的三根轴（世界、单位长、右手系）：Z = 选中的东西的法向。说不出 = null（照物体那一档）。toWorld = 这一层摆在世界里的矩阵。 */
    normalAxes(ctx: ToolCtx, layer: Guid, toWorld: M34, sel: ElementRows): Readonly<Record<AxisName, Pt3>> | null;
    /** 改轴时点了一下（ToolHandles.alignTo）：照点中的图元给新的变换中心、朝向。 */
    alignTo(ctx: ToolCtx, at: PointerSample, cur: HandleGizmo): CustomFrame | null;
    /** 挪、转、缩说不成（这一层自己被不均匀地缩过，世界里的转和缩到了这一层里带切变）时，只对这几个点照矩阵做的那条调用。xform = 这份几何自己的坐标里的 3 × 4。 */
    matrixCall(layer: Guid, rows: readonly number[], xform: M34): ApiCall;
    /** 保持 UV（绘制工单第 25 刀）：这一家自己的调用里会挪点的那几条带上 Correct Face Attributes；不是这一家的、不挪点的原样交回。 */
    correctFaceAttributes(call: ApiCall): ApiCall;
    /** 软选择：按下那一刻备好（每个没选中的点离选区多远）。这一层没有这回事 = null。viewDir = 按下那条视线的方向（按视线投影那个选项用）。 */
    soft(ctx: ToolCtx, layer: Guid, toWorld: M34, rows: readonly number[], viewDir: Pt3): SoftSelection | null;
    /** 沿边滑：按下那一刻备好轨道。world = rows 各自在世界里的位置；primary = 离按下处最近的那个点（world 里的下标）。这一层没有这回事 = null。 */
    slide(ctx: ToolCtx, layer: Guid, toWorld: M34, rows: readonly number[], world: readonly Pt3[], primary: number): EdgeSlide | null;
}
export interface SoftSelection {
    /** 这一帧：半径以内、跟着动的那些没选中的点，各自照系数 w（0 到 1）做 xf(w) 之后摆到哪——交回一条调用（一个都没带动 = null）和带动了几个。
     *  选中的点不在里面（它们归 selection.transform）。 */
    frame(radius: number, falloff: string, xf: (w: number) => M34): {
        readonly call: ApiCall | null;
        readonly count: number;
    };
    /** 最近一次 frame 带动的点里有没有这一行（吸附时不吸跟着动的点）。 */
    has(row: number): boolean;
}
export interface EdgeSlide {
    /** 这一帧：照光标（start = 按下那一下）或者打的数（0 到 1）沿轨道走多少。还说不出（没拖出方向、这个点没有能滑的边）= { say }。 */
    frame(s: PointerSample, start: PointerSample, typed: number | null): {
        readonly t: number;
        readonly calls: readonly ApiCall[];
    } | {
        readonly say: string;
    };
    /** 轨道挑好之后照比例 t 走要交的调用；还没挑 = null。 */
    at(t: number): readonly ApiCall[] | null;
}
