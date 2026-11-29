import type { AssetChanges, DocumentChangeSubscription, AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import type { InstancedObjects } from "../../document-model/expansion/index.ts";
import type { PointerFrame, Viewport } from "../../view/pointer-frame.ts";
import { type SnapWorld } from "./world.ts";
import { type ScreenIndex } from "./screen-index.ts";
export interface SnapCache {
    /** 现在的世界。先取账（同步点）：几何变了的东西，丢掉它那一份样子；摆放、藏没藏、现在在哪一层变了就重摆；没变的原样交回（同一个对象）。 */
    world(root: Guid, activePath: readonly string[]): SnapWorld;
    /** 这个世界在这台相机、这个视口下的屏幕索引。相机、视口、世界都没变 = 原样交回。投不到屏幕的度量（VR）= null，引擎退回全扫。 */
    index(world: SnapWorld, pf: PointerFrame, vp: Viewport): ScreenIndex | null;
    close(): void;
}
/** 名单上的一行（形状照 src/document-model/derived 的 Listed 写）。 */
interface ListedRow {
    rebuild(): void;
    readonly fault: null;
    readonly loadBearing: boolean;
    readonly discard: "anytime";
    snapshot(): Json;
    scratch(): Json;
}
type Src = {
    readonly reader: AssetReader;
    subscribeChanges(want: {
        readonly json?: boolean;
        readonly tables?: boolean;
    }): DocumentChangeSubscription;
    onChanges?(fn: (c: AssetChanges) => void): () => void;
    /** 同一份 document 的名单：世界、屏幕索引各登一行（大刀第四十三刀）。 */
    readonly derived: {
        add(name: string, listed: ListedRow): () => void;
        get(name: string): unknown;
    };
    /** 这个根的实例化物体的表（第五十二刀；document.instances）。 */
    instances(root: Guid): InstancedObjects;
};
/** 一份吸附世界逐栏拍成普通 JSON（路径、样子的每一列、矩阵、层级档、锁、帧）：名单拍照用（大刀第四十三刀从 test/snap-check.ts 的 snapWorldLook 搬来）。
 *  第五十五刀：路径、矩阵、锁照世界的读法拿（留着的那一份 = 现问表；从头走的那一份 = 走的时候记下的）。 */
export declare function worldPhoto(w: SnapWorld): Json;
/** name：这个视图在名单上的名字（boot 给 "Snap"），名单上登 <name>World、<name>ScreenIndex 两行（不承重）。 */
export declare function openSnapCache(src: Src, name: string): SnapCache;
export {};
