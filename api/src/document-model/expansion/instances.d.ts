import type { Guid } from "../asset-workpiece/index.ts";
import { type PartSource } from "../../derived-data/part-graph/index.ts";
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
/** 一个根一张表（统筹 11-26 第 5 条）：document.instances(root) 第一次问才建，跟 document 同寿命（不放掉：统筹 11-26 收回；以后根多了怎么放记在欠账页）。名单上每张一行，名字带根。 */
export declare class InstanceTables {
    #private;
    constructor(src: PartSource);
    of(root: Guid): InstancedObjects;
}
