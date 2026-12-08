import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Step, StepSource } from "../../derived-data/derived-attributes/step.ts";
import type { ModifierRegistry } from "./registry.ts";
/** 清单里这一刻算的条目，照先后：条目的 guid、种类、交给 derived attributes 的一步。不算的、人关着的不在里面。derived attributes 的清单、应用（modifier.apply）都读这一份。 */
export declare function runningItems(registry: ModifierRegistry, reader: AssetReader, asset: Guid): readonly {
    readonly guid: string;
    readonly type: string;
    readonly step: Step;
}[];
export declare function modifierSteps(registry: ModifierRegistry): StepSource;
