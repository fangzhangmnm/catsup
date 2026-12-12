import type { AssetWriter, Guid } from "../asset-workpiece/index.ts";
import { type CommandRegistry } from "../command-registry/index.ts";
import type { Json } from "../undo/index.ts";
/** 把部件的动作经登记册登记。名字都以 "document.part." 或者 "document.asset." 开头。 */
export declare function registerPartCommands(reg: CommandRegistry<AssetWriter>, definitions?: {
    readonly definitionOnly: ReadonlySet<string>;
}): void;
declare module "../command-registry/index.ts" {
    interface DocumentModelCommandMap {
        "document.part.add": {
            readonly owner: Guid;
            readonly entry: {
                readonly guid: Guid;
                readonly asset: Guid;
                readonly override?: {
                    readonly [property: string]: Json;
                };
            };
            readonly before?: string;
        };
        "document.part.delete": {
            readonly owner: Guid;
            readonly parts: readonly string[];
        };
        "document.part.reorder": {
            readonly owner: Guid;
            readonly part: string;
            readonly before?: string;
        };
        "document.part.revert_property_override": {
            readonly owner: Guid;
            readonly parts: readonly string[];
            readonly property: string;
        };
        "document.part.set_asset": {
            readonly owner: Guid;
            readonly parts: readonly string[];
            readonly asset: Guid;
        };
        "document.part.set_owner": {
            readonly owner: Guid;
            readonly part: string;
            readonly new_owner: Guid;
        };
        "document.part.set_property": {
            readonly owner: Guid;
            readonly parts: readonly string[];
            readonly property: string;
            readonly values?: readonly Json[];
            readonly value?: Json;
        };
    }
}
