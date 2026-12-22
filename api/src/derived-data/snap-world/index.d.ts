import type { Json } from "../../document-model/undo/index.ts";
import type { OccurrenceId } from "../../document-model/expansion/index.ts";
import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import { DerivedData, DerivedDataInputParameter, type DerivedDataList, type DerivedDataRead } from "../base.ts";
import { type Placements } from "../placements/index.ts";
import { type SnapTarget, type SnapTargets } from "../snap-target/index.ts";
export interface SnapWorld {
    readonly count: number;
    /** 第 k 份是实例表里的哪一行（只在内存里；拾取交出去的是 path）。 */
    instance(k: number): OccurrenceId;
    shape(k: number): SnapTarget;
    tier(k: number): 0 | 1 | 2;
    /** 从根下来的部件 GUID（新数组）。 */
    path(k: number): string[];
    /** 世界矩阵（3×4 行优先，拷贝）。 */
    matrix(k: number): Float64Array;
    /** 全部 count 份的矩阵照先后写进 out（至少 12 × count 长）：一次问里成批读。 */
    matricesInto(out: Float64Array): void;
    /** 一路传下来是不是锁着（不能改；拾取交出去，工具自己拒；吸附不看）。 */
    locked(k: number): boolean;
    /** 是不是锁定了选择（物体一路传下来的，或者往上哪一行的层锁了；摆放表的 SELECTABLE 那一位反过来）。拾取照常算、交出去，选的那一步拒；吸附不看。 */
    selectLocked(k: number): boolean;
    /** 路径是这一条的那一份在第几个（不在这一份世界里 = -1）。 */
    find(path: readonly string[]): number;
    readonly frame: {
        readonly origin: Pt3;
        readonly x: Pt3;
        readonly y: Pt3;
        readonly z: Pt3;
    };
}
/** 一份吸附的世界逐栏拍成普通 JSON（路径、样子的每一列、矩阵、层级档、两个锁、帧）：名单拍照用。 */
export declare function worldPhoto(w: SnapWorld): Json;
/** 一个根、一个问的人（一个视图）的吸附的世界：一样派生数据，只有一份。world() = 现在的；没动 = 同一个对象。 */
export declare class SnapWorlds extends DerivedData<null, SnapWorld> {
    #private;
    /** 现在在哪一层（壳更新的参数）：从根下来的部件 GUID；[] = 根上。 */
    readonly activePath: DerivedDataInputParameter<readonly string[]>;
    /** name = 名单上的名字。 */
    constructor(name: string, list: DerivedDataList, placements: Placements, targets: SnapTargets);
    /** 现在的世界。 */
    world(): SnapWorld;
    protected compute(_key: null, read: DerivedDataRead): SnapWorld;
    protected photo(w: SnapWorld): Json;
    protected keyName(): string;
}
