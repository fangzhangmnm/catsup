import type { Guid } from "../../../document-model/asset-workpiece/index.ts";
import type { OptionValue } from "../../../controller/tool-options.ts";
import type { PointerSample, ToolClass, ToolCtx, ToolPremise } from "../tool.ts";
export declare const PAINT_PEN = "paint_pen", PAINT_ERASER = "paint_eraser", EYEDROPPER = "eyedropper";
/** 快捷按键面板上的动作（和键表进同一个门）：画笔 / 橡皮切换（E）。吸管第 60 刀起在左栏。 */
export declare const PAINT_TOGGLE_ERASER = "paint.toggle_eraser";
type Ray3 = {
    readonly origin: readonly [number, number, number];
    readonly dir: readonly [number, number, number];
};
/** 屏幕上一点 → 这一层的定义自己坐标里的一条射线。 */
export declare function layerRayOf(ctx: ToolCtx, at: PointerSample, x?: number, y?: number): Ray3 | null;
export declare function seenRayOf(ctx: ToolCtx, at: PointerSample, x?: number, y?: number): Ray3 | null;
export declare const hexToRgb: (h: OptionValue) => [number, number, number];
/** 画笔、橡皮、油漆桶（./bucket.ts）共用的前提（第 21 刀）：这一层不是网格体 / 没有画布 / 画布在解开 = 不能画。 */
export declare function brushPremise(ctx: ToolCtx): ToolPremise | null;
/** 画笔、油漆桶的前提：橡皮的那几样，加上「锁着不透明度的空白图层」——锁着只改已有像素的颜色，空白的一个都没有。橡皮不问这一条：锁不管它。 */
export declare function paintPremise(ctx: ToolCtx): ToolPremise | null;
/** 锁着的图层上跳过了没铺过的面时说的一句；没有 = undefined。 */
export declare const lockedSaid: (comments: readonly {
    readonly code: string;
}[]) => string | undefined;
/** 这一下画完，画布刚长过改分辨率的上限（4096 × 4096 个 texel）= 提示一句，不拦（user 2026-12-17：「建议不拦笔，只提示一句……同意」；绘制工单第 89 刀）。
 *  起手时叫，交回的函数落定之后问。只在长过去的那一下说：之后每一笔都说会盖掉别的提示。 */
export declare function canvasGrewTooBig(ctx: ToolCtx, layer: Guid, target: string): () => string | undefined;
export declare const PAINT_PEN_TOOL: ToolClass;
export declare const PAINT_ERASER_TOOL: ToolClass;
export declare const EYEDROPPER_TOOL: ToolClass;
export declare const PAINT_TOOLS: readonly ToolClass[];
/** 进一个模式拿哪一把（user 12-13「每个模式进去是选默认（鼠标，画笔），而不是记上次工具」）。 */
export declare const PAINT_DEFAULT_TOOL = "paint_pen";
export {};
