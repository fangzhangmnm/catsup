import type { AssetCursor, AssetReader, AssetTouched, Guid } from "../../../lib/asset-workpiece/index.ts";
import type { Json } from "../../../lib/undo/index.ts";
/** 一样网格切好的样子。数组照表的行号排（点、面），一张面的东西在它自己那一段里。只读。 */
export interface DerivedTriMesh {
    /** 点表、面表各有几行（含一步当中暂时死着的行）。 */
    readonly pointRows: number;
    readonly faceRows: number;
    /** 点在哪（米），三个一组，照点的行号。死着的行 = 0（不许读）。 */
    readonly position: Float64Array;
    /** 面 f 的一圈 = 第 ringStart[f] 到 ringStart[f + 1] 格（照先后，从这张面的第一个角起）：ringCorner = 角的行，ringPoint = 那个角的点的行。死着的面 = 空。 */
    readonly ringStart: Int32Array;
    readonly ringCorner: Int32Array;
    readonly ringPoint: Int32Array;
    /** 面 f 的法向（一圈点的 Newell 法向，归一），三个一组。不到三个角、面积是零 = 0 0 0。 */
    readonly normal: Float64Array;
    /** 面 f 的三角形 = 从第 triStart[f] 个起的 triCount[f] 个（位子按「角数 − 2」留，没切出来的位子不许读）。
     *  一个三角形 = tri 里连着的三格，每格是环上的位置 j（相对这张面的第一个角）：它的角 = ringCorner[ringStart[f] + j]，它的点 = ringPoint[ringStart[f] + j]。
     *  绕向 = 这张面的绕向。面积是零、切不开的面 triCount = 0。 */
    readonly triStart: Int32Array;
    readonly triCount: Int32Array;
    readonly tri: Int32Array;
}
/** 账上写过的东西对一份留着的三角形算哪一种：clean = 没关系；patch = 能原地补；rebuild = 得从头算。 */
export type TriMeshDirt = "clean" | "patch" | "rebuild";
/** 一个部门交的插座：它那一种几何怎么变成 DerivedTriMesh。S = 部门算的时候顺手留下、只有它自己补的时候用的东西（服务不看）。
 *  三个函数抛了都不要紧：build 抛 = 读不懂（原因 = 那个错）；patch 抛 = 当作补不了，服务从头算。 */
export interface TriMeshKind<S> {
    /** 从真相从头算一份。读不懂 = 原因那一句。只许读这样东西算改过的地方。 */
    build(r: AssetReader, g: Guid): {
        readonly mesh: DerivedTriMesh;
        readonly state: S;
    } | string;
    /** 账上这样东西写过的这些地方，对留着的那一份算哪一种。可以往重里报，不许往轻里报。 */
    touched(a: AssetTouched): TriMeshDirt;
    /** 照现在的真相原地补 mesh（和 state）。补完必须和 build 从头算的一样。补不了 = false。 */
    patch(r: AssetReader, g: Guid, mesh: DerivedTriMesh, state: S): boolean;
}
/** 一份文档里一种几何的三角形缓存。get = 这样东西现在的（读不懂 = 原因那一句）；fresh = 不看留着的、从真相从头算一份（别人拍「从头算的」照片时用）。 */
export interface DerivedTriMeshes {
    get(g: Guid): DerivedTriMesh | string;
    fresh(g: Guid): DerivedTriMesh | string;
    close(): void;
}
/** 名单上的一行（形状照 document 的名单收的那一个写）。 */
interface Row {
    rebuild(): void;
    readonly fault: null;
    readonly loadBearing: boolean;
    readonly discard: "anytime";
    snapshot(): Json;
    scratch(): Json;
}
/** 开这份文档里 kindName 这一种几何的三角形缓存：一种只开一次（名单上叫 DerivedTriMesh:<kindName>，名字重了 = 抛）。不承重：规矩和写之前都不问它。随时能扔。
 *  src = 注册单的 derived 钩子拿到的那个（读的面、开账、名单）。 */
export declare function openDerivedTriMeshes<S>(src: {
    readonly reader: AssetReader;
    cursor(want: {
        readonly tables?: boolean;
    }): AssetCursor;
    readonly derived: {
        add(name: string, row: Row): () => void;
    };
}, kindName: string, kind: TriMeshKind<S>): DerivedTriMeshes;
export {};
