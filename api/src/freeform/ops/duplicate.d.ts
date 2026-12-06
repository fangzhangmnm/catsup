import type { EditMesh, MeshView } from "../kernel/edit-mesh.ts";
export interface DuplicateInput {
    readonly faces: readonly number[];
    readonly edges: readonly number[];
    readonly points: readonly number[];
}
/** 一一对上：sources[i] 抄出来的是 copies[i]（Blender 的 vert_map / edge_map / face_map），照新建的先后。 */
export interface DuplicateMap {
    readonly sources: readonly number[];
    readonly copies: readonly number[];
}
export interface DuplicateResult {
    readonly points: DuplicateMap;
    readonly edges: DuplicateMap;
    readonly faces: DuplicateMap;
}
/** 给的点、边、面带着谁一起走（上面的 ①②③），照新建的先后：面带着它一圈的点和边，边带着两头的点。只读。
 *  同一份网格里的复制、抄到另一个定义（mesh.duplicate 的 dest，部件引擎工单第 9 刀）共用这一份。 */
export declare function duplicateClosure(A: MeshView, input: DuplicateInput): {
    readonly points: number[];
    readonly edges: number[];
    readonly faces: number[];
};
/** 复制 = bmo_duplicate_exec（同一份网格里）。行号不是活的、给了两遍 = 命令那一层查（这里不再查）。 */
export declare function duplicate(A: EditMesh, input: DuplicateInput): DuplicateResult;
