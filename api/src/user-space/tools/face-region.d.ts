import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
/** 从存着的面 face 出发的一片（存着的面，从小到大；带 face 自己）。
 *  isBoundary 给了 = 越过不是分界的边走到挨着的面；null = 连着的全部（共着一个点也算连着，同「选连着的」）。这一层不是这一家的几何 = null。 */
export type FaceRegion = (reader: AssetReader, asset: Guid, face: number, isBoundary: ((edge: number) => boolean) | null) => readonly number[] | null;
/** 分界看哪几种边上的标记（和 mesh.dissolve_limited 的 delimit 同词）。 */
export interface RegionDelimit {
    readonly sharp: boolean;
    readonly uvSeam: boolean;
}
