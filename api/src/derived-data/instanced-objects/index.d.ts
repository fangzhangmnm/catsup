import type { AssetReader, AssetTouched, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { type PartSource } from "../part-graph/index.ts";
import { DerivedData } from "../base.ts";
/** 一个实例化物体的身份：槽号 + 代数。只在内存里（不许进文件、命令参数、撤销历史、选区）。 */
export type InstanceId = number & {
    readonly __instanceId: never;
};
/** 一次取账交的。died 和 diedAsset 一一对上：diedAsset[i] = died[i] 那一行死的时候摆的是哪样东西（统筹 11-26：显示要知道哪份形状少了一个摆放）。
 *  同一趟里生了又死的两边都不出现。 */
export interface InstanceChanges {
    readonly born: readonly InstanceId[];
    readonly died: readonly InstanceId[];
    readonly diedAsset: readonly Guid[];
    readonly changed: readonly InstanceId[];
}
/** 一本账：take 交上一次 take 以来的（null = 全部重来：开账后的第一次、从头重算过）；close 之后不再记。 */
export interface InstanceCursor {
    take(): InstanceChanges | null;
    close(): void;
}
/** 成批读（显示、引擎的循环用）：按槽号的列，活的视图，只在下一次补账之前有效；不许留、不许改。 */
export interface InstanceColumns {
    /** 槽号 0 .. size-1；alive[i] = 0 的槽是空的，别的列在那一格没有意思。 */
    readonly size: number;
    readonly alive: Uint8Array;
    readonly parent: Int32Array;
    readonly part: readonly (Guid | null)[];
    readonly asset: readonly Guid[];
    readonly matrix: Float64Array;
    readonly hidden: Uint8Array;
    readonly locked: Uint8Array;
    readonly selectLocked: Uint8Array;
    readonly layer: readonly (Guid | null)[];
    readonly missing: Uint8Array;
    readonly looped: Uint8Array;
    /** 这个槽现在那一行的 id（空槽 = 抛）。 */
    id(slot: number): InstanceId;
}
/** 一个根的实例化物体的表，对外只有读法（统筹 11-26：照 PartReads 的先例；名单那五样只给名单）。
 *  不变量（统筹 11-26）：一个活着的 id，它的 parent、part、asset 一辈子不变；会变的只有 matrix / hidden / locked / selectLocked / layer / missing / looped。
 *  部件改指（asset 从 A 换成 B）= 那一行连同下面整枝死，新的一行生（新 id）。根那一行的 asset 不会换，在不在只是 missing 来回，id 不变。
 *  读死了的 id 抛（alive 除外）。根那样东西 = asset(root)。根那样东西不在了 = 根那一行标着找不到（下面没有行）；回来了照账补，根那一行的 id 不变。 */
export interface InstancedObjects {
    /** 根那一行。 */
    readonly root: InstanceId;
    /** 这个 id 现在还是活的一行。只有它读死了的 id 不抛。 */
    alive(id: InstanceId): boolean;
    /** 照路（从根下来的部件 GUID）找那一行；[] = 根。没有 = undefined。路里重了的部件 GUID 取第一个。 */
    instance(path: readonly Guid[]): InstanceId | undefined;
    /** 从根下来的部件 GUID；根 = 空的。 */
    path(id: InstanceId): Guid[];
    parent(id: InstanceId): InstanceId | null;
    /** 孩子，照部件的先后。绕回来的、找不到的、没有部件的 = 空。 */
    children(id: InstanceId): readonly InstanceId[];
    part(id: InstanceId): Guid | null;
    asset(id: InstanceId): Guid;
    /** 世界矩阵（12 个 f64，3×4 行优先，最后一列是平移）：一份拷贝。 */
    matrix(id: InstanceId): Float64Array;
    /** 摆着 asset 的那些活行（第五十四刀）。画不画不归它：藏着的、绕回来的、找不到的照样交。没有 = 空。
     *  先后稳定：一行活着的时候，它相对别的活行的先后不变（新生的行可能排在任何位置）。 */
    instancesOf(asset: Guid): readonly InstanceId[];
    /** 成批读世界矩阵（第五十四刀）：ids 里每一个 12 个数照先后写进 out（out 至少 12 × ids.length 长）。有一个不是活的 id、out 不够长 = 抛，out 一格不写。 */
    matricesInto(ids: ArrayLike<InstanceId>, out: Float64Array): void;
    hidden(id: InstanceId): boolean;
    locked(id: InstanceId): boolean;
    /** 一路传下来是不是锁了选择（物体这一头：自己或者上一级的 edit.select_locked；层的那一头不在这一列）。 */
    selectLocked(id: InstanceId): boolean;
    layer(id: InstanceId): Guid | null;
    missing(id: InstanceId): boolean;
    looped(id: InstanceId): boolean;
    /** 成批读：按槽号的列（活的视图，下一次补账之前有效）。 */
    columns(): InstanceColumns;
    /** 开一本账。开账后的第一次 take 交 null。 */
    cursor(): InstanceCursor;
}
type Account = ReadonlyMap<Guid, AssetTouched>;
/** 表本身（不交出去）：读法 = InstancedObjects。一个根一个对象、用到底；什么时候补、什么时候从头走由 InstanceTables（基类）定，经 fresh 叫回去。 */
declare class InstanceTable implements InstancedObjects {
    #private;
    /** 上一次补之后收到的账，照先后（InstanceTables 往里放；没留着这一份时清掉）。 */
    readonly pending: Account[];
    constructor(reader: AssetReader, root: Guid, freshen: () => void);
    /** 全部扔掉、从头走：所有 id 都换，每本开着的细账下一次 take 交 null。抛了 = 原样往外抛。 */
    rebuildNow(): void;
    /** 把记着的账照先后补进来。 */
    patchNow(): void;
    /** 现在的样子的照片（不先补账：叫的人已经补过）。 */
    photoNow(): Json;
    /** 照 walk 从头走一遍的照片（不动这张表）。 */
    scratchPhoto(): Json;
    /** 根那一行。 */
    get root(): InstanceId;
    /** 这个 id 现在还是活的一行。只有它读死了的 id 不抛。 */
    alive(id: InstanceId): boolean;
    /** 照路（从根下来的部件 GUID）找那一行；[] = 根。没有 = undefined。路里重了的部件 GUID 取第一个。 */
    instance(path: readonly Guid[]): InstanceId | undefined;
    /** 从根下来的部件 GUID；根 = 空的。 */
    path(id: InstanceId): Guid[];
    parent(id: InstanceId): InstanceId | null;
    /** 孩子，照部件的先后。绕回来的、找不到的、没有部件的 = 空。 */
    children(id: InstanceId): readonly InstanceId[];
    part(id: InstanceId): Guid | null;
    asset(id: InstanceId): Guid;
    /** 世界矩阵（12 个 f64，3×4 行优先，最后一列是平移）：一份拷贝。 */
    matrix(id: InstanceId): Float64Array;
    instancesOf(asset: Guid): readonly InstanceId[];
    matricesInto(ids: ArrayLike<InstanceId>, out: Float64Array): void;
    hidden(id: InstanceId): boolean;
    locked(id: InstanceId): boolean;
    selectLocked(id: InstanceId): boolean;
    layer(id: InstanceId): Guid | null;
    missing(id: InstanceId): boolean;
    looped(id: InstanceId): boolean;
    /** 成批读：按槽号的列（活的视图，下一次补账之前有效）。 */
    columns(): InstanceColumns;
    /** 开一本账。开账后的第一次 take 交 null。 */
    cursor(): InstanceCursor;
}
/** 「从头算一份」交的东西：不是一张表，是照 walk 走出来的照片（见文件头）。 */
interface ScratchShot {
    readonly scratchPhoto: Json;
}
/** 实例化物体的表：一样派生数据，键 = 根，一个根一份（document.instances(root) 第一次问才算）。名单上一行 Instances，照片里一个根一格。
 *  根不在工件里了不放掉（根那一行标着找不到；统筹 11-26）；以后根多了怎么放归「派生数据的寿命」那一件。 */
export declare class InstanceTables extends DerivedData<Guid, InstanceTable | ScratchShot> {
    #private;
    constructor(src: PartSource);
    /** 这个根的表（读法）。同一个根交的永远是同一个对象。 */
    of(root: Guid): InstancedObjects;
    /** 从头走：在这个根原来的对象上做（开着的细账交 null、id 全换）。 */
    protected compute(root: Guid): InstanceTable;
    protected patch(_root: Guid, v: InstanceTable | ScratchShot): boolean;
    protected photo(v: InstanceTable | ScratchShot): Json;
    /** 从头算一份、不动留着的：照 walk 走出来的照片（不是一张表：表要在原来的对象上重建，那会动留着的）。 */
    fromScratch(root: Guid): ScratchShot;
}
export {};
