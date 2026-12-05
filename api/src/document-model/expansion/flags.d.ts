import { type Guid } from "../asset-workpiece/index.ts";
import type { Json } from "../undo/index.ts";
import { type Version } from "../../backward-compatibility/index.ts";
/** 部件盖了用盖的，没盖用 asset 自己的（整个 property 为单位）。 */
export declare const overridden: (ov: {
    readonly [name: string]: Json;
} | undefined, own: {
    readonly [k: string]: Json;
} | undefined, name: string) => Json | undefined;
export declare const I34: Float64Array<ArrayBuffer>;
export declare const HIDDEN = "hidden", LOCKED = "locked", SELECT_LOCKED = "select_locked", LAYER = "layer";
/** 这四个 property 的定义：名字 → 现在的号（意思变了又不换名字才升；升哪一位看文件协议大局图第二组）。随部件和展开的登记单交给文档的口。 */
export declare const FLAG_DEFINITIONS: Readonly<Record<string, Version>>;
/** property hidden 的值是 { value: true } = 藏。 */
export declare const hiddenOf: (v: Json | undefined) => boolean;
/** property layer 的值是 { value: 恰好一个键 ref、值是字符串的字典 } = 那一层；别的 = null。 */
export declare const layerOf: (v: Json | undefined) => Guid | null;
/** property locked 的值是 { value: true } = 不能改。 */
export declare const lockedOf: (v: Json | undefined) => boolean;
/** property select_locked 的值是 { value: true } = 锁定选择（上岸表第 79 件，user 2026-11-29：看得见、吸得到、照样挡后面的，只是选不中；交互还没设计，口先开好）。
 *  物体（部件的盖 / asset 自己的）和层（层那样东西自己的）用同一个 property 名；层那一头由摆放表（src/derived-data/placements）读。 */
export declare const selectLockedOf: (v: Json | undefined) => boolean;
