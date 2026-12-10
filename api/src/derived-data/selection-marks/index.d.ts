import type { AssetReader, DocumentChangeSubscription, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { InstancedObjects } from "../../document-model/expansion/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { DerivedData, DerivedDataInputParameter, type DerivedDataList, type DerivedDataRead } from "../base.ts";
/** 选区（选的系统 selectionView 交的那个样子里用到的几样）。 */
export interface SelectionInput {
    readonly parts: readonly (readonly string[])[];
    readonly layerPath: readonly string[];
    readonly face: readonly number[];
    readonly edge: readonly number[];
    readonly point: readonly number[];
    /** Active Selection（那份几何内置的表 active 指着的那一个；没有 = null）。UX 表第 39 件。 */
    readonly active: {
        readonly domain: "point" | "edge" | "face";
        readonly row: number;
    } | null;
}
/** 和引擎的 Mark 同形（pool = 那份几何的 GUID，id = 摆放表那一行）。 */
export interface SelectionMark {
    readonly pool: string;
    readonly id: number;
    readonly domain: "face" | "edge" | "point";
    readonly rows?: readonly number[]; /** 只亮这几行的第几次出现（那份几何交给显示的 copies 里的第几个；引擎的 Mark.copy）。 */
    readonly copy?: number;
    readonly material: "faceSelected" | "edgeSelected" | "pointSelected" | "faceActive" | "edgeActive" | "pointActive" | "faceDim" | "edgeDim" | "edgeHidden";
}
/** 正在编辑的那一层：哪一份几何（pool = GUID）的哪一个摆放（id = 摆放表那一行）。 */
export interface EditingLayer {
    readonly pool: string;
    readonly id: number;
}
export interface SelectionMarksValue {
    readonly boxes: readonly (readonly number[])[];
    readonly marks: readonly SelectionMark[];
    readonly editingLayer: EditingLayer | null;
    readonly layerBox: readonly number[] | null;
}
declare const ONE = "all";
type Src = {
    readonly reader: AssetReader;
    subscribeChanges(want: {
        readonly json?: boolean;
        readonly tables?: boolean;
    }): DocumentChangeSubscription;
    readonly derived: DerivedDataList & {
        get(name: string): unknown;
    };
    instances(root: Guid): InstancedObjects;
};
export declare class SelectionMarks extends DerivedData<typeof ONE, SelectionMarksValue> {
    #private;
    /** 选区（壳 set；不 set = 没有选区）。 */
    readonly selection: DerivedDataInputParameter<SelectionInput | null>;
    /** X 光开没开（壳照视图里那一格 set；不 set = 关着）。 */
    readonly xray: DerivedDataInputParameter<boolean>;
    /** 「现在在哪一层」上选着的点、边、面亮在哪一次出现上（2026-12-10，user「只画在光标所在的那一半…其实选择我也想这么画」）：那一次出现的位移换算（12 个数；
     *  壳照工具的底座记着的「最近一次点选点中的那一次」set）；null = 存着的那一次。同一个行号只画出一份的几何不看它。这一行没有那一次出现（比如镜像面上的点）= 这一行的都亮（引擎的规矩）。 */
    readonly occurrence: DerivedDataInputParameter<Float64Array<ArrayBufferLike> | null>;
    constructor(src: Src, root: Guid);
    /** 现在要画的。拿到就用，不留着。 */
    current(): SelectionMarksValue;
    protected compute(_key: typeof ONE, read: DerivedDataRead): SelectionMarksValue;
    protected photo(v: SelectionMarksValue): Json;
}
/** 这份文档里这个根的选中的标记：第一次问才开，同一个根只有一份，跟文档同寿命（照摆放表 placementsOf 的样子）。名单上叫 SelectionMarks:<根>。 */
export declare function selectionMarksOf(src: Src, root: Guid): SelectionMarks;
export {};
