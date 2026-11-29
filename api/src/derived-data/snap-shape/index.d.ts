import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import type { DerivedTriMesh, DerivedTriMeshes } from "../tri-mesh/index.ts";
export interface ElementRef {
    readonly asset: Guid;
    readonly domain: "point" | "edge" | "face";
    readonly row: number;
}
export interface SnapShape {
    readonly asset: Guid;
    /** 点：position = 米，xyz；row = 点那张表的行号。 */
    readonly points: {
        readonly count: number;
        readonly position: Float64Array;
        readonly row: Int32Array;
    };
    /** 线段：ends = 两头在 points 里的下标；row = 边那张表的行号。 */
    readonly segments: {
        readonly count: number;
        readonly ends: Int32Array;
        readonly row: Int32Array;
    };
    /** 面：第 i 张的环 = loop[loopStart[i] .. loopStart[i + 1])，points 里的下标；plane = nx ny nz d（n·p = d）；planar = 1 / 0；row = 面那张表的行号。 */
    readonly faces: {
        readonly count: number;
        readonly loopStart: Int32Array;
        readonly loop: Int32Array;
        readonly plane: Float64Array;
        readonly planar: Uint8Array;
        readonly row: Int32Array;
    };
    /** 三角形：corners = 三个角在 points 里的下标；face = 在 faces 里的下标（按面的先后排，同一张面的挨着）。 */
    readonly tris: {
        readonly count: number;
        readonly corners: Int32Array;
        readonly face: Int32Array;
    };
    /** 共面容差，米。 */
    readonly coplanarTol: number;
}
/** 一种几何交的做法：这样东西的三角形（三角形的缓存里那一份）+ 真相 → 能吸的样子。只许读这样东西算改过的地方。 */
export type SnapShapeFrom = (reader: AssetReader, asset: Guid, tris: DerivedTriMesh) => SnapShape | null;
/** 一种几何的那一份：它的三角形缓存 + 它的做法。 */
export interface SnapShapeKind {
    readonly tris: DerivedTriMeshes;
    readonly from: SnapShapeFrom;
}
/** 一份 document 上照戳留着的能吸的样子（名单上叫 SnapShape）。 */
export interface SnapShapes {
    get(guid: Guid): SnapShape | null;
    close(): void;
    /** 现切一份、不留（别人拍「从头算的」照片用）。 */
    fresh(guid: Guid): SnapShape | null;
}
type AddPerAsset = <V>(name: string, spec: {
    compute(reader: AssetReader, guid: Guid): V;
    photo(value: V): Json;
    readonly loadBearing: boolean;
}) => {
    get(guid: Guid): V;
    close(): void;
};
/** 开这份 document 的样子：一份 document 只开一次（名字重了 = 抛）。不承重：规矩和写之前都不问它。
 *  kinds = 按 definition_type 登记的几种几何（各带自己的三角形缓存和做法）。留着的样子（get）从留着的三角形出——显示也读那一份；
 *  fresh（别人拍「从头算的」照片用）从从头算的三角形出。
 *  名单上 SnapShape 这一行自己「从头算的」那张照片，三角形读的也是留着的那一份（照戳留一份的机制只收一个算法，分不出是哪一头在问）：
 *  三角形留着的对不对，由名单上 DerivedTriMesh:<种类> 那一行自己对。 */
export declare function openSnapShapes(src: {
    readonly reader: AssetReader;
    readonly addPerAsset: AddPerAsset;
}, kinds: Readonly<Record<string, SnapShapeKind>>): SnapShapes;
export {};
