import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { type InteractionActionItem } from "./ui-interface.ts";
export interface LayerPathDeps {
    readonly reader: AssetReader;
    readonly scene: Guid;
    layerPath(): readonly string[];
    setLayerPath(p: readonly string[]): void;
    say(text: string): void;
}
export interface LayerPathBar {
    /** 从最外面一层到现在这一层，一段一项；现在这一层 state = "on"。场景读不出 = null。 */
    display(): readonly InteractionActionItem[] | null;
    /** 点了一段。不是这一行的 = false。 */
    act(id: string): boolean;
}
export declare function openLayerPath(d: LayerPathDeps): LayerPathBar;
