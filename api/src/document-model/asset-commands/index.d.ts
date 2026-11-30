import type { AssetWriter, Guid } from "../asset-workpiece/index.ts";
import type { CommandRegistry } from "../command-registry/index.ts";
/** 把底层命令经登记册登记。名字都以 "asset." 开头，级都是 "low"。 */
/** opts.afterAdd（上岸表第 112 件，2026-11-30）：asset.add 把东西放进去之后、同一条命令里叫一次（标准的登记单接的是几何类型的「建真相列」；这一层不认识几何类型）。 */
export declare function registerAssetCommands(reg: CommandRegistry<AssetWriter>, hooks?: {
    readonly afterAdd?: (w: AssetWriter, pass: Parameters<AssetWriter["add"]>[0], guid: Guid) => void;
}): void;
