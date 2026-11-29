import type { AssetReader, DocumentChangeSubscription, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import type { InstancedObjects } from "../../document-model/expansion/index.ts";
import type { PointerFrame, Viewport } from "../../view/pointer-frame.ts";
import { type SnapWorld } from "../../derived-data/snap-world/index.ts";
import { type ScreenIndex } from "./screen-index.ts";
export interface SnapCache {
    /** 现在的世界（root 这个根、现在在 activePath 这一层）。没动 = 原样交回（同一个对象）。 */
    world(root: Guid, activePath: readonly string[]): SnapWorld;
    /** 这个世界在这台相机、这个视口下的屏幕索引。相机、视口、世界都没变 = 原样交回。投不到屏幕的度量（VR）= null，引擎退回全扫。 */
    index(world: SnapWorld, pf: PointerFrame, vp: Viewport): ScreenIndex | null;
    close(): void;
}
/** 名单上的一行（形状照 src/document-model/derived 的 Listed 写）。 */
interface ListedRow {
    rebuild(): void;
    readonly fault: {
        readonly error: unknown;
    } | null;
    readonly loadBearing: boolean;
    readonly discard: "never" | "leaveEditTime" | "anytime";
    snapshot(): Json;
    scratch(): Json;
}
type Src = {
    readonly reader: AssetReader;
    subscribeChanges(want: {
        readonly json?: boolean;
        readonly tables?: boolean;
    }): DocumentChangeSubscription;
    /** 同一份 document 的名单：世界（每个根一行）、屏幕索引各登一行。 */
    readonly derived: {
        add(name: string, listed: ListedRow): () => void;
        get(name: string): unknown;
    };
    /** 这个根的实例化物体的表（document.instances）。 */
    instances(root: Guid): InstancedObjects;
};
/** name：这个视图在名单上的名字（boot 给 "Snap"），名单上登 <name>World:<根>（每个问过的根一行）、<name>ScreenIndex（不承重）。 */
export declare function openSnapCache(src: Src, name: string): SnapCache;
export {};
