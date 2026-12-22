import type { AssetReader, AssetTouched, DocumentChangeSubscription, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { DerivedData, type DerivedDataList } from "../base.ts";
import type { DerivedTriMesh, DerivedTriMeshes } from "../tri-mesh/index.ts";
import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
import type { DerivedAttributes } from "../derived-attributes/index.ts";
/** 哪份几何的哪个点 / 边 / 面（存着的行号）。motion（2026-12-09）= 说的是这一行的哪一次出现：那一次出现的位移换算（下面 SnapTarget.motion 里的那一行）；
 *  没有这一格 = 存着的那一次。只有要说「画在哪、落在哪」的人读它（拾取高亮）；问「是不是这一行」的人只看前三格。 */
export interface ElementRef {
    readonly asset: Guid;
    readonly domain: "point" | "edge" | "face";
    readonly row: number;
    readonly motion?: Float64Array;
}
/** 吸附对象里第 i 个的位移换算（motions = SnapTarget.motion 里的一种）：单位阵、没有 = 不交（就是存着的那一行）。往外说「哪一次出现」的人（拾取、吸附）都用这一份。 */
export declare function motionAt(motions: Float64Array | null, i: number): {
    readonly motion?: Float64Array;
};
/** ref 说的那一次出现在这个吸附对象里是第几个（points / segments / faces 里的下标，照 ref.domain）：ref.motion 没有 = 存着的那一次。找不到 = −1。
 *  同一个行号可以出现两次（存着的和镜出来的），所以拿行号找「画在哪、落在哪」的人都经这里，不自己取第一个；叫的人只原样递拾取、吸附交的那一样，不读位移换算。 */
export declare function occurrenceIn(target: Pick<SnapTarget, "points" | "segments" | "faces" | "motion">, ref: Pick<ElementRef, "domain" | "row" | "motion">): number;
export interface FaceBoundary {
    readonly loopStart: Int32Array;
    readonly loop: Int32Array;
    readonly firstHole?: Int32Array;
    readonly holeAt?: Int32Array;
}
export declare function outerLoopEnd(b: FaceBoundary, f: number): number;
export declare function forEachBoundaryLoop(b: FaceBoundary, f: number, visit: (start: number, end: number) => void): void;
export interface SnapTarget {
    readonly asset: Guid;
    /** 点：position = 米，xyz；row = 点那张表的行号。
     *  自己的面：第 i 个点长在 face[faceStart[i] .. faceStart[i + 1]) 这几张面的圈上（faces 里的下标，升序；一张面的圈过它两次就记两次）。 */
    readonly points: {
        readonly snapExcluded?: Uint8Array;
        readonly count: number;
        readonly position: Float64Array;
        readonly row: Int32Array;
        readonly faceStart: Int32Array;
        readonly face: Int32Array;
    };
    /** 线段：ends = 两头在 points 里的下标；row = 边那张表的行号。
     *  自己的面：第 s 条线段两侧的面 = face[faceStart[s] .. faceStart[s + 1])（faces 里的下标，升序，一张面只记一次）；「在一侧」= 两头在这张面的圈上相邻（首尾也算）。 */
    readonly segments: {
        readonly soft?: Uint8Array;
        readonly count: number;
        readonly ends: Int32Array;
        readonly row: Int32Array;
        readonly faceStart: Int32Array;
        readonly face: Int32Array;
    };
    /** 面：第 i 张的环 = loop[loopStart[i] .. loopStart[i + 1])，points 里的下标；plane = nx ny nz d（n·p = d）；planar = 1 / 0；row = 面那张表的行号。 */
    readonly faces: FaceBoundary & {
        readonly count: number;
        readonly plane: Float64Array;
        readonly planeOrigin?: Float64Array;
        readonly planar: Uint8Array;
        readonly row: Int32Array;
    };
    /** 三角形：corners = 三个角在 points 里的下标；face = 在 faces 里的下标（按面的先后排，同一张面的挨着）。 */
    readonly tris: {
        readonly count: number;
        readonly corners: Int32Array;
        readonly face: Int32Array;
    };
    /** 显式软边的端点及其相邻面，含隐藏边。交线查询用它排除恰好沿软边的区间。 */
    readonly softBoundaries?: {
        readonly ends: Int32Array;
        readonly faceStart: Int32Array;
        readonly face: Int32Array;
    };
    /** 硬表面选面和对齐使用真实三角形覆盖。 */
    readonly planarBrep?: true;
    /** 共面容差，米。 */
    readonly coplanarTol: number;
    /** 位移换算（修改器工单第 4 刀，2026-12-07）：points / segments / faces 里的第 i 个 = 存着的那一行（row）照这个矩阵摆过去的样子。
     *  每样一行 12 个数，3 × 4、一行一行排，这样东西自己的坐标。null = 那一种的每一个都在存着的那一行原来的地方（没有步骤的定义都是 null）。
     *  同一个行号出现两次（存着的和镜出来的）时，哪一次出现就看这里：单位阵 = 存着的那一次。做法（from-*.ts）不交这一格，由缓存本身照 derived attributes 的位移换算填。 */
    readonly motion: {
        readonly points: Float64Array | null;
        readonly segments: Float64Array | null;
        readonly faces: Float64Array | null;
    };
}
/** 三角形按面连续排列。 */
export declare function faceTriangleRange(tris: SnapTarget["tris"], face: number): [number, number];
/** 点自己的面、线段自己的面：从面的圈数出来（两趟：先数、再填）。每种几何的做法拼吸附对象时叫它；只看下标，不认识任何一种几何。 */
export declare function ownFaces(pointCount: number, ends: Int32Array, loopStart: Int32Array, loop: Int32Array, holes?: Pick<FaceBoundary, "firstHole" | "holeAt">): {
    readonly points: {
        readonly faceStart: Int32Array;
        readonly face: Int32Array;
    };
    readonly segments: {
        readonly faceStart: Int32Array;
        readonly face: Int32Array;
    };
};
/** 一种几何交的做法：一份递进来的只读的表 + 这样东西的三角形（三角形的缓存里那一份）→ 吸附对象（是哪样东西由这里盖上，做法不知道）。只许读这份表。
 *  修改器工单第 1 刀（2026-12-07 Claude Fable 5.2）：原来拿读的面和 GUID 自己去读元婴。 */
export type SnapTargetFrom = (tables: AttributeTables, tris: DerivedTriMesh) => Omit<SnapTarget, "asset" | "motion"> | null;
/** 一种几何的那一份：它的三角形缓存 + 它的做法 + 做法自己直接读真相的那几处被写过算不算数。
 *  touched：账上这样东西写过的这些地方，留着的那一份还对不对（true = 得重算）。只用说做法自己读的（三角形缓存读的那几处由三角形缓存报）。可以多报，不许漏。 */
export interface SnapTargetKind {
    readonly tris: DerivedTriMeshes;
    readonly from: SnapTargetFrom;
    touched(a: AssetTouched): boolean;
}
/** 一份 document 上的吸附对象 = 一样派生数据（基类的实例；名单上叫 SnapTarget）。get(g) = 这样东西现在的；读不出来 = null。
 *  别人拍「从头算的」照片时用 fromScratch(g)（基类的：连三角形也从头算）。 */
export type SnapTargets = DerivedData<Guid, SnapTarget | null>;
/** 多圈与显式软边的对账照片，吸附对象和吸附世界共用。 */
export declare function targetBoundaryPhoto(s: SnapTarget): Record<string, Json>;
type Src = {
    readonly reader: AssetReader;
    subscribeChanges(want: {
        readonly json?: boolean;
        readonly tables?: boolean;
    }): DocumentChangeSubscription;
    readonly derived: DerivedDataList;
};
/** 开这份 document 的吸附对象：一份 document 只开一次（名单上叫 SnapTarget，名字重了 = 抛）。随时能扔。
 *  src = 文档（读的面、订阅变动、名单）；attributes = 这份文档的 derived attributes（做法读的表和表的账从它来）。kinds = 按 geometry_type 登记的几种几何（各带自己的三角形缓存和做法）。 */
export declare function openSnapTargets(src: Src, attributes: DerivedAttributes, kinds: Readonly<Record<string, SnapTargetKind>>): SnapTargets;
export {};
