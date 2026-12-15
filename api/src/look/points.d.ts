import type { EditLineLook, OverlayCtx, PointLook, PointSlot, SoftEdgeLook } from "../minccino/index.ts";
/** 这一帧每种点的画法（交给渲染引擎的 FrameInput.pointLook）。 */
export declare function pointLooks(ctx: OverlayCtx): Readonly<Record<PointSlot, PointLook>>;
/** 这一帧软边淡线的画法（交给渲染引擎的 FrameInput.softEdgeLook）：每个画风都画，色板的 softEdge、不透明（按画风名字的覆盖表一直是空的，2026-12-10 退了）。 */
export declare function softEdgeLook(ctx: OverlayCtx): SoftEdgeLook | null;
/** 这一帧编辑线的颜色（交给渲染引擎的 FrameInput.editLineLook）。 */
export declare function editLineLook(ctx: OverlayCtx): EditLineLook;
