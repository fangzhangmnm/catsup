import type { EditMesh } from "../kernel/edit-mesh.ts";
/**
 * 删（不溶解）。影响范围 = 形成被删的面的那些边和点；范围里这次没有面走的边、没有边连着的点清掉，范围外的不碰（人留着的没有面的线活着）。
 *   删面 = 删这些面，清范围（一圈边、一圈点）。   （Blender 删除菜单的 Faces）
 *   删边 = 删这些边（走它们的面一起没了，那些面别的边留着），只清两头孤立的点。   （Edges）
 *   删点 = 删这些点（连着的边、面一起没了），不清理。   （Vertices）
 * 一次可以三样都有：照面、边、点的先后各做各的；前面删掉了的跳过。
 */
export declare function deleteElements(A: EditMesh, faces: readonly number[], edges: readonly number[], points: readonly number[], only?: boolean): void;
/**
 * 删松散的（Blender 的 Clean Up › Delete Loose，edbm_delete_loose_exec）：给的这些里，只删「松散」的那些。照面、边、点的先后，后一种看前一种删完的样子。
 *   面：每条边都只有它一张面走（bm_face_is_loose）= 和别的面不共边。照删面删（范围里没人用了的边和点一起清）。
 *   边：没有面走。照删边删（两头孤立了的点一起清）。
 *   点：没有边连着。
 * 交回各删了几个（给的里面的；连带清掉的不算）。
 */
export declare function deleteLoose(A: EditMesh, faces: readonly number[], edges: readonly number[], points: readonly number[]): {
    readonly faces: number;
    readonly edges: number;
    readonly points: number;
};
