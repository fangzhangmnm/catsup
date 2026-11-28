import type { EditMesh } from "../kernel/edit-mesh.ts";
export interface ExtrudeInput {
    readonly faces: readonly number[];
    readonly edges: readonly number[];
    readonly points: readonly number[];
}
export interface ExtrudeResult {
    /** 被复制的点（照冲刷的先后）和它们各自的新点，一一对上。 */
    readonly sources: readonly number[];
    readonly copies: readonly number[];
    /** 复制出来的面（照给的面的先后）、复制出来的边（照冲刷后的边的先后）、边界上长出来的四边形、单独的点连出来的线。 */
    readonly faces: readonly number[];
    readonly edges: readonly number[];
    readonly sides: readonly number[];
    readonly wires: readonly number[];
    /** 原来的删了没有（Blender 的 delorig）。没删 = 原来的面翻过来当底。 */
    readonly deletedOriginal: boolean;
}
/** 挤出（区域）= bmo_extrude_face_region_exec。面、边、点不是活的、给了两遍 = 命令那一层查（这里不再查）。 */
export declare function extrudeRegion(A: EditMesh, input: ExtrudeInput): ExtrudeResult;
/**
 * 每个被挤的点往哪「垂直」走（本地、单位长）：挤之前按原来的样子算。这不是 Blender 的（Blender 的 E 是挤完平移；沿法向是另一个操作 shrink / fatten），
 * 是老页面挤出手柄中心那一种拖法的读法（user 10-27「默认垂直」，10-28 晚改成手柄中心）原样搬来：
 *   有面 = 这个点所在的输入面的法向之和；只有边 = 每条输入边两侧面的法向平均、加到它的两头；只有点 = 连着它的面的法向之和。没有面、抵消了 = 本地 +Z。
 */
export declare function extrudeDirections(A: EditMesh, input: ExtrudeInput): Map<number, readonly number[]>;
