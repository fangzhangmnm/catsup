import type { OverlayCtx, PointLook, PointSlot } from "../minccino/index.ts";
/** 这一帧每种点的画法（交给渲染引擎的 FrameInput.pointLook）。 */
export declare function pointLooks(ctx: OverlayCtx): Readonly<Record<PointSlot, PointLook>>;
