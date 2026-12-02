import type { HandleGizmo, Orient } from "../../user-space/tools/handles.ts";
import type { ToolCtx } from "../../user-space/tools/tool.ts";
/** 这一刻的手柄：有选区才有（开没开归底座问）。原点 = 选区的点的平均（世界）；轴 = 朝向。
 *  选区只有一个点 = 只给「挪」：转和缩绕的就是这个点，做了等于没做（2026-11-30，user「对于点的情况能不能把rotate scale不显示」）。 */
export declare function freeformGizmo(ctx: ToolCtx, orient: Orient): HandleGizmo | null;
