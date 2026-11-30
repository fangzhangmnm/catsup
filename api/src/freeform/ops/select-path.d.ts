import type { MeshView } from "../kernel/edit-mesh.ts";
export interface PathParams {
    readonly faceStep: boolean;
    readonly topologyDistance: boolean;
}
/** BM_mesh_calc_path_vert：顺着边走；faceStep = 还能隔着四边以上的面走到不挨着的角。 */
export declare function pathPoints(m: MeshView, src: number, dst: number, p: PathParams): number[] | null;
/** BM_mesh_calc_path_edge：顺着共用的点走到别的边（不往回走上一条边那头、不压到走过的点上）；faceStep = 改成隔着面走（走出边环那样的一排），裸线照旧顺着点。 */
export declare function pathEdges(m: MeshView, src: number, dst: number, p: PathParams): number[] | null;
/** BM_mesh_calc_path_face：隔着边走到挨着的面；faceStep = 还能隔着共用的点走。代价量面心到面心，两头的面不算自己那一半。 */
export declare function pathFaces(m: MeshView, src: number, dst: number, p: PathParams): number[] | null;
export type PathKind = "point" | "edge" | "face";
/** 交回 src 和 dst 之间的那一片（这一种的行号，升序）；两头不连着 = null。 */
export declare function pathRegion(m: MeshView, kind: PathKind, src: number, dst: number): number[] | null;
