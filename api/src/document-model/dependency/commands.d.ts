import type { AssetWriter, Guid } from "../asset-workpiece/index.ts";
import { type CommandRegistry } from "../command-registry/index.ts";
/** 经登记册登记。 */
export declare function registerDependencyCommands(reg: CommandRegistry<AssetWriter>): void;
declare module "../command-registry/index.ts" {
    interface DocumentModelCommandMap {
        "document.asset.remap_users": {
            readonly map: {
                readonly [from: string]: Guid;
            };
            readonly within?: readonly Guid[];
        };
        "document.asset.shallow_copy": {
            readonly pairs: readonly (readonly [Guid, Guid])[];
        };
    }
}
