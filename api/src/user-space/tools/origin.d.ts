import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import { type Xform } from "../../utilities/exact-math/vec3.ts";
import { type ToolClass, type ToolCtx } from "./tool.ts";
/** 原点工具对着的那一个物体。owner = 摆着它的那一层的定义；part = 那一份部件；asset = 它摆的定义；W = 这一份摆在世界里的矩阵（定义自己的坐标 → 世界）。 */
interface Target {
    readonly owner: Guid;
    readonly part: string;
    readonly asset: Guid;
    readonly W: Xform;
    readonly Winv: Xform;
}
/** 这一刻原点工具对着谁；对不着 = null（场景的根、这一层走不通）。 */
export declare function originTarget(ctx: ToolCtx): Target | null;
/** 原点工具（左栏第四组那一格，和坐标架合租）。 */
export declare const ORIGIN_TOOL: ToolClass;
export {};
