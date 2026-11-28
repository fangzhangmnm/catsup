import type { EditMesh } from "../kernel/edit-mesh.ts";
/** 刀点：在一个老点上 / 在一条老边上 t 处（从这条边写的第一个点量，0 < t < 1）/ 在一张面里（米）。 */
export type KnifeVert = {
    readonly point: number;
} | {
    readonly edge: number;
    readonly t: number;
} | {
    readonly face: number;
    readonly at: readonly [number, number, number];
};
/** 刀线：两头是第几个刀点、在哪张面里（Blender kfe->basef）。 */
export interface KnifeEdge {
    readonly a: number;
    readonly b: number;
    readonly face: number;
}
export interface KnifeNet {
    readonly verts: readonly KnifeVert[];
    readonly edges: readonly KnifeEdge[];
}
export interface KnifeResult {
    /** 每个刀点落成的点（没用上的 = −1）。 */
    readonly points: readonly number[];
    /** 刀落下去之后留着的刀线（成了面的边），和它在哪张面里切的。 */
    readonly cutEdges: readonly {
        readonly edge: number;
        readonly face: number;
    }[];
    /** 孤岛连出去补的线。 */
    readonly bridges: readonly number[];
    /** 切出来的面（每张被切的面换成的那几张）。 */
    readonly faces: readonly number[];
}
/** 落刀（knife_make_cuts）。网不对（刀点不是活的、t 不在 (0, 1)、刀线的两头不在它说的那张面上、两头是同一个刀点）= 抛，抛之前一格不写。 */
export declare function knifeCut(A: EditMesh, net: KnifeNet): KnifeResult;
