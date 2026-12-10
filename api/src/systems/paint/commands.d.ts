import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { TexelOwnersOf } from "../../derived-data/texel-owners/index.ts";
import type { DerivedTriMesh } from "../../derived-data/tri-mesh/index.ts";
import type { ApiCommandSpec } from "../api/registry.ts";
/** 最后那一份的表面（总接线从派生数据读了递进来）。拿到就用，不留着。 */
export interface PaintFinalSurface {
    /** 照最后那一份切的三角形（和显示画的是同一份；位置是定义自己的坐标，米）。 */
    readonly mesh: DerivedTriMesh;
    /** 最后那一份的角上这一列（照角的行号排，两个一组）；这一列不在、不是宽 2 的小数 = null。 */
    readonly uv: ArrayLike<number> | null;
    /** 最后那一份的面 → 存着的哪张面；回不到 = −1。 */
    storedFace(face: number): number;
}
/** 绘制系统的命令要读的两样派生数据。总接线每份文档建一份递进来（paintApi）。 */
export interface PaintReads {
    /** 每一格归谁：这个定义的这一列的那一份；不是形状、列不在、算不了 = null。 */
    texelOwners(asset: Guid, column: string): TexelOwnersOf | null;
    /** 最后那一份的表面；这样东西不是形状、三角形读不懂 = null。 */
    finalSurface(asset: Guid, column: string): PaintFinalSurface | null;
}
/** 绘制系统的命令。reads = 这份文档的两样派生数据的读法（总接线每份文档建一份）。 */
export declare function paintCommands(reads: PaintReads): readonly ApiCommandSpec[];
