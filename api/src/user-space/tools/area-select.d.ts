import type { PointerSample, ToolCtx, ToolGesture } from "./tool.ts";
/** 拖出一块区域的三种样子（配置表「空处拖」的三档）。 */
export type AreaShape = "box" | "lasso" | "circle";
/** shape 不给 = 照这把工具那一行的「空处拖」。 */
export declare function areaSelectGesture(ctx: ToolCtx, at: PointerSample, shape?: AreaShape): ToolGesture | null;
