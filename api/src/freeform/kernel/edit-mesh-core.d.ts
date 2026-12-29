import type { MeshBase } from "./base.ts";
import type { EditMesh, JoinedFace, MeshComment } from "./edit-mesh.ts";
/** 开这一份时递的选项。 */
export interface EditMeshOptions {
    /** 命令做完那一下，被挪过的 point 上的 corner 在声明了 linear 的 attribute 上照位置重新取值（Blender 的 Correct Face Attributes）。没给 = 不做。 */
    readonly correctFaceAttributes?: boolean;
}
/** 包一份底座。comments = 这一条命令里算法记下的抱怨。finish = 命令做完那一下叫一次（命令层叫；没开 correctFaceAttributes = 什么都不做）。 */
export declare function editMeshOver(b: MeshBase, prefix: string, options?: EditMeshOptions): {
    readonly mesh: EditMesh;
    readonly comments: readonly MeshComment[];
    finish(): void;
    joinedFaces(): readonly JoinedFace[];
};
