import type { EditMesh } from "../kernel/edit-mesh.ts";
/**
 * 四边形切成两张三角（BM_face_triangulate，四边形、BEAUTY）。三角形和别的面不动。交回切完的全部面（原来的行和新切出来的）。
 */
export declare function triangulateQuadsBeauty(A: EditMesh, faces: readonly number[]): number[];
/**
 * 翻边整理（BM_mesh_beautify_fill，method = 角度）。只看两边都是 faces 里的三角形的边。
 * side 给了 = 只许翻成连着两边的（Blender 的 VERT_RESTRICT_TAG：新边两头的标记要不一样）。
 * 交回翻出来的新边和翻过的面。
 */
export declare function beautifyFill(A: EditMesh, faces: readonly number[], side: ReadonlyMap<number, boolean> | null): {
    readonly edges: number[];
    readonly faces: number[];
};
