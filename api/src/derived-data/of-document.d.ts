import type { AssetReader, AssetTouched, DocumentChangeSubscription, Guid } from "../document-model/asset-workpiece/index.ts";
import type { DerivedDataList } from "./base.ts";
import { DerivedAttributes, type StepSource } from "./derived-attributes/index.ts";
import { type DerivedTriMesh, type TriMeshKind } from "./tri-mesh/index.ts";
import { TexelOwners, type TexelOwnersKind } from "./texel-owners/index.ts";
import { type SnapTargetFrom, type SnapTargets } from "./snap-target/index.ts";
import { DisplayGeometries, type DisplayGeometryFrom, type DisplayImageMapping } from "./display-geometry/index.ts";
import { GeometryBounds } from "./geometry-bounds/index.ts";
import { SpatialIndexes } from "./spatial-index/index.ts";
import { FaceBoxes } from "./face-boxes/index.ts";
/** 一种几何类型的读法 = 三份做法：怎么切三角形、怎么做吸附对象、怎么做交给显示的三角形和线。三份吃的都是 derived attributes 交的表。
 *  touched：表的账上写过的这些地方，这份做法自己读的有没有被写到（true = 得重算；可以多报，不许漏）。keys：显示的做法点名要读的 property。 */
export interface GeometryReading {
    readonly tris: TriMeshKind<any>;
    readonly snap: {
        readonly from: SnapTargetFrom;
        touched(a: AssetTouched): boolean;
    };
    readonly display: {
        readonly from: DisplayGeometryFrom;
        touched(a: AssetTouched): boolean;
        readonly keys: ReadonlySet<string>; /** 定义上「哪个语义 → 哪张图、照哪一列 UV」怎么读（绘制工单第 4 刀）；不给 = 这种几何不带图。 */
        readonly imageMapping?: DisplayImageMapping;
    };
    /** 「每一格归谁」的做法（绘制工单第 6 刀）：角上的一列怎么取、账上写过的这些地方这一列的格子还对不对。不给 = 这种几何没有「每一格归谁」。 */
    readonly texels?: TexelOwnersKind;
}
type Src = {
    readonly reader: AssetReader;
    subscribeChanges(want: {
        readonly json?: boolean;
        readonly tables?: boolean;
        readonly rows?: boolean;
    }): DocumentChangeSubscription;
    readonly derived: DerivedDataList;
};
/** 总接线在建文档时递：这份文档上每种几何类型用哪份读法；steps = 一样东西的清单从哪来（没有 = 都原样递过去）。一份文档递一次（第二次 = 抛）；递了不开任何东西，第一次有人问才开。 */
export declare function configureGeometryReading(src: Src, readings: Readonly<Record<string, GeometryReading>>, steps?: readonly StepSource[]): void;
/** 这份文档的 derived attributes（一个定义一份：存着的 attribute → 别人看到的 attribute）。 */
export declare function derivedAttributesOf(src: Src): DerivedAttributes;
/** 这份文档的吸附对象（吸附、拾取读）。 */
export declare function snapTargetsOf(src: Src): SnapTargets;
/** 这份文档交给显示的三角形和线（显示入口读；拾取经显示入口读）。 */
export declare function displayGeometriesOf(src: Src): DisplayGeometries;
/** 这份文档每份几何自己的外框（选中的标记读）。 */
export declare function geometryBoundsOf(src: Src): GeometryBounds;
/** 这份文档点边的空间索引（planar-brep 的结算机读）。 */
export declare function spatialIndexOf(src: Src): SpatialIndexes;
/** 这份文档的面包围盒（planar-brep 的结算机按包含找面时读）。 */
export declare function faceBoxesOf(src: Src): FaceBoxes;
/** 这份文档的「每一格归谁」（绘制系统读：一个定义的一列一份）。 */
export declare function texelOwnersOf(src: Src): TexelOwners;
/** 这样东西照「最后那一份」切的三角形（和显示的三角形同一份）。读不懂 = 原因那一句；不在、不是登记了的种类 = null。拿到就用，不留着。 */
export declare function finalTriMeshOf(src: Src, asset: Guid): DerivedTriMesh | string | null;
/** 照问法放（上岸表第 111 件）：这份文档上已经开着的、键是几何的那几样派生数据，各把留着的每一份问一次 keep(几何)，答 false 的放掉。
 *  没开的不为此去开；这份文档一样都没开过 = 什么都不做。先放下游、再放上游（哪个先都对，这样下游不用为马上要放的那一份记一次脏）。 */
export declare function releaseGeometryDerivedData(src: {
    readonly derived: object;
}, keep: (geometry: string) => boolean): void;
export {};
