import type { AssetReader, Guid } from "../../lib/asset-workpiece/index.ts";
import type { Json } from "../../lib/undo/index.ts";
import type { SnapShape } from "../snap/shape.ts";
import type { SnapShapes } from "../snap/cache.ts";
/** 读不出来（不是认识的种类、几何读不懂）= null。 */
export declare function snapShapeOf(reader: AssetReader, asset: Guid): SnapShape | null;
type AddPerAsset = <V>(name: string, spec: {
    compute(reader: AssetReader, guid: Guid): V;
    photo(value: V): Json;
    readonly loadBearing: boolean;
}) => {
    get(guid: Guid): V;
    close(): void;
};
/** 开这份 document 的样子：一份 document 只开一次（名字重了 = 抛）。不承重：规矩和写之前都不问它。 */
export declare function openSnapShapes(src: {
    readonly reader: AssetReader;
    readonly addPerAsset: AddPerAsset;
}): SnapShapes;
export {};
