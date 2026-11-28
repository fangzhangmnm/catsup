import type { EditMesh } from "../kernel/edit-mesh.ts";
type V3 = [number, number, number];
/** 面的法向（Newell，归一）。 */
export declare function faceNormal(A: EditMesh, f: number): V3;
/** 拿网切面（BM_face_split_edgenet）。net = 网里的边（不在这张面上；可以是只有线的边）。交回新面（没建出来 = 空，原面不动；建出来了 = 原面删掉）。 */
export declare function faceSplitEdgenet(A: EditMesh, f: number, net: readonly number[]): number[];
/** 孤岛连出去（BM_face_split_edgenet_connect_islands，use_partial_connect = true，同刀）。交回 net = 原来的网（照先后；拆点时重建过的边换成新行）、added = 新连的线；没有孤岛 = added 空。 */
export declare function connectIslands(A: EditMesh, f: number, netInit: readonly number[]): {
    readonly net: number[];
    readonly added: number[];
};
export {};
