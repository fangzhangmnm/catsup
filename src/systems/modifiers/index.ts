// src/systems/modifiers/index.ts —— 修改器系统：系统层的一家。
// created 2026-12-07 by Claude Fable 5.2（修改器工单 ai-docs/20261207-modifier-workorder.md 第 2 刀）。
// user 12-06：「吃进去图元吐出来图元」；12-07：「登记设计一个中心化的修改器系统啊，然后不同的修改器基于这个，建议我们有一个基类」。
// 这一家知道：modifiers 这个 property 的样子和号（./property.ts）；登记册（./registry.ts）；命令（./commands.ts）；应用时算到哪、怎么写回（./apply.ts）；把 property 读成一步一步（./steps.ts）；照来历带列（./carry.ts）。
// 这一家不知道：显示、吸附、工具、谁读结果。数据基座（derived attributes）不认识这一家，只认识它交的「清单从哪来」。
// 对外交四样，由总接线接：
//   · MODIFIERS_API —— 命令的登记（前缀 modifier.）：总接线 src/app/boot.ts 的 API_MODULES、scripts/gen-commands.mts 的 PRODUCT_API_MODULES 各一行。
//   · MODIFIER_STEPS —— 清单从哪来：递给 derived attributes（src/app/geometry-readings.ts）。
//   · MODIFIERS_REGISTRATION —— modifiers 这个 property 的定义（名字 → 号），和进门时「哪些条目没算」要说的事：放进文档的登记单。
//   · MODIFIER_REGISTRY —— 登记册本身（界面要列出有哪几种、每种的参数时读）。
//   · modifierClipPlanes —— 一样东西挪点时夹在哪几个坐标面上（2026-12-08）：总接线递给自由建模的登记（FREEFORM.registrationWith）。
//   · modifierOutputRows —— 一种修改器用一份参数吐出来大约多少行（修改器自己估的；2026-12-08）：界面在会很大的时候先问一句用。
// 加一种修改器 = 写一个 Modifier 的子类，放进下面那一串。现在三种：mirror（./mirror.ts）、细分（./subdivision.ts，2026-12-08）、按角度平滑（./smooth-by-angle.ts，2026-12-15）。
import { version } from "../../backward-compatibility/index.ts";
import type { ApiModule, CommandNamesOf } from "../api/registry.ts";
import { GEOMETRY_TYPE_KEY } from "../../document-model/geometry-type/index.ts";
import { valueIn, type AssetReader, type Guid } from "../../document-model/asset-workpiece/index.ts";
import { attributeTablesOf } from "../../utilities/attribute-tables/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { modifierCommands } from "./commands.ts";
import type { ClipPlaneOf } from "./modifier.ts";
import { MirrorModifier } from "./mirror.ts";
import { SmoothByAngleModifier } from "./smooth-by-angle.ts";
import { SubdivisionModifier } from "./subdivision.ts";
import { MODIFIERS, MODIFIERS_VERSION, readModifiers } from "./property.ts";
import { ModifierRegistry } from "./registry.ts";
import { modifierSteps } from "./steps.ts";

export { Modifier } from "./modifier.ts";
export { mirrorKeep } from "./mirror.ts";
export type { ClipPlaneOf, ModifierDomainResult, ModifierParams, ModifierParamValues, ModifierResult, ModifierScope } from "./modifier.ts";
export { MODIFIERS, MODIFIER_ITEMS, readModifiers } from "./property.ts";
export type { ModifierItem, ModifierSlot } from "./property.ts";
export { ModifierRegistry } from "./registry.ts";
export type { ModifierStanding } from "./registry.ts";

