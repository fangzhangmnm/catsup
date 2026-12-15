import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Workbench } from "../workbench/index.ts";
export interface ActivePathNow {
    /** 现在在哪一层：从根下来的一串部件的 guid，[] = 根这一层。场景读得出来时，这条路一定走得通。 */
    readonly path: readonly string[];
    /** 存着的那条路比 path 长 = 后面几段指着的部件不在了。 */
    readonly cut: boolean;
}
/** 场景读不出来（没有能读的编辑器场景、根不在了）= 没有东西可走：照存着的原样交、cut = false；这种时候叫的人本来就各自先查场景。 */
export declare function readActivePath(reader: AssetReader, wb: Workbench, scene: Guid): ActivePathNow;
/** 现在在哪一层。 */
export declare const activePath: (reader: AssetReader, wb: Workbench, scene: Guid) => readonly string[];
