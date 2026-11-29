import type { AssetReader, DocumentChangeSubscription, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { type InstanceId, type InstancedObjects } from "../../document-model/expansion/index.ts";
import { DerivedData, DerivedDataInputParameter, type DerivedDataList } from "../base.ts";
/** 掩码的两位。 */
export declare const DRAWN = 1, SELECTABLE = 2;
/** 全场那一份的键（几何的键 = 它的 GUID）。 */
export declare const SCENE: null;
export type PlacementsKey = Guid | typeof SCENE;
/** 这一层的眼睛开着吗（壳递进来）。 */
export type EyeOpen = (layer: Guid) => boolean;
/** 一份几何画的那几行。 */
export interface AssetPlacements {
    readonly rows: readonly InstanceId[];
}
/** 全场：每一行（照走的先后）和它的掩码（DRAWN | SELECTABLE）。 */
export interface ScenePlacements {
    readonly count: number;
    readonly rows: readonly InstanceId[];
    readonly mask: Uint8Array;
}
type Src = {
    readonly reader: AssetReader;
    subscribeChanges(want: {
        readonly json?: boolean;
    }): DocumentChangeSubscription;
    readonly derived: DerivedDataList;
    instances(root: Guid): InstancedObjects;
};
/** 一个根的摆放表。 */
export declare class Placements extends DerivedData<PlacementsKey, AssetPlacements | ScenePlacements> {
    #private;
    /** 哪个根。 */
    readonly root: Guid;
    /** 这个根的实例表：矩阵、路径、锁这些读的人拿行号问它。 */
    readonly table: InstancedObjects;
    /** 层的眼睛（壳更新的参数）：壳 set 一个新的问法；不 set = 都开着。 */
    readonly eyes: DerivedDataInputParameter<EyeOpen>;
    constructor(src: Src, root: Guid);
    /** 这份几何画的那几行。几何不在文档里 = 空的，不留（没有东西可留；它回来了，实例表的账会报）。 */
    ofAsset(asset: Guid): AssetPlacements;
    /** 全场每一行和掩码。 */
    scene(): ScenePlacements;
    /** 一行现在的掩码（现问，不留）。 */
    mask(id: InstanceId): number;
    /** 一行为什么不画（现问，不留）；画 = null。 */
    whyNotDrawn(id: InstanceId): "hidden" | "missing" | null;
    protected compute(key: PlacementsKey): AssetPlacements | ScenePlacements;
    /** 照路拍（行号只在内存里，不进照片）。 */
    protected photo(v: AssetPlacements | ScenePlacements): Json;
    protected keyName(key: PlacementsKey): string;
}
/** 这份文档里这个根的摆放表：第一次问才开，同一个根只有一份（显示、吸附、拾取拿到的是同一个），跟文档同寿命——照实例表 document.instances(root) 的样子。
 *  名单上叫 Placements:<根>。src = 文档（读的面、订阅变动、名单、实例表）。 */
export declare function placementsOf(src: Src, root: Guid): Placements;
export {};
