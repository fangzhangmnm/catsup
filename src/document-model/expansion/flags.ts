// src/document-model/expansion/flags.ts —— 一个物体的藏 / 锁 / 层怎么从部件的盖和 asset 自己的读出来，只写这一份（走法和实例化物体的表共用；第五十二刀）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，第五十二刀）：从 index.ts 原样搬出来，意思一字没改。只在 src/document-model/expansion 里面用，不从 index 交出去。
import { valueIn, type Guid } from "../asset-workpiece/index.ts";
import type { Json } from "../undo/index.ts";
import { isObj } from "./parts-read.ts";
import { version, type Version } from "../../backward-compatibility/index.ts";

/** 部件盖了用盖的，没盖用 asset 自己的（整个 property 为单位）。 */
export const overridden = (ov: { readonly [name: string]: Json } | undefined, own: { readonly [k: string]: Json } | undefined, name: string): Json | undefined =>
  ov && Object.prototype.hasOwnProperty.call(ov, name) ? ov[name] : own?.[name];

export const I34 = new Float64Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);
// 藏、锁、锁定选择、在哪一层各是一个 property，平着放：hidden / locked / select_locked / layer（user 2026-12-02：「可以」；原来 hidden、layer 住 display 一格，
//   locked、select_locked 住 edit 一格）。覆盖以整个 property 为单位：一个 property = 一样会被整个盖掉、整个继承的东西，互不相干的开关不住同一格。
//   老文件里的 display、edit 两格 = 不认识的 property，带着、不读（user 12-02：「property制度就是碰到不认识的不会坏」）。四个名字只写在下面这四个常量里。
export const HIDDEN = "hidden", LOCKED = "locked", SELECT_LOCKED = "select_locked", LAYER = "layer";
/** 这四个 property 的定义：名字 → 现在的号（意思变了又不换名字才升；升哪一位看文件协议大局图第二组）。随部件和展开的登记单交给文档的口。 */
export const FLAG_DEFINITIONS: Readonly<Record<string, Version>> = Object.freeze({ [HIDDEN]: version(1, 0, 0), [LOCKED]: version(1, 0, 0), [SELECT_LOCKED]: version(1, 0, 0), [LAYER]: version(1, 0, 0) });
// 四个都是只有一个值的 property（user 2026-12-04：property 的值是字典，只有一个值的 = { "value": 那个值 }）：
//   hidden / locked / select_locked = { "value": true }；layer = { "value": { "ref": 层的 GUID } }。这个块里多出来的键留在原处、不看。
/** property hidden 的值是 { value: true } = 藏。 */
export const hiddenOf = (v: Json | undefined): boolean => valueIn(v) === true;
/** property layer 的值是 { value: 恰好一个键 ref、值是字符串的字典 } = 那一层；别的 = null。 */
export const layerOf = (v: Json | undefined): Guid | null => {
  const x = valueIn(v);
  if (!isObj(x)) return null;
  const ks = Object.keys(x);
  return ks.length === 1 && typeof x.ref === "string" ? x.ref : null;
};
/** property locked 的值是 { value: true } = 不能改。 */
export const lockedOf = (v: Json | undefined): boolean => valueIn(v) === true;
/** property select_locked 的值是 { value: true } = 锁定选择（上岸表第 79 件，user 2026-11-29：看得见、吸得到、照样挡后面的，只是选不中；交互还没设计，口先开好）。
 *  物体（部件的盖 / asset 自己的）和层（层那样东西自己的）用同一个 property 名；层那一头由摆放表（src/derived-data/placements）读。 */
export const selectLockedOf = (v: Json | undefined): boolean => valueIn(v) === true;
