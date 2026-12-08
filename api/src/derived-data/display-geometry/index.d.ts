import type { AssetReader, AssetTouched, DocumentChangeSubscription, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { DerivedData, type DerivedDataList, type DerivedDataRead } from "../base.ts";
import type { DerivedTriMesh, DerivedTriMeshes } from "../tri-mesh/index.ts";
import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
import type { DerivedAttributes } from "../derived-attributes/index.ts";
type Numbers = Float32Array | Float64Array | Uint8Array;
/** 一个属性：每顶点（或每段线）size 格。 */
export interface DisplayAttribute {
    readonly array: Numbers;
    readonly size: number;
    readonly normalized?: boolean;
}
export interface DisplayGeometry {
    /** 三角形，每个三个顶点，不共用顶点：position（3，米，双精度）、normal（3，单精度）。face = 每个三角形来自哪张面（面那张表的行号）。 */
    readonly tris: {
        readonly count: number;
        readonly attributes: Readonly<Record<string, DisplayAttribute>>;
        readonly face: Int32Array;
    };
    /** 三角形按面上的材质槽号分的段（没有槽 = -1）。start、count 的单位是顶点。段按槽号从小到大。 */
    readonly groups: readonly {
        readonly slot: number;
        readonly start: number;
        readonly count: number;
    }[];
    /** 线段，一条边一段：a、b（各 3，双精度）、w1、w2（各 3）、flag（1）、seam（1）。edge = 每段线来自哪条边（边那张表的行号）。 */
    readonly lines: {
        readonly count: number;
        readonly attributes: Readonly<Record<string, DisplayAttribute>>;
        readonly edge: Int32Array;
    };
    /** 点，一个点一格：position（3，米，双精度）。point = 每格是点那张表的哪一行（点的标记的 rows 指的就是这个行号）。上岸表第 104 件。 */
    readonly points: {
        readonly count: number;
        readonly attributes: Readonly<Record<string, DisplayAttribute>>;
        readonly point: Int32Array;
    };
}
/** 一种几何交的做法：一份递进来的只读的表 + 这样东西的三角形（三角形的缓存里那一份）+ 它点名要读的 property 的值（keys 里那几个；没写 = undefined）
 *  → 交给显示的那一份；读不懂 = 原因。只许读递进来的这三样。不抛。
 *  修改器工单第 1 刀（2026-12-07 Claude Fable 5.2）：原来拿读的面和 GUID 自己去读元婴。 */
export type DisplayGeometryFrom = (tables: AttributeTables, tris: DerivedTriMesh | string, properties: Readonly<Record<string, unknown>>) => DisplayGeometry | string;
/** 一种几何的那一份：它的三角形缓存 + 它的做法 + 做法自己直接读真相的那几处。
 *  touched：账上这样东西的表和说明写过的这些地方，留着的那一份还对不对（true = 得重算）。只用说做法自己读的（三角形缓存读的由三角形缓存报）。可以多报，不许漏。
 *  keys：做法读的 property（顶上那一层的键）；哪一个被写过 = 重算。 */
export interface DisplayGeometryKind {
    readonly tris: DerivedTriMeshes; /** 照「回得到存着的那一份」切的三角形缓存（线和点那一半用）。 */
    readonly traceableTris: DerivedTriMeshes;
    readonly from: DisplayGeometryFrom;
    touched(a: AssetTouched): boolean;
    readonly keys: ReadonlySet<string>;
}
type Src = {
    readonly reader: AssetReader;
    subscribeChanges(want: {
        readonly json?: boolean;
        readonly tables?: boolean;
    }): DocumentChangeSubscription;
    readonly derived: DerivedDataList;
};
/** 一份 document 上交给显示的三角形和线 = 一样派生数据（名单上叫 DisplayGeometry）。一样东西一份。
 *  听谁 = 文档模型（种类那一格、每种做法自己读的 property 和列）+ 每种几何的三角形缓存；怎么派生 = 照种类找做法，三角形经 read 读。没有原地补：动了就从头算。 */
export declare class DisplayGeometries extends DerivedData<Guid, DisplayGeometry | string | null> {
    #private;
    constructor(src: Src, attributes: DerivedAttributes, kinds: Readonly<Record<string, DisplayGeometryKind>>);
    /** 这样东西是不是形状（登记了的种类；读得懂读不懂都算）。现问，不留。 */
    isShape(g: Guid): boolean;
    /** 这样东西现在交给显示的那一份；不是形状、读不懂 = null。 */
    geometry(g: Guid): DisplayGeometry | null;
    protected compute(asset: Guid, read: DerivedDataRead): DisplayGeometry | string | null;
    protected photo(v: DisplayGeometry | string | null): Json;
}
export {};
