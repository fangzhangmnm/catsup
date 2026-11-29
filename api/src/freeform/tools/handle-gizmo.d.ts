import type { XformGizmo } from "../../view/transform-gizmo.ts";
import type { Orient } from "../../interface/tools/handles.ts";
import type { ToolCtx } from "../../interface/tools/tool.ts";
/** 这一刻的手柄：有选区才有（开没开归底座问）。原点 = 选区的点的平均（世界）；轴 = 朝向。 */
export declare function freeformGizmo(ctx: ToolCtx, orient: Orient): XformGizmo | null;
