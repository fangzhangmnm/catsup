import type { Call } from "../../document-model/undo/index.ts";
import { type PointerSample, type ToolClass, type ToolCtx, type ToolGesture } from "../../user-space/tools/tool.ts";
export type BevelKind = "edges" | "points";
/** 倒角的手势。keyboard = 键盘起手（不拾取）。倒不了（没选中该选的）= null，提示行说为什么。 */
export declare function startBevel(ctx: ToolCtx, at: PointerSample, kind: BevelKind, withFaceEdges: boolean, /** 按在选区外的一条边 / 一个点上 = 只倒它：那一行，和落定那一步里先把选区换成它的调用。 */ own?: {
    readonly row: number;
    readonly adopt: readonly Call[];
}): ToolGesture | null;
export declare const BEVEL_TOOL: ToolClass;
