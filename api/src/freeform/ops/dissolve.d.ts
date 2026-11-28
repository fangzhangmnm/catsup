import type { EditMesh } from "../kernel/edit-mesh.ts";
type V3 = readonly [number, number, number];
/** 两个向量的夹角（angle_v3v3 那一族：先归一，长度是零当 0）。 */
export declare function angle(a: V3, b: V3): number;
/** 一张面的法向（BM_face_calc_normal：一圈点的 Newell 法向归一；面积是零 = 0 0 0）。 */
export declare function faceNormal(A: EditMesh, f: number): V3;
/** 走这条边的角（BMesh 的 radial：边上的 loop）。 */
export declare function loopsOfEdge(A: EditMesh, e: number): number[];
export interface DissolveVertsOptions {
    /** 先把点从周围的面上切成三角形的尖再溶（Blender 的 use_face_split；默认关）：周围的面不会并成一张大的。 */
    readonly faceSplit?: boolean;
    /** 边界上的点：切完把它连同那几个尖一起删掉，边界往里缩（use_boundary_tear；默认关）。 */
    readonly boundaryTear?: boolean;
}
/** 溶解点（bmo_dissolve_verts_exec）。交回改没改。正好两条边的点 = 去掉、两条边并成一条；别的点 = 隔着它的每条边把两边的面并起来，点自己最后没了。 */
export declare function dissolveVerts(A: EditMesh, verts: readonly number[], o?: DissolveVertsOptions): boolean;
export interface DissolveEdgesOptions {
    /** 溶完边，把因此只剩两条边的点也溶掉（use_verts；默认开，同 Blender 的溶解边）。 */
    readonly useVerts?: boolean;
    /** 先把边两头的点从别的面上切成三角形的尖（use_face_split；默认关）。 */
    readonly faceSplit?: boolean;
    /** 点上两条边拐得超过这个角度（弧度）就不溶这个点（angle_threshold；默认 π = 不限）。0 = 一个点都不溶。 */
    readonly angleThreshold?: number;
}
/** 溶解边（bmo_dissolve_edges_exec；交回改没改）：每条两边正好各一张面的边，把两张面并成一张；边上没有面、只有一张、多于两张的不动。 */
export declare function dissolveEdges(A: EditMesh, edges: readonly number[], o?: DissolveEdgesOptions): boolean;
export interface DissolveFacesOptions {
    /** 并完，把因此只剩两条边的点也溶掉（use_verts；默认关，同 Blender 的溶解面）。 */
    readonly useVerts?: boolean;
}
/** 溶解面（bmo_dissolve_faces_exec）：给的面里隔着「正好两张面的边」连着的算一片，每一片（两张以上）并成一张。并不了的那一片不动。交回并成的面。 */
export declare function dissolveFaces(A: EditMesh, faces: readonly number[], o?: DissolveFacesOptions): number[];
export {};
