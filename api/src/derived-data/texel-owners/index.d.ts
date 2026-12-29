import type { AssetReader, AssetTouched, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
import { DerivedData, type DerivedDataList, type DerivedDataRead } from "../base.ts";
import type { DerivedAttributes } from "../derived-attributes/index.ts";
import { type DerivedTriMesh, type DerivedTriMeshes } from "../tri-mesh/index.ts";
/** 一份最多多少格（宽 × 高）；再大 = 不算，说原因。 */
export declare const TEXEL_OWNERS_MAX_CELLS: number;
/** 一格的取样点：在最后那一份的哪张面上、平面上的位置。 */
export interface TexelSample {
    readonly face: number;
    readonly u: number;
    readonly v: number;
}
/** 一个定义的一列的那一份。只读；下一次输入变了之后可能被原地补：拿到就用，不留着。 */
export interface TexelOwnersOf {
    /** 这一列占着的范围（从这一列的数算的；不是画布多大）。 */
    readonly width: number;
    readonly height: number;
    /** 每一块有哪几张有位置的小面（最后那一份的面的行号，从小到大；一张都没有 = 空的）。一块 = 存着的一张面的全部小面（定义 ①）。 */
    readonly blockFaces: readonly (readonly number[])[];
    /** 每一格归哪一块（第 y 行第 x 格 = owner[y * width + x]）；没人 = nobody。块数装得下时是 16 位的。整张递给别人用的；问一格用 blockAt。 */
    readonly owner: Uint16Array | Int32Array;
    /** owner 里「没人」写的那个数 = 一共几块（块的号从 0 数到它减一）。 */
    readonly nobody: number;
    /** 这一格归哪一块；没人、不在范围里 = −1。 */
    blockAt(x: number, y: number): number;
    /** 最后那一份的这张面在哪一块里；没有位置 = −1。 */
    blockOf(face: number): number;
    /** 一块在平面上的外框：[u0, v0, u1, v1]。没有小面的块 = [0, 0, 0, 0]。 */
    boundsOf(block: number): readonly [number, number, number, number];
    /** 各圈依次排列（u、v 两个一组，每圈从最小的角起、面积为正的方向）；没有位置 = null。 */
    polygonOn(face: number): CanvasPolygon | null;
    /** 这一格的取样点（定义 ③）；没人、不在范围里 = null。 */
    sample(x: number, y: number): TexelSample | null;
    /** 平面上这一点在这张面上的空间位置（定义自己的坐标，米）；这张面没有多边形 = null。 */
    positionOn(face: number, u: number, v: number): readonly [number, number, number] | null;
}
/** 一种几何交的做法：递进来的表上，角上的那一列（照角的行号排，两个一组）；不在、不是宽 2 的小数 = null。
 *  touched：账上这样东西写过的这些地方，这一列的那一份的格子还对不对（true = 要补）。只挪了点不用报（三角形的缓存会报）。可以多报，不许漏。 */
export interface TexelOwnersKind {
    column(tables: AttributeTables, name: string): ArrayLike<number> | null;
    touched(a: AssetTouched, name: string): boolean;
}
/** 首圈从 0 开始，有洞时 holeAt 给每个洞的首角下标。 */
export type CanvasPolygon = Float64Array & {
    readonly holeAt?: Int32Array;
};
/** 一块多边形（一圈角，u、v 两个一组）和格 (x, y)：格的中心在里面 = "inside"，中心不在、但够得着 = "edge"，够不着 = null（定义 ②）。纯函数，不看归谁。 */
export declare function polygonReachesCell(ring: ArrayLike<number>, x: number, y: number): "inside" | "edge" | null;
/** 平面上的一点 (u, v) 在这张面上的空间位置（定义 ⑥）。这张面的三角形在平面上都没有面积 = null。纯函数：有没有位置由叫的人先问。 */
export declare function positionOnFace(t: DerivedTriMesh, uv: ArrayLike<number>, face: number, u: number, v: number): readonly [number, number, number] | null;
/** 一张小面的多边形（u、v 两个一组）够不够得着格 (x, y)（定义 ②）：够得着 = 取样点 [u, v]（定义 ③）；够不着 = null。纯函数，笔也叫它（绘制返工工单第 13 刀，2026-12-16）。 */
export declare function sampleOnPolygon(polygon: CanvasPolygon, x: number, y: number): readonly [number, number] | null;
type Src = {
    readonly reader: AssetReader;
    readonly derived: DerivedDataList;
};
/** 一份的键是哪个定义的（「照问法放」的问法收的是基类的键；of-document 拿它翻成定义）。 */
export declare const texelOwnersKeyAsset: (key: string) => Guid;
/** 一份文档上的「每一格归谁」= 一样派生数据（名单上叫 TexelOwners）。一个定义的一列一份（键 = 定义 + 列名）。
 *  值的三种：一份；一句话（算不了的原因：三角形读不懂、范围太大）；null（这样东西不是登记了的种类、这一列不在、不是角上宽 2 的小数）。 */
export declare class TexelOwners extends DerivedData<string, TexelOwnersOf | string | null> {
    #private;
    constructor(src: Src, attributes: DerivedAttributes, kinds: Readonly<Record<string, {
        readonly tris: DerivedTriMeshes;
        readonly kind: TexelOwnersKind;
    }>>);
    /** 这个定义的这一列现在的那一份；不是形状、列不在、算不了 = null。 */
    of(asset: Guid, column: string): TexelOwnersOf | null;
    protected compute(key: string, read: DerivedDataRead): TexelOwnersOf | string | null;
    protected patch(key: string, value: TexelOwnersOf | string | null, read: DerivedDataRead): boolean;
    protected photo(v: TexelOwnersOf | string | null): Json;
}
export {};
