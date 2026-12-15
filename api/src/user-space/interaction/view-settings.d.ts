import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Workbench } from "../workbench/index.ts";
import type { OptionValue } from "../../controller/tool-options.ts";
import { type ViewSettingsDisplay } from "./ui-interface.ts";
export interface ViewSettingsDeps {
    readonly wb: Workbench;
    readonly scene: Guid;
    /** 提示行说一句。 */
    readonly say: (text: string) => void;
    /** 色阶量化曲线这一屏统计出来的推荐值（不量化、还没画 = null）。 */
    readonly suggestedCurve?: () => number | null;
}
export interface ViewSettings {
    display(): ViewSettingsDisplay;
    /** 这一项归这里 = 做了、交回 true；不归这里 = false。 */
    act(id: string): boolean;
    /** 这一格归这里 = 写了、交回 true；不归这里 = false。 */
    set(group: string, key: string, value: OptionValue): boolean;
}
export declare function openViewSettings(d: ViewSettingsDeps): ViewSettings;
