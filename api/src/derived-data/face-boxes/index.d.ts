import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { RowPatchedDerivedData, type RowPatchedSource, type RowsToRevisit } from "../row-patched.ts";
import { type Position } from "../spatial-index/index.ts";
/** 一个定义的面包围盒。拿到就用，不留着（写表之后重新拿）。 */
export interface FaceCandidates {
    /** 包围盒可能碰到闭盒 [lower, upper] 的面的 index。是超集，不漏；先后不算数；不重。 */
    intersecting(lower: Position, upper: Position): Iterable<number>;
}
type Watched = "point" | "corner" | "face";
/** 一份文档上的面包围盒 = 一样派生数据（名单上叫 FaceBoxes）。get(定义) = 它现在的那一份。 */
export declare class FaceBoxes extends RowPatchedDerivedData<FaceCandidates, Watched> {
    constructor(src: RowPatchedSource);
    protected compute(g: Guid): FaceCandidates;
    protected patchRows(boxes: FaceCandidates, rows: RowsToRevisit<Watched>): void;
    /** 每张面的盒，加上整棵树查出来的毛病（树的样子和加删的先后有关，不拍）。 */
    protected photo(boxes: FaceCandidates): Json;
    /** 这个定义的那一份占多少字节、树有几层；上一次 intersecting 看了几个节点、几张面（对照实验和测试读）。 */
    measure(g: Guid): {
        readonly bytes: number;
        readonly levels: number;
        readonly nodes: number;
        readonly rows: number;
    };
}
export {};
