import type { EditMesh } from "../kernel/edit-mesh.ts";
export interface DissolveDegenerateResult {
    /** 塌掉了几条边（两遍合起来记了要塌的）。 */
    readonly collapsed: number;
    /** 并掉了几个点。 */
    readonly merged: number;
    /** 切了几个尖（第二遍）。 */
    readonly ears: number;
}
/** 溶解退化的（bmo_dissolve_degenerate_exec）。dist = 短于它算零（米；Blender 的 threshold，默认 0.0001）。 */
export declare function dissolveDegenerate(A: EditMesh, edges: readonly number[], dist?: number): DissolveDegenerateResult;
