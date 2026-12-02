import type { EditMesh } from "../kernel/edit-mesh.ts";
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
/** 复制 = bmo_duplicate_exec（同一份网格里）。行号不是活的、给了两遍 = 命令那一层查（这里不再查）。 */
export declare function duplicate(A: EditMesh, input: DuplicateInput): DuplicateResult;
