import type { EditMesh } from "../kernel/edit-mesh.ts";
import { type SubdivideFalloff } from "./subdivide-edges.ts";
/** 切出来的点怎么摆（Blender SUBD_RING_INTERP_*）：linear = 直线上；path = 沿着两圈中心之间的一条弯路（Blend Path，默认）；surface = 每条环上的边各自沿着两头的面弯（Blend Surface）。 */
export type EdgeringInterp = "linear" | "path" | "surface";
export interface EdgeringOptions {
    /** 每条切几刀（≥ 0；0 = 不切）。Blender number_cuts。 */
    readonly cuts: number;
    readonly interpolation?: EdgeringInterp;
    /** 弯多少（Blender smoothness，默认 1）。 */
    readonly smooth?: number;
    /** 截面大小沿着桥怎么变（Blender profile_shape，默认 smooth）和变多少（profile_shape_factor，默认 0 = 不变）。 */
    readonly profileShape?: SubdivideFalloff;
    readonly profileFactor?: number;
}
/** 做不了（Blender 的报错原样）。 */
export type EdgeringRefusal = "noEdgeRings" | "pairNotConnected" | "ringsNotConnected";
export declare class EdgeringRefused extends Error {
    readonly code: EdgeringRefusal;
    constructor(code: EdgeringRefusal);
}
/**
 * 沿一圈边细分（bmo_subdivide_edgering_exec）。edges = 环上的边。只看四条边以内、还有第二条环上的边的面。
 * 做不了 = 抛 EdgeringRefused（抛之前一格没写）。交回动过的面（原来的和切出来的）。
 */
export declare function subdivideEdgering(A: EditMesh, edges: readonly number[], o: EdgeringOptions): {
    readonly faces: number[];
};
