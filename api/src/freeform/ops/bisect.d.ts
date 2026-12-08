import type { EditMesh } from "../kernel/edit-mesh.ts";
export type BisectAxis = 0 | 1 | 2;
export interface BisectResult {
    /** 被切开的边有几条、被切开的面有几张（一张面切了两刀算一张）。 */
    readonly cutEdges: number;
    readonly cutFaces: number;
    /** 一头被挪到面上的点（切点和它重合）。 */
    readonly nudged: number;
    /** clear 清掉的。 */
    readonly gone: {
        readonly faces: number;
        readonly edges: number;
        readonly points: number;
    };
    /** 新长的点（切边的那一刀）、刀口的边（切面的那一刀）。clear 之后还活着的。 */
    readonly points: number[];
    readonly edges: number[];
}
export declare function bisectPlane(A: EditMesh, axis: BisectAxis, clear: 1 | -1 | null): BisectResult;
