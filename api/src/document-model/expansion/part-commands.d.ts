import type { AssetWriter } from "../asset-workpiece/index.ts";
import { type CommandRegistry } from "../command-registry/index.ts";
/** 把部件的动作经登记册登记。名字都以 "part." 或者 "asset." 开头。 */
export declare function registerPartCommands(reg: CommandRegistry<AssetWriter>): void;
