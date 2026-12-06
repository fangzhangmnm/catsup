import type { EditMesh } from "../kernel/edit-mesh.ts";
/** 点、边、面 → 跟着动的点的行号（升序、不重）。 */
export declare function pointsOfElements(m: EditMesh, points: readonly number[], edges: readonly number[], faces: readonly number[]): number[];
/** 挪、转、缩这几个点、边、面：xform = 那一块变换拼成的 3×4 矩阵（行优先、米；命令那一层拼，见 ../commands.ts 的 affineOf）。没有东西 = 什么都不做。 */
export declare function transformElements(m: EditMesh, points: readonly number[], edges: readonly number[], faces: readonly number[], xform: readonly number[]): void;
