import type { AssetWriter, Guid } from "../asset-workpiece/index.ts";
import type { CommandRegistry } from "../command-registry/index.ts";
/** 一列的样子、一张表（从写的面的签名上取）。 */
type ColumnSpec = Parameters<AssetWriter["addTable"]>[4][number]["spec"];
/** 把底层命令经登记册登记。名字都以 "document.asset." 开头，级都是 "low"。 */
/** opts.afterAdd（上岸表第 112 件，2026-11-30）：document.asset.add 把东西放进去之后、同一条命令里叫一次（标准的登记单接的是几何类型的「建真相列」；这一层不认识几何类型）。 */
/** opts.defaultInheritance（文件协议收尾，2026-12-04）：document.asset.addAttribute 的 spec 没写 inherit 时问一次——交回三栏 = 照它补进声明、并且说一声（inheritDefaulted）；
 *  交回 null = 不补。标准的登记单接的是几何类型的默认继承规则表；这一层不认识几何类型。 */
export declare function registerAssetCommands(reg: CommandRegistry<AssetWriter>, hooks?: {
    readonly afterAdd?: (w: AssetWriter, pass: Parameters<AssetWriter["add"]>[0], guid: Guid) => void;
    readonly defaultInheritance?: (w: AssetWriter, guid: Guid, domain: string, spec: ColumnSpec) => ColumnSpec["inherit"] | null;
}): void;
export {};
