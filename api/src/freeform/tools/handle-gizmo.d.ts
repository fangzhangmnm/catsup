import type { CustomFrame, HandleGizmo, Orient, Pivot } from "../../user-space/tools/handles.ts";
import type { PointerSample, ToolCtx } from "../../user-space/tools/tool.ts";
/** 这一刻的手柄 = 「三根轴朝哪、绕哪一点」的唯一来处（2026-12-03，UX 表第 85 件）：有选区才有。把手、X / Y / Z 键、变换工具绕的那一点都问这里。
 *  轴 = 朝向（只从选区算，不看变换中心）；原点 = 变换中心：物体 = 这一层的原点；中间 = 选中的点的包围盒的中心；底面中间 = 包围盒背着 Z 的那一面的中心。
 *  包围盒照朝向的那三根轴量（user 12-03「照着你选的朝向啊」）；不用点的平均（user 12-03：会被细分带偏）。
 *  选区只有一个点 = 只给「挪」：转和缩绕的就是这个点，做了等于没做（2026-11-30，user「对于点的情况能不能把rotate scale不显示」）。 */
export declare function freeformGizmo(ctx: ToolCtx, orient: Orient, pivot?: Pivot): HandleGizmo | null;
/** 改轴时点了一下（ToolHandles.alignTo；UX 表第 76 件）：点 = 只挪中心（落在那个点上）；边 = 中心落在边上离点中处最近的那一点，最贴着这条边的那根轴顺着边、另两根跟着转正；
 *  面 = 中心在点中处，Z = 面的法向（朝外），X = 原来的 X 去掉法向那一份。点中的不是这一层的图元（别的部件）= 只把中心挪到点中处。点空 = null。 */
export declare function freeformAlignTo(ctx: ToolCtx, at: PointerSample, cur: HandleGizmo): CustomFrame | null;
