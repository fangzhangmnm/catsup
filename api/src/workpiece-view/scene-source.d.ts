import type { DocumentChangeSubscription, AssetReader, Guid } from "../document-model/asset-workpiece/index.ts";
import type { InstancedObjects } from "../document-model/expansion/index.ts";
import { placementsOf } from "../derived-data/placements/index.ts";
import { type HeldJson, type HeldSource, type PoolGeometry, type PoolId, type PoolPlacements, type SceneCursor, type SceneSource } from "../minccino/contract/scene-source.ts";
/** 显示那一层要的文档的口：读的面、订阅变动、名单、实例化物体的表（document 结构上就是）。 */
interface Src {
    readonly reader: AssetReader;
    subscribeChanges(want: {
        readonly json?: boolean;
        readonly tables?: boolean;
    }): DocumentChangeSubscription;
    readonly derived: Parameters<typeof placementsOf>[0]["derived"];
    /** 这个根的实例化物体的表（第五十二刀）。 */
    instances(root: Guid): InstancedObjects;
}
export declare class AssetSceneSource implements SceneSource {
    #private;
    /** src = asset 那一层读的面 + 开工件的账的口 + 实例化物体的表 + 名单（document 就是；不要写的面）。
     *  层的眼睛不在这里递：它是这个根的摆放表的参数（placementsOf(doc, root).eyes，壳去 set）。 */
    constructor(src: Src, root: Guid);
    /** 上一次全部走一遍（pools）时没画的，各几个物体。 */
    get skipped(): {
        readonly missing: number;
        readonly notMesh: number;
        readonly unreadable: number;
    };
    /** 开着的账一起关。 */
    dispose(): void;
    cursor(): SceneCursor;
    pools(): readonly PoolId[];
    geometry(pool: PoolId): PoolGeometry | null;
    placements(pool: PoolId): PoolPlacements;
    placementOf(path: readonly string[]): {
        readonly pool: PoolId;
        readonly id: number;
    } | null;
    /** 每一条路径下面（含它自己）画得出来的每一份摆放（大刀第三十五刀：选中的部件整个标出来）。id = placements 的 ids 里的那一个。 */
    placementsUnder(paths: readonly (readonly string[])[]): {
        readonly pool: PoolId;
        readonly id: number;
    }[];
}
/** 引擎手里的那一份的对照（大刀第四十五刀）：一个视图一份，名字带视图（name）。
 *  snapshot = 先叫引擎把账上的拿完（每帧开头那一下），再问它手里每份形状的摘要；
 *  scratch = 现在从头问这一层每份形状该是什么（放置零个的引擎会放掉，不算），拍同样的摘要。
 *  上岸表第 93 件（edited 2026-11-29 by Claude Fable 5.2；user：三种不是 DerivedData 的老行「用甲，保持旧行为就行」）：它不是 DerivedData，名单不收，所以不再上名单——
 *  历史作废时叫引擎全部重拿，改成听 document 现成的 onBroken；两张照片交给拿着这个对象的人自己比（乱走的测试在比；文档的开发检查暂时不比它）。
 *  上岸表第 96 件（user 没反对的读法，Claude Fable 5.2）：回到名单上的是「交给显示的三角形和线」那样派生数据（DisplayGeometry）；引擎手里显卡上的这一份不是派生数据
 *  （基类不能替它从头算，扔了要重传），照旧不上名单、由拿着这个对象的人比。dispose = 不再听。 */
export interface HeldCheck {
    readonly name: string;
    snapshot(): HeldJson;
    scratch(): HeldJson;
    dispose(): void;
}
export declare function listEngineHeld(doc: {
    onBroken(fn: () => void): () => void;
}, name: string, src: SceneSource, engine: HeldSource): HeldCheck;
export {};
