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
/** 线的 flag：低两位 = 这条边挨着几张面（0、1、2，3 = 三张以上）；LINE_FLAG_SMOOTH = 平滑（曲面在这条边上没有断、也没有结束：挨着两张面 = 法向跨过它是连着的、不是结构线；只挨着一张面 = 后面省略、不是轮廓线）。
 *  平滑工单第 3 刀（2026-12-15）以前另有一位 QUIET（安静的线），和 SMOOTH 判法不一样；两件事收成一个事实之后合成这一位。 */
export declare const LINE_FLAG_FACES = 3, LINE_FLAG_SMOOTH = 4;
export interface DisplayGeometry {
    /** 三角形，每个三个顶点，不共用顶点：position（3，米，双精度）、normal（3，单精度）。face = 每个三角形来自哪张面（面那张表的行号：对外的身份，同一个行号可以出现在几张画出来的面上）。
     *  下面两格用的是这份几何自己的下标（不是行号）；不给 = 这份几何说不出来（三角形和线不是从同一份表来的：开了细分的定义）。
     *  line（每个顶点一格）= 从这个顶点到三角形里下一个顶点的那条边落在哪段线上：2 × 第几段线 + 哪一侧（0 = 那段线的 w1 那一侧，1 = w2 那一侧）；不是面的边（面里切出来的对角线）= −1。
     *    第几段线：小于 lines.count = lines 里的那一段；不然 = hiddenLines 里的第（它 − lines.count）段。挨着三张以上面的边上「哪一侧」不作数。
     *  polygon（每个三角形一格）= 这个三角形是这份几何里第几张画出来的面（从 0 起连着数）。 */
    readonly tris: {
        readonly count: number;
        readonly attributes: Readonly<Record<string, DisplayAttribute>>;
        readonly face: Int32Array;
        readonly line?: Int32Array;
        readonly polygon?: Int32Array;
    };
    /** 三角形按面上的材质槽号分的段（没有槽 = -1）。start、count 的单位是顶点。段按槽号从小到大。 */
    readonly groups: readonly {
        readonly slot: number;
        readonly start: number;
        readonly count: number;
    }[];
    /** 线段，一条没藏的边一段：a、b（各 3，双精度）、w1、w2（各 3：两侧的面里、垂直于这条边往面里的方向）、flag（1，按位，LINE_FLAG_*）、seam（1）。edge = 每段线来自哪条边（边那张表的行号）。 */
    readonly lines: {
        readonly count: number;
        readonly attributes: Readonly<Record<string, DisplayAttribute>>;
        readonly edge: Int32Array;
    };
    /** 藏起来的边，一条一段，样子和 lines 一样。不画、不拾、不算进外框；只给要拓扑的人读（三角形的 line 指得到它：倒角）。和 tris.line 一起给、一起不给。 */
    readonly hiddenLines?: {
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
    /** 每张面由哪几条边围成：面 f 的边 = edge[start[f]] 到 edge[start[f + 1] − 1]（边那张表的行号）。不给 = 这种几何说不出来（画风工单第 3 刀之后，2026-12-10）。 */
    readonly faceEdges?: {
        readonly start: Int32Array;
        readonly edge: Int32Array;
    };
    /** image_mapping 里的每一行（照语义的名字排好；先后不作数）：这一行的图（不带图 = null）、照角上的哪一列。写的列不在的行不在里面。 */
    readonly imageMapping: readonly DisplayImageRow[];
    /** 上面写到的每一列（列名 → 每个三角形顶点的 UV 坐标，2，单精度；单位和原点是那一行自己说的；NaN = 这个角没有位置）。几行写同一列 = 只带一份。 */
    readonly uvs: Readonly<Record<string, DisplayAttribute>>;
    /** uvs 里每一列各一份：这个顶点的三角形在这一列上占着哪些 texel（4，含两头的整数：X0、Y0、X1、Y1；三个顶点写一样的）。没有位置的面 = 0。
     *  怎么算、里面一点取哪一格 = 小库 src/utilities/texel-range（texel 的映射第 1 刀，2026-12-16）。 */
    readonly uvTexels: Readonly<Record<string, DisplayAttribute>>;
}
/** image_mapping 读出来的一行。 */
export interface DisplayImageRow {
    readonly name: string;
    readonly image: Guid | null;
    readonly uv: string;
}
/** 总接线递的那份读法：它读哪几个 property（顶上那一层的键）、怎么读成一行一行。 */
export interface DisplayImageMapping {
    readonly keys: ReadonlySet<string>;
    read(properties: Readonly<Record<string, unknown>>): readonly DisplayImageRow[];
}
/** 做法交的那一份：没有 imageMapping（行不归做法管）。 */
export type DisplayGeometryShape = Omit<DisplayGeometry, "imageMapping">;
/** 一种几何交的做法：一份递进来的只读的表 + 这样东西的三角形（三角形的缓存里那一份）+ 它点名要读的 property 的值（keys 里那几个；没写 = undefined）
 *  → 交给显示的那一份；读不懂 = 原因。只许读递进来的这三样。不抛。
 *  修改器工单第 1 刀（2026-12-07 Claude Fable 5.2）：原来拿读的面和 GUID 自己去读元婴。
 *  uvColumns（绘制工单第 4 刀）：要带上的角上的列（列名）；是角上宽 2 的小数的带进 uvs，别的不带。做法不知道这些列是谁要的。 */
export type DisplayGeometryFrom = (tables: AttributeTables, tris: DerivedTriMesh | string, properties: Readonly<Record<string, unknown>>, uvColumns: readonly string[]) => DisplayGeometryShape | string;
/** 一种几何的那一份：它的三角形缓存 + 它的做法 + 做法自己直接读真相的那几处。
 *  touched：账上这样东西的表和说明写过的这些地方，留着的那一份还对不对（true = 得重算）。只用说做法自己读的（三角形缓存读的由三角形缓存报）。可以多报，不许漏。
 *  keys：做法读的 property（顶上那一层的键）；哪一个被写过 = 重算。 */
export interface DisplayGeometryKind {
    readonly tris: DerivedTriMeshes; /** 照「回得到存着的那一份」切的三角形缓存（线和点那一半用）。 */
    readonly traceableTris: DerivedTriMeshes;
    readonly from: DisplayGeometryFrom;
    touched(a: AssetTouched): boolean;
    readonly keys: ReadonlySet<string>;
    /** 这种几何的定义上「哪个语义 → 哪张图、照哪一列 UV」怎么读（绘制工单第 4 刀；总接线递）。不给 = 没有。 */
    readonly imageMapping?: DisplayImageMapping;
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
