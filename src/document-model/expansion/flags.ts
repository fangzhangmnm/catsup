// src/document-model/expansion/flags.ts —— 一个物体的藏 / 锁 / 层怎么从部件的盖和 asset 自己的读出来，只写这一份（走法和实例化物体的表共用；第五十二刀）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，第五十二刀）：从 index.ts 原样搬出来，意思一字没改。只在 src/document-model/expansion 里面用，不从 index 交出去。
import type { Guid } from "../asset-workpiece/index.ts";
import type { Json } from "../undo/index.ts";
import { isObj } from "./parts-read.ts";

/** 部件盖了用盖的，没盖用 asset 自己的（整个 property 为单位）。 */
export const overridden = (ov: { readonly [name: string]: Json } | undefined, own: { readonly [k: string]: Json } | undefined, name: string): Json | undefined =>
  ov && Object.prototype.hasOwnProperty.call(ov, name) ? ov[name] : own?.[name];

export const I34 = new Float64Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);
/** display 里 hidden === true。 */
export const hiddenOf = (d: Json | undefined): boolean => isObj(d) && d.hidden === true;
/** display 里 layer 是恰好一个键 ref、值是字符串的字典 = 那一层；别的 = null。 */
export const layerOf = (d: Json | undefined): Guid | null => {
  if (!isObj(d) || !isObj(d.layer)) return null;
  const ks = Object.keys(d.layer);
  return ks.length === 1 && typeof d.layer.ref === "string" ? d.layer.ref : null;
};
/** edit 里 locked === true。 */
export const lockedOf = (e: Json | undefined): boolean => isObj(e) && e.locked === true;
/** edit 里 select_locked === true：锁定选择（上岸表第 79 件，user 2026-11-29：看得见、吸得到、照样挡后面的，只是选不中；交互还没设计，口先开好）。
 *  物体（部件的盖 / asset 自己的 edit）和层（层那样东西自己的 edit）用同一个字段名；层那一头由摆放表（src/derived-data/placements）读。 */
export const selectLockedOf = (e: Json | undefined): boolean => isObj(e) && e.select_locked === true;
