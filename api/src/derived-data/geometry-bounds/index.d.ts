import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { DerivedData, type DerivedDataList, type DerivedDataRead } from "../base.ts";
import type { DisplayGeometries } from "../display-geometry/index.ts";
import { type PlacementTurns } from "../orphans.ts";
/** 一个框（米，这份几何自己的坐标）。 */
export interface GeometryBox {
    readonly min: readonly [number, number, number];
    readonly max: readonly [number, number, number];
}
/** 框的八个角乘上 M（4×3 行优先，最后一列平移），第 i 个角的 x、y、z 各取 i 的一位（x 是最低位），交 24 个数。 */
export declare function boxCorners(b: GeometryBox, M: ArrayLike<number>): number[];
type Src = {
    readonly reader: AssetReader;
    readonly derived: DerivedDataList;
};
export declare class GeometryBounds extends DerivedData<Guid, GeometryBox | null> {
    #private;
    constructor(src: Src, display: DisplayGeometries, orphans: PlacementTurns);
    protected compute(g: Guid, read: DerivedDataRead): GeometryBox | null;
    protected photo(b: GeometryBox | null): Json;
}
export {};
