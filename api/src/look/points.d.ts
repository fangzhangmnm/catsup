import type { OverlayCtx, PointLook, PointSlot, SoftEdgeLook } from "../minccino/index.ts";
/** 这一帧每种点的画法（交给渲染引擎的 FrameInput.pointLook）。 */
export declare function pointLooks(ctx: OverlayCtx): Readonly<Record<PointSlot, PointLook>>;
/** 这一帧软边淡线的画法（交给渲染引擎的 FrameInput.softEdgeLook）。 */
export declare function softEdgeLook(ctx: OverlayCtx): SoftEdgeLook | null;
