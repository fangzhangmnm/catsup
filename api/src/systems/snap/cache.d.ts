import type { AssetReader, DocumentChangeSubscription, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { DerivedDataList } from "../../derived-data/base.ts";
import type { InstancedObjects } from "../../document-model/expansion/index.ts";
import type { PointerFrame, Viewport } from "../../view/pointer-frame.ts";
import { type SnapWorld } from "../../derived-data/snap-world/index.ts";
import { type ScreenIndex } from "../../derived-data/screen-index/index.ts";
export interface SnapCache {
    /** 现在的世界（root 这个根、现在在 activePath 这一层）。没动 = 原样交回（同一个对象）。 */
    world(root: Guid, activePath: readonly string[]): SnapWorld;
    /** 这个世界在这台相机、这个视口下的屏幕索引。相机、视口、世界都没变 = 原样交回。投不到屏幕的度量（VR）= null，引擎退回全扫。
     *  world 要是刚从 world() 拿的那一个：中间写过、或者又问了别的层 = 抛（索引是照现在的世界建的，对不上）。 */
    index(world: SnapWorld, pf: PointerFrame, vp: Viewport): ScreenIndex | null;
    close(): void;
}
type Src = {
    readonly reader: AssetReader;
    subscribeChanges(want: {
        readonly json?: boolean;
        readonly tables?: boolean;
    }): DocumentChangeSubscription;
    /** 同一份 document 的名单：世界、屏幕索引每个根各登一行。 */
    readonly derived: DerivedDataList & {
        get(name: string): unknown;
    };
    /** 这个根的实例化物体的表（document.instances）。 */
    instances(root: Guid): InstancedObjects;
};
/** name：这个视图在名单上的名字（boot 给 "Snap"），名单上登 <name>World:<根>、<name>ScreenIndex:<根>（每个问过的根各一行，都不承重）。 */
export declare function openSnapCache(src: Src, name: string): SnapCache;
export {};
