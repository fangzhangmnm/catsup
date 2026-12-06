import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import type { ToolCtx } from "./tool.ts";
/** 一个直接部件：guid、它摆在世界里的矩阵（3 × 4 行优先）、里面的点（世界；没有几何 = 它的原点）。 */
export interface PartCloud {
    readonly guid: string;
    readonly W: number[];
    readonly points: readonly Pt3[];
}
/** 这一层（ctx.layerPath）的这几个直接部件，照给的先后；摆在世界里的矩阵问不到的跳过。 */
export declare function partsCloud(ctx: ToolCtx, guids: readonly string[]): PartCloud[];
