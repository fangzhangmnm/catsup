import type { EditMesh } from "../kernel/edit-mesh.ts";
export interface DissolveLimitOptions {
    /** 两张面的法向差不到这个角度（弧度）才并、点上拐不到这个角度才去掉（angle_limit；默认 5 度，同 Blender；封顶 90 度）。 */
    readonly angleLimit?: number;
    /** 正好两条边的点一律去掉，不看角度（use_dissolve_boundaries「All Boundaries」；默认关）。 */
    readonly dissolveBoundaries?: boolean;
    /** 两张面绕着这条边的方向对不上（法向一正一反）= 当分界、不并（delimit 里的 Normal；默认开，同 Blender）。 */
    readonly delimitNormal?: boolean;
    /** 别的分界（接缝、棱、两边材质不一样）：这条正好两张面的边算不算分界。不给 = 都不算。 */
    readonly isDelimiter?: (edge: number, faceA: number, faceB: number) => boolean;
}
export interface DissolveLimitResult {
    /** 并成的面（还活着的；Blender 的 region.out）。 */
    readonly faces: number[];
    /** 并了几次面、去掉了几个点。 */
    readonly joined: number;
    readonly points: number;
}
/** 有限溶解（BM_mesh_decimate_dissolve_ex）：edges 里几乎共面的边两边的面并起来；然后 points 里几乎在一条直线上（并且两边的面几乎共面）的正好两条边的点去掉。 */
export declare function dissolveLimit(A: EditMesh, edges: readonly number[], points: readonly number[], o?: DissolveLimitOptions): DissolveLimitResult;
