import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
/** 一个修改器的小图标：on = 这一刻算着（关着的、不算的 = false，画成平常的淡的样子）。 */
export interface ModifierBadge {
    readonly guid: string;
    readonly icon: string;
    readonly label: string;
    readonly on: boolean;
}
/** 这个定义的修改器，照清单的先后。没有、读不懂整份清单 = 空。表里没有的种类、读不懂的条目用作用域的图标。 */
export declare function modifierBadges(reader: AssetReader, asset: Guid): readonly ModifierBadge[];
