import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import { type ToolCtx } from "../../user-space/tools/tool.ts";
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
/** 包住这一层选区的球（世界）：中心 = 选区的点的平均，半径 = 离中心最远的那个点。没有选区、不是自由建模的几何 = null。
 *  钉在三维位置上的页拿它当钉子（UX 表第 74 件，2026-12-02，Claude Fable 5.2）：球里面是选区，页贴在球外面。 */
export declare function selectionSphere(ctx: ToolCtx): {
    center: Pt3;
    radius: number;
    extent: Pt3[];
} | null;
