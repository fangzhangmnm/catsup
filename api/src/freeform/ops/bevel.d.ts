import type { EditMesh } from "../kernel/edit-mesh.ts";
export interface BevelResult {
    /** 新长出来的面（倒角带 + 角上的补片），照建的先后。 */
    readonly faces: readonly number[];
    /** 圆角中间的纵向边（段数 > 1 时；胶水写成平滑）。 */
    readonly smoothEdges: readonly number[];
    /** 实际用的宽度（米）；被夹过 = 比要的小。 */
    readonly width: number;
    readonly clamped: boolean;
    /** 没倒的边 / 点（不是两边都是面、端点四周没围满一圈面）。 */
    readonly skipped: number;
}
/** 倒边（Blender bmo_bevel，affect = edges）。width（米）、segments 1–64。边不是活的、给了两遍 = 命令那一层查。 */
export declare function bevelEdges(A: EditMesh, edges: readonly number[], width: number, segments?: number): BevelResult;
/** 倒点（Blender bmo_bevel，affect = vertices）：选的点在连着的每条边上离它 width 处切一刀，角换成一张补片。四周没围满一圈面的点跳过。 */
export declare function bevelVerts(A: EditMesh, points: readonly number[], width: number): BevelResult;
