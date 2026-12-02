import { type PointerSample, type ToolCtx, type ToolGesture } from "../../user-space/tools/tool.ts";
export type BevelKind = "edges" | "points";
/** 倒角的手势。keyboard = 键盘起手（不拾取）。倒不了（没选中该选的）= null，提示行说为什么。 */
export declare function startBevel(ctx: ToolCtx, at: PointerSample, kind: BevelKind, withFaceEdges: boolean): ToolGesture | null;
