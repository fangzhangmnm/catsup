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
 * 分出来之后原处的删法（Blender 的 Separate：mesh_separate_tagged 里 bmesh 的 delete geom=… context=DEL_FACES，bmesh_delete.cc 的 BMO_mesh_delete_oflag_context）。
 * created 2026-12-06 by Claude Fable 5.2（user 12-06：做成组件「整张被围住才带上」，命令 mesh.separate）。
 *   给的 = 带走的那些面、边、点（已经往低维收过：面的边和点、边的两头都在里面）。
 *   删给的面；给的边里留下来的面还走着的不删；给的点里留下来的边还连着的不删。没给的一样都不碰。
 * 和删除菜单的那一条（上面的 deleteElements）不一样：删边不带走它旁边没给的面。
 */
export declare function separateRemove(A: EditMesh, faces: readonly number[], edges: readonly number[], points: readonly number[]): void;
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