/** 产品里有哪几种修改器。 */
export const MODIFIER_REGISTRY = new ModifierRegistry([new MirrorModifier(), new SubdivisionModifier(), new SmoothByAngleModifier()]);
/** modifier 这个模块。号从 1.0.0 起；1.1.0 = 加了 modifier.apply（工单第 5 刀，2026-12-08）；1.2.0 = 加了 modifier.move（工单第 6 刀，2026-12-08）。 */
export const MODIFIERS_API: ApiModule<CommandNamesOf<ReturnType<typeof modifierCommands>>> = Object.freeze({ prefix: "modifier", version: version(2, 3, 0), layer: "system", commands: modifierCommands(MODIFIER_REGISTRY), facesArrived: "modifier.faces_arrived" });   // 2.2.0（2026-12-13，绘制工单第 30 刀）：多 modifier.faces_arrived；2.3.0（2026-12-15，平滑工单第 2 刀）：多一种修改器 smooth_by_angle，排在最后的那一种 add / move / copy_all 照着排
/** 清单从哪来（递给 derived attributes）。 */
export const MODIFIER_STEPS = modifierSteps(MODIFIER_REGISTRY);

/** 一样东西挪点时夹在哪几个坐标面上（递给管几何的那一家；它不认识修改器）：清单里这一刻算的每个修改器交的 clipPlanes 合起来。人关着的、不算的不交。 */
export function modifierClipPlanes(reader: { find(asset: string, at: readonly []): unknown }, asset: string): readonly ClipPlaneOf[] {
  const doc = reader.find(asset, []) as Dict | undefined, value = doc?.[MODIFIERS];
  if (value === undefined) return [];
  const slots = readModifiers(value);
  if (slots === "unreadable" || !slots.length) return [];
  const g = valueIn(doc![GEOMETRY_TYPE_KEY]), geometry = typeof g === "string" ? g : null, out: ClipPlaneOf[] = [];
  for (const slot of slots) {
    const st = MODIFIER_REGISTRY.standing(slot, geometry);
    if (st.kind !== "run" || !st.modifier.clipPlanes) continue;
    for (const pl of st.modifier.clipPlanes(st.params)) if (!out.some((o) => o.axis === pl.axis)) out.push(pl);
  }
  return out;
}

/** 一样东西上放这一种修改器、用这份参数，吐出来大约有多少行（图元的种类 → 行数）：照存着的那一份估，不真算。这一种不交估计、参数不对、东西不在 = null。
 *  界面在会很大的时候先问一句用（工单第 6 刀）。 */
export function modifierOutputRows(reader: AssetReader, asset: Guid, type: string, params: { readonly [k: string]: Json }): { readonly [domain: string]: number } | null {
  const m = MODIFIER_REGISTRY.get(type);
  if (!m || !m.outputRows || !reader.has(asset) || MODIFIER_REGISTRY.paramsProblem(type, params) !== null) return null;
  return m.outputRows(attributeTablesOf(reader, asset), params);
}

type Dict = { readonly [k: string]: Json };
/** 文档的登记单：modifiers 的定义；读好的一样东西进门时，清单里不算的条目（人关着的不算在内）各说一句（代号 modifierNotRun），东西原样不动。 */
export const MODIFIERS_REGISTRATION = Object.freeze({
  name: "modifiers",
  properties: Object.freeze({ [MODIFIERS]: MODIFIERS_VERSION }),
  /** 修改器挂在定义上（工单第 3.1 节）：部件的覆盖里写 modifiers 不起作用，写覆盖的命令拒（2026-12-09，试行）。 */
  definitionOnly: Object.freeze([MODIFIERS]),
  atDoor<A extends { readonly guid: string; readonly doc: Dict }>(asset: A): { readonly asset: A; readonly notes: readonly { readonly code: string; readonly guid: string; readonly [k: string]: string | number }[] } | null {
    const value = asset.doc[MODIFIERS];
    if (value === undefined) return null;
    const slots = readModifiers(value);
    if (slots === "unreadable") return { asset, notes: [{ code: "modifierNotRun", guid: asset.guid, type: "", why: "unreadable" }] };
    const g = valueIn(asset.doc[GEOMETRY_TYPE_KEY]), geometry = typeof g === "string" ? g : null;
    const notes = slots.flatMap((slot) => {
      const st = MODIFIER_REGISTRY.standing(slot, geometry);
      return st.kind === "skipped" ? [{ code: "modifierNotRun", guid: asset.guid, type: "item" in slot ? slot.item.type : "", why: st.why }] : [];
    });
    return notes.length ? { asset, notes } : null;
  },
});
