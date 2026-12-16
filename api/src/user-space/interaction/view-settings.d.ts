import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Workbench } from "../workbench/index.ts";
import { type EditAidTier } from "../workbench/keys.ts";
import type { OptionValue } from "../../controller/tool-options.ts";
import { type ViewSettingsDisplay } from "./ui-interface.ts";
export interface ViewSettingsDeps {
    readonly wb: Workbench;
    readonly scene: Guid;
    /** 提示行说一句。 */
    readonly say: (text: string) => void;
    /** 编辑辅助的「自动」在现在的画风里是哪一档（kernel.ts 的 autoTier）。 */
    readonly autoTier?: () => {
        readonly gizmo: Exclude<EditAidTier, "auto">;
        readonly element: Exclude<EditAidTier, "auto">;
    } | null;
}
export interface ViewSettings {
    display(): ViewSettingsDisplay;
    /** 这一项归这里 = 做了、交回 true；不归这里 = false。 */
    act(id: string): boolean;
    /** 这一格归这里 = 写了、交回 true；不归这里 = false。 */
    set(group: string, key: string, value: OptionValue): boolean;
}
export declare function openViewSettings(d: ViewSettingsDeps): ViewSettings;
