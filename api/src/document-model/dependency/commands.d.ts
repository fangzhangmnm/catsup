import type { AssetWriter } from "../asset-workpiece/index.ts";
import type { CommandRegistry } from "../command-registry/index.ts";
/** 经登记册登记。 */
export declare function registerDependencyCommands(reg: CommandRegistry<AssetWriter>): void;
