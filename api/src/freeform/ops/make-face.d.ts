import type { EditMesh, MeshComment, MeshView } from "../kernel/edit-mesh.ts";
export interface FaceSel {
    readonly faces: readonly number[];
    readonly edges: readonly number[];
    readonly points: readonly number[];
}
export type FacePlan = {
    readonly kind: "fill";
    readonly ring: readonly number[];
} | {
    readonly kind: "ring";
    readonly ring: readonly number[];
} | {
    readonly kind: "edge";
    readonly a: number;
    readonly b: number;
};
/** 做不成的原因 = 代号 + 字段（统筹 11-26 批的六个 + 表外暂定的几个）；why = 原来那句人话，只给开发。 */
export type FaceRefusal = MeshComment & {
    readonly why: string;
};
/** 计划做不成 = 一句或几句（顺着填两头都不行 = 两头各说一句）。 */
export type FaceRefused = readonly FaceRefusal[];
/** 造这张面会坏的情况（代号 + 字段，why = 人话）；没有 = null。计划和造之前各核一遍。 */
export declare function faceBlocker(A: MeshView, ring: readonly number[]): FaceRefusal | null;
/**
 * 选区说的是哪一种面（只读）。认的选法照老的：① 一圈开口的边 / 这一圈上的点 = 补洞；② 沿现成的边连成一条不闭合的链 = 把两头接上；
 * ③ 两条不相邻的边 = 四边形；④ 散的点 = 按最贴合的平面绕一圈；⑤ 两个点 = 连一条边；⑥ 只选一条边 / 一个点 = 顺着填。做不了 = 代号 + 字段（why = 人话原因）。
 * sel 里都是活着的行、没有重复（命令那边查过）。
 */
export declare function planMakeFace(A: MeshView, sel: FaceSel): FacePlan | FaceRefused;
/** 补面（mesh.make_edge_face 的几何那一段，第四十六刀从命令里原样搬来）：做不成 = 说一句（代号 + 字段，why = 原因，只给开发；一格没写）、交回三个空的；
 *  做成 = 新长出来的 { points, edges, faces }。（第四十九刀：以前交回原因字符串让命令去抛；五十一刀之后：cannotFill 拿掉，换成各自的代号。）
 *  造之前再核一遍（老的指令本体也核）：核出毛病 = 抛（写过的跟着这一步撤）。 */
export declare function fillFaces(A: EditMesh, s: FaceSel): {
    readonly points: number[];
    readonly edges: number[];
    readonly faces: number[];
};
