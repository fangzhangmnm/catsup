import type { AssetReader, AssetTouched, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
import { DerivedData, type DerivedDataList } from "../base.ts";
import type { DerivedAttributes } from "../derived-attributes/index.ts";
/** 一样网格切好的样子。数组照表的行号排（点、面），一张面的东西在它自己那一段里。只读。 */
export interface DerivedTriMesh {
    /** 点表、面表各有几行（含一步当中暂时死着的行）。 */
    readonly pointRows: number;
    readonly faceRows: number;
    /** 点在哪（米），三个一组，照点的行号。死着的行 = 0（不许读）。 */
    readonly position: Float64Array;
    /** 面 f 的角（外圈在先）= 第 ringStart[f] 到 ringStart[f + 1] 格（照先后，从这张面的第一个角起）：ringCorner = 角的行，ringPoint = 那个角的点的行。死着的面 = 空。 */
    readonly ringStart: Int32Array;
    readonly ringCorner: Int32Array;
    readonly ringPoint: Int32Array;
    /** 面 f 的洞首是 holeAt[firstHole[f]..firstHole[f+1])，值是整份角数组的下标。没洞的缓存省略这两列。 */
    readonly firstHole?: Int32Array;
    readonly holeAt?: Int32Array;
    /** 面 f 的单位法向，朝向随外圈。三个一组。不到三个角、面积是零 = 0 0 0。 */
    readonly normal: Float64Array;
    /** 面 f 的三角形 = 从第 triStart[f] 个起的 triCount[f] 个（位子按「角数 + 两倍洞数 − 2」留，没切出来的位子不许读）。
     *  一个三角形 = tri 里连着的三格，每格是本面角序中的位置 j（相对这张面的第一个角）：它的角 = ringCorner[ringStart[f] + j]，它的点 = ringPoint[ringStart[f] + j]。
     *  绕向 = 这张面的绕向。面积是零、切不开的面 triCount = 0。 */
    readonly triStart: Int32Array;
    readonly triCount: Int32Array;
    readonly tri: Int32Array;
}
/** 依次交外圈和各洞在 ringCorner / ringPoint 中的左闭右开范围。空面不访问。 */
export declare function forEachFaceRing(mesh: DerivedTriMesh, face: number, visit: (start: number, end: number) => void): void;
/** 角的画布坐标逐圈闭合。只取合计面积的绝对值，任一无效角使整张面没有位置。 */
export declare function faceHasCanvasPlace(mesh: DerivedTriMesh, uv: ArrayLike<number>, face: number): boolean;
/** 一个三角形的缓存读 derived attributes 的哪一份表。 */
export type TriMeshReads = "final" | "traceable";
/** 账上写过的东西对一份留着的三角形算哪一种：clean = 没关系；patch = 能原地补；rebuild = 得从头算。 */
export type TriMeshDirt = "clean" | "patch" | "rebuild";
/** 一个部门交的插座：它那一种几何怎么变成 DerivedTriMesh。S = 部门算的时候顺手留下、只有它自己补的时候用的东西（服务不看）。
 *  三个函数抛了都不要紧：build 抛 = 读不懂（原因 = 那个错）；patch 抛 = 当作补不了，服务从头算。 */
export interface TriMeshKind<S> {
    /** 从递进来的表从头算一份。读不懂 = 原因那一句。只许读这份表。 */
    build(tables: AttributeTables): {
        readonly mesh: DerivedTriMesh;
        readonly state: S;
    } | string;
    /** 账上这样东西写过的这些地方，对留着的那一份算哪一种。可以往重里报，不许往轻里报。 */
    touched(a: AssetTouched): TriMeshDirt;
    /** touched 说 patch 的那一笔账里，可能挪过的是哪几个点（点表的行号，升序、不重）。null = 说不出，补的时候全部看。 */
    movedPoints(a: AssetTouched): Int32Array | null;
    /** 照递进来的表现在的样子原地补 mesh（和 state）。补完必须和 build 从头算的一样。补不了 = false。
     *  points = 上一次算好（补好）以来可能挪过的点：只会多，不会漏，可能有超出点表的行号；null = 全部看。 */
    patch(tables: AttributeTables, mesh: DerivedTriMesh, state: S, points: Int32Array | null): boolean;
}
/** 一份文档里一种几何的三角形缓存 = 一样派生数据（基类的实例）。get(g) = 这样东西现在的（读不懂 = 原因那一句）；
 *  别的派生数据拿它当输入 = listen(它, …)，算的时候 read(它, g)；close() = 关。 */
export type DerivedTriMeshes = DerivedData<Guid, DerivedTriMesh | string>;
/** 开这份文档里 kindName 这一种几何的三角形缓存（名单上叫 DerivedTriMesh:<kindName>；读回得到存着的那一份的叫 DerivedTriMesh:<kindName>:traceable；名字重了 = 抛）。随时能扔。
 *  src = 文档（「这样东西还在不在」、名单）；attributes = 这份文档的 derived attributes（表和账都从它来）。
 *  which = 读 derived attributes 的哪一份表；shareWith = 读最后那一份的那个缓存：这样东西的两份表是同一个对象时直接交它留着的，不另切。 */
export declare function openDerivedTriMeshes<S>(src: {
    readonly reader: Pick<AssetReader, "has">;
    readonly derived: DerivedDataList;
}, attributes: DerivedAttributes, kindName: string, kind: TriMeshKind<S>, which?: TriMeshReads, shareWith?: DerivedTriMeshes | null): DerivedTriMeshes;
