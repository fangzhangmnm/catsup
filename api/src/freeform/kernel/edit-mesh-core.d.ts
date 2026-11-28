import type { MeshBase } from "./base.ts";
import type { EditMesh, MeshComment } from "./edit-mesh.ts";
/** 包一份底座。comments = 这一条命令里算法记下的抱怨。 */
export declare function editMeshOver(b: MeshBase, prefix: string): {
    readonly mesh: EditMesh;
    readonly comments: readonly MeshComment[];
};
