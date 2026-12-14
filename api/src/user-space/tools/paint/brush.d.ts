import type { ToolClass } from "../tool.ts";
export declare const PAINT_PEN = "paint_pen", PAINT_ERASER = "paint_eraser", EYEDROPPER = "eyedropper";
/** 快捷按键面板上的两个动作（和键表进同一个门）：画笔 / 橡皮切换（E）、吸管（Shift+X、I）。 */
export declare const PAINT_TOGGLE_ERASER = "paint.toggle_eraser", PAINT_EYEDROPPER = "modal:eyedropper";
export declare const PAINT_PEN_TOOL: ToolClass;
export declare const PAINT_ERASER_TOOL: ToolClass;
export declare const EYEDROPPER_TOOL: ToolClass;
export declare const PAINT_TOOLS: readonly ToolClass[];
/** 进一个模式拿哪一把（user 12-13「每个模式进去是选默认（鼠标，画笔），而不是记上次工具」）。 */
export declare const PAINT_DEFAULT_TOOL = "paint_pen";
