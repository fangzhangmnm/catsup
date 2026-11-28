import type { EditMesh } from "../kernel/edit-mesh.ts";
export interface InsetOptions {
    /** 往里收多少（米）。Blender 的 thickness。 */
    readonly thickness: number;
    /** 沿面的法向抬多少（米，负的 = 往下压）。Blender 的 depth，默认 0。 */
    readonly depth?: number;
    /** 等宽（尖角处按半角补长，边到边的距离处处一样）。Blender 的 use_even_offset，菜单默认开。 */
    readonly even?: boolean;
    /** 收的量乘这个角两边的边的平均长度。Blender 的 use_relative_offset，默认关。 */
    readonly relative?: boolean;
}
/**
 * 插入（各自）= Blender bmo_inset_individual_exec：照给的先后一张一张做，前一张做完的样子后一张看得见。
 * 原来那张面留着（行不变）、缩到里面；交回长出来的一圈四边形（Blender 的 faces.out），照面的先后、每张面照它的一圈的先后。
 * 面不是活的、给了两遍 = 命令那一层查（这里不再查）。
 */
export declare function insetIndividual(A: EditMesh, faces: readonly number[], o: InsetOptions): number[];
