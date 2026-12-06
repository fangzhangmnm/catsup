import { type ToolClass } from "./tool.ts";
import type { TransformElements } from "./transform-elements.ts";
/** 变换这一族工具。elements = 管这一层的图元的那一家引擎交的那一半（总接线递进来；现在是自由建模的）。 */
export declare function makeTransformTools(E: TransformElements): readonly ToolClass[];
