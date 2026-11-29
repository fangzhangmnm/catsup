import type { AssetReader, Guid } from "../../lib/asset-workpiece/index.ts";
import type { Json } from "../../lib/undo/index.ts";
import type { SnapShape } from "../snap/shape.ts";
import type { SnapShapes } from "../snap/cache.ts";
import type { DerivedTriMesh, DerivedTriMeshes } from "../derived-data/tri-mesh/index.ts";
/** 读不出来（不是认识的种类、几何读不懂）= null。tris = 这样东西的三角形（src/derived-data/tri-mesh：留着的那一份，或者从头算的一份）。 */
export declare function snapShapeOf(reader: AssetReader, asset: Guid, tris: (g: Guid) => DerivedTriMesh | string): SnapShape | null;
type AddPerAsset = <V>(name: string, spec: {
    compute(reader: AssetReader, guid: Guid): V;
    photo(value: V): Json;
    readonly loadBearing: boolean;
}) => {
    get(guid: Guid): V;
    close(): void;
};
/** 开这份 document 的样子：一份 document 只开一次（名字重了 = 抛）。不承重：规矩和写之前都不问它。
 *  tris = 这份 document 的三角形缓存。留着的样子（get）从留着的三角形出——显示也读那一份；fresh（别人拍「从头算的」照片用）从从头算的三角形出。
 *  名单上 SnapShape 这一行自己「从头算的」那张照片，三角形读的也是留着的那一份（照戳留一份的机制只收一个算法，分不出是哪一头在问）：
 *  三角形留着的对不对，由名单上 DerivedTriMesh:mesh 那一行自己对。 */
export declare function openSnapShapes(src: {
    readonly reader: AssetReader;
    readonly addPerAsset: AddPerAsset;
}, tris: DerivedTriMeshes): SnapShapes;
export {};
