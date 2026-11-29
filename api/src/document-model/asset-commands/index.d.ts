import type { AssetWriter } from "../asset-workpiece/index.ts";
import type { CommandRegistry } from "../command-registry/index.ts";
/** 把底层命令经登记册登记。名字都以 "asset." 开头，级都是 "low"。 */
export declare function registerAssetCommands(reg: CommandRegistry<AssetWriter>): void;
