import type { EditMesh } from "../kernel/edit-mesh.ts";
/**
 * 删（不溶解）：照老的 src/mesh/ops/delete.ts deleteSelection 原样搬——先删面、再删边、再删点：
 *   删面 = 面一起删；面上的边没有面走了就删（老内核 removeFace 的规矩：挂过面的边不是裸线）；面上的点没有边、没有面了就删。
 *   删边 = 走这条边的面一起删（照上一条，连带的边一起）、这条边删；两头的点和那些面上的点孤立了就删。
 *   删点 = 连着它的边（有行的和面上推出来的）照上一条删，再删点。
 *   和老的差一处（老毛病，不带过来，报统筹）：老的删边只查两头的点，被一起删掉的面上别的点会孤零零地留下；这里一起查。
 */
export declare function deleteElements(A: EditMesh, faces: readonly number[], edges: readonly number[], points: readonly number[]): void;
