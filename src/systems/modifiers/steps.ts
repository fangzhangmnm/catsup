// src/systems/modifiers/steps.ts —— 把 modifiers 这个 property 读成一步一步，交给 derived attributes（它不认识 modifiers 这个名字，只认识「一步」）。
// created 2026-12-07 by Claude Fable 5.2（修改器工单第 2 刀）。
// 清单里不算的条目（不认识的 type、号对不上、参数不对……）跳过，别的照算；人关着的不算。说一句归进门的那一处（./index.ts 的登记单）和命令。
import type { AssetDoc, AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { GEOMETRY_TYPE_KEY, geometryTypeName } from "../../document-model/geometry-type/index.ts";
import type { Step, StepSource } from "../../derived-data/derived-attributes/step.ts";
import { carried } from "./carry.ts";
import { MODIFIERS, readModifiers } from "./property.ts";
import type { ModifierRegistry } from "./registry.ts";

/** 清单里这一刻算的条目，照先后：条目的 guid、种类、交给 derived attributes 的一步。不算的、人关着的不在里面。derived attributes 的清单、应用（modifier.apply）都读这一份。 */
export function runningItems(registry: ModifierRegistry, reader: AssetReader, asset: Guid): readonly { readonly guid: string; readonly type: string; readonly step: Step }[] {
  const value = (reader.find(asset, []) as AssetDoc | undefined)?.[MODIFIERS];
  if (value === undefined) return [];
  const slots = readModifiers(value);
  if (slots === "unreadable" || !slots.length) return [];
  const type = geometryTypeName(reader, asset), out: { guid: string; type: string; step: Step }[] = [];
  for (const slot of slots) {
    const st = registry.standing(slot, type);
    if (st.kind !== "run" || !("item" in slot)) continue;
    const m = st.modifier, params = st.params;
    out.push({ guid: slot.item.guid, type: slot.item.type, step: { origin: m.origin, evaluate: (input) => carried(input, m.evaluate(input, params), m.type) } });
  }
  return out;
}

export function modifierSteps(registry: ModifierRegistry): StepSource {
  return Object.freeze({
    keys: new Set([MODIFIERS, GEOMETRY_TYPE_KEY]) as ReadonlySet<string>,
    stepsOf: (reader: AssetReader, asset: Guid): readonly Step[] => runningItems(registry, reader, asset).map((x) => x.step),
  });
}
