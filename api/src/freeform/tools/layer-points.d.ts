import type { Guid } from "../../../lib/asset-workpiece/index.ts";
import type { Pt3 } from "../../../lib/exact-math/vec3.ts";
import type { ToolCtx } from "../../tools/tool.ts";
export declare const MICRO = 1000000;
export type M34 = number[];
export declare const applyM: (m: M34, p: Pt3) => Pt3;
export declare function invM(m: M34): M34;
/** 这一层的几何：这一份摆放的矩阵。不是自由建模的几何 = null。 */
export declare function layerGeom(ctx: ToolCtx): {
    layer: Guid;
    M: M34;
} | null;
/** 选区（点 / 边 / 面）→ 点的行号（升序、不重）。 */
export declare function pointsOf(ctx: ToolCtx, layer: Guid, sel: {
    point: readonly number[];
    edge: readonly number[];
    face: readonly number[];
}): number[];
