import type { AssetReader, DocumentChangeSubscription, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { DerivedData, type DerivedDataList } from "../base.ts";
export type Position = readonly [number, number, number];
/** 问的东西：表里的一个点、一条边，或者还没写进表的一个位置、一条线段（两头）。 */
export type NearTarget = {
    readonly point: number;
} | {
    readonly edge: number;
} | Position | readonly [Position, Position];
/** 一个定义的索引。拿到就用，不留着（写表之后重新拿）。 */
export interface SpatialIndex {
    /** 距离可能在 d 以内的点和边的 index。是超集，不漏；先后不算数；不替人筛掉相邻的，问表里的一个点、一条边时也包含它自己。 */
    near(what: NearTarget, d: number): {
        readonly points: Int32Array;
        readonly edges: Int32Array;
    };
}
type Src = {
    readonly reader: AssetReader;
    subscribeChanges(want: {
        readonly tables: true;
        readonly rows: true;
    }): DocumentChangeSubscription;
    readonly derived: DerivedDataList;
};
/** 一份文档上的点边索引 = 一样派生数据（名单上叫 SpatialIndex）。get(定义) = 它现在的索引。 */
export declare class SpatialIndexes extends DerivedData<Guid, SpatialIndex> {
    #private;
    constructor(src: Src);
    protected compute(g: Guid): SpatialIndex;
    protected patch(g: Guid, index: SpatialIndex): boolean;
    /** 两棵树各有哪几行，加上整棵查出来的毛病（树的样子和加删的先后有关，不拍）。 */
    protected photo(index: SpatialIndex): Json;
    /** 这个定义的两棵树占多少字节、有几层；上一次 near 看了几个节点、几行（对照实验和测试读）。 */
    measure(g: Guid): Record<"points" | "edges", {
        readonly bytes: number;
        readonly levels: number;
        readonly nodes: number;
        readonly rows: number;
    }>;
}
export {};
