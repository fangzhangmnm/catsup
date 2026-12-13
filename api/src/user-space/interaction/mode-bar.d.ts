import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Workbench } from "../workbench/index.ts";
import { type EditMode } from "../workbench/keys.ts";
import { type ModeDisplay, type PaintTargetDisplay } from "./ui-interface.ts";
/** 每个模式给人看的名字和图标。 */
export declare const MODE_FACES: {
    readonly [m in EditMode]: {
        readonly label: string;
        readonly icon: string;
        readonly tip: string;
    };
};
export interface ModeBarDeps {
    readonly reader: AssetReader;
    readonly wb: Workbench;
    readonly scene: Guid;
    /** 现在在的这一层摆的定义；走不通 = null。 */
    layerAsset(): Guid | null;
    say(text: string): void;
}
export interface ModeBar {
    mode(): ModeDisplay;
    paintTarget(): PaintTargetDisplay | null;
    /** 点了一项。不是这两格的 = false。 */
    act(id: string): boolean;
}
export declare function openModeBar(d: ModeBarDeps): ModeBar;
