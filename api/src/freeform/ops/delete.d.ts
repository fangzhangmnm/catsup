import type { EditMesh } from "../kernel/edit-mesh.ts";
/**
 * 删（不溶解）。影响范围 = 形成被删的面的那些边和点；范围里这次没有面走的边、没有边连着的点清掉，范围外的不碰（人留着的没有面的线活着）。
 *   删面 = 删这些面，清范围（一圈边、一圈点）。   （Blender 删除菜单的 Faces）
 *   删边 = 删这些边（走它们的面一起没了，那些面别的边留着），只清两头孤立的点。   （Edges）
 *   删点 = 删这些点（连着的边、面一起没了），不清理。   （Vertices）
 * 一次可以三样都有：照面、边、点的先后各做各的；前面删掉了的跳过。
 */
export declare function deleteElements(A: EditMesh, faces: readonly number[], edges: readonly number[], points: readonly number[]): void;
