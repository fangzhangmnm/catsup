import type { AssetWriter } from "../asset-workpiece/index.ts";
import { type CommandRegistry } from "../command-registry/index.ts";
/** 把部件的动作经登记册登记。名字都以 "document.part." 或者 "document.asset." 开头。 */
export declare function registerPartCommands(reg: CommandRegistry<AssetWriter>, definitions?: {
    readonly definitionOnly: ReadonlySet<string>;
}): void;
