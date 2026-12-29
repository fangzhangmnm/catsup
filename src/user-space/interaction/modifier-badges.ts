// src/user-space/interaction/modifier-badges.ts —— 一个定义带着哪几个修改器：行上、窗的第一行上摆的小图标（层级窗口、物件设置窗口共用这一份）。
// created 2026-12-09 by Claude Opus 5.5（修改器收尾，试行；user 12-09 照 AI 的推荐拍：照清单的先后每个修改器一个小图标，关着的画成灰的，点一下跳到「修改器」那一页）。
// 读法只有修改器系统那一份（readModifiers、MODIFIER_REGISTRY.standing）；给人看的名字和图标只有 src/controller/modifier-options.ts 那一张表。
import { uiText } from "../../controller/ui-language.ts";
import type { AssetDoc, AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { geometryTypeName } from "../../document-model/geometry-type/index.ts";
import { MODIFIERS, MODIFIER_REGISTRY, readModifiers } from "../../systems/modifiers/index.ts";
import { MODIFIER_FACES, MODIFIER_SCOPE_FACES } from "../../controller/modifier-options.ts";

/** 一个修改器的小图标：on = 这一刻算着（关着的、不算的 = false，画成平常的淡的样子）。 */
export interface ModifierBadge { readonly guid: string; readonly icon: string; readonly label: string; readonly on: boolean }

/** 这个定义的修改器，照清单的先后。没有、读不懂整份清单 = 空。表里没有的种类、读不懂的条目用作用域的图标。 */
export function modifierBadges(reader: AssetReader, asset: Guid): readonly ModifierBadge[] {
  if (!reader.has(asset)) return [];
  const slots = readModifiers((reader.find(asset, []) as AssetDoc | undefined)?.[MODIFIERS]);
  if (slots === "unreadable") return [];
  const geometry = geometryTypeName(reader, asset);
  return slots.flatMap((slot): ModifierBadge[] => {
    const guid = "item" in slot ? slot.item.guid : slot.guid;
    if (guid === null) return [];
    const st = MODIFIER_REGISTRY.standing(slot, geometry), on = st.kind === "run";
    const face = "item" in slot ? MODIFIER_FACES[slot.item.type] : undefined, name = face?.label ?? ("item" in slot ? slot.item.type : "读不懂的修改器");
    const state = on ? uiText("开着", "On") : st.kind === "off" ? uiText("关着", "Off") : "不算";
    return [{ guid, icon: face?.icon ?? MODIFIER_SCOPE_FACES.attributes.icon, label: `带着修改器「${name}」（${state}）：点一下看修改器`, on }];
  });
}
