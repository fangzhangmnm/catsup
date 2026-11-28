import type { EditMesh } from "../kernel/edit-mesh.ts";
/** 一圈倒过来（第一个角 = 原来的最后一个）；角上的东西跟着它的点走。 */
export declare function flipFaces(m: EditMesh, faces: readonly number[]): void;
