// src/systems/modifiers/commands.ts —— 修改器的六条命令：加（modifier.add）、删（modifier.remove）、改参数和开关（modifier.set）、应用（modifier.apply）、换先后（modifier.move）、整份抄给另一个定义（modifier.copy_all，2026-12-11）。
// created 2026-12-07 by Claude Fable 5.2（修改器工单第 2 刀）。modifier.apply = 工单第 5 刀（2026-12-08，Claude Opus 5.5）。modifier.move、加的时候排在哪 = 工单第 6 刀（2026-12-08，Claude Fable 5.2）。
// 系统层的命令：登记在 APIRegistry，拿到的只有读的入口和「叫一条已登记的命令」，写只经文件模型 API（document.asset.* 写 property 的那三条）。
// 不碰浏览器、不 import 用户态、不拿元婴的写入口。指条目用 guid。
// 每条命令先把要用到的全部查一遍，查不过 = 抛 CommandCanceled（一格没写，说一句）。
import { formatVersion } from "../../backward-compatibility/index.ts";
import { CommandCanceled } from "../../document-model/command-registry/index.ts";
import type { AssetDoc, Guid } from "../../document-model/asset-workpiece/index.ts";
import { geometryTypeName } from "../../document-model/geometry-type/index.ts";
import { attributeTablesOf, tablesToJson } from "../../utilities/attribute-tables/index.ts";
import { copyJson, type Json } from "../../document-model/undo/index.ts";
import { defineCommand, type ApiCommandMap, type CallResult, type CommandContext, type CommandMapOf, type GeometryCommandName, type GeometryInstruction, type GeometryInstructionArgsMap } from "../api/registry.ts";
import type { Param } from "../api/parameter-schema.ts";
import { ITEM, MODIFIERS, MODIFIER_ITEMS, readModifiers, type ModifierItem, type ModifierSlot } from "./property.ts";
import type { ModifierRegistry } from "./registry.ts";
import { runSteps } from "./apply.ts";
import { runningItems } from "./steps.ts";

type Dict = { readonly [k: string]: Json };
const isDict = (v: unknown): v is Dict => !!v && typeof v === "object" && !Array.isArray(v);

function cancel(cmd: string, code: string, fields: Readonly<Record<string, string | number>>, what: string): never {
  throw new CommandCanceled({ code, ...fields, why: `${cmd}: ${what}` });
}
function call<N extends keyof ApiCommandMap>(ctx: CommandContext, name: N, args: ApiCommandMap[N]): unknown {
  return outOf(ctx.call(name, args));
}
function outOf(r: CallResult): unknown {
  if (!r.done) throw new CommandCanceled(r.said);
  return r.out;
}
/** 同 call，叫的是 ctx.geometryCommand 交回的那条命令：参数 = 那件事定死的那一份。 */
function callGeometry<W extends GeometryInstruction>(ctx: CommandContext, name: GeometryCommandName<W>, args: GeometryInstructionArgsMap[W]): unknown {
  return outOf(ctx.call(name, args));
}
/** 这样东西现在的清单。东西不在 = assetNotFound；整个值读不懂 = modifiersUnreadable（不当成没写：不替人修）。written = 这个 property 写着没有。 */
function slotsOf(cmd: string, ctx: CommandContext, asset: Guid): { readonly slots: readonly ModifierSlot[]; readonly written: boolean } {
  if (!ctx.reader.has(asset)) cancel(cmd, "assetNotFound", { guid: asset }, `asset ${asset} is not there`);
  const value = (ctx.reader.find(asset, []) as AssetDoc | undefined)?.[MODIFIERS], slots = readModifiers(value);
  if (slots === "unreadable") cancel(cmd, "modifiersUnreadable", { asset }, `the modifiers of ${asset} can't be read`);
  return { slots, written: value !== undefined };
}
/** 清单里 guid 是这个的那一格，读得懂的。不在 = modifierNotFound；那一格读不懂 = modifierUnreadable。 */
function itemOf(cmd: string, slots: readonly ModifierSlot[], asset: Guid, guid: string): ModifierItem {
  const slot = slots.find((s) => ("item" in s ? s.item.guid : s.guid) === guid);
  if (!slot) cancel(cmd, "modifierNotFound", { asset, modifier: guid }, `modifier ${guid} is not in the modifiers of ${asset}`);
  if (!("item" in slot)) cancel(cmd, "modifierUnreadable", { asset, modifier: guid }, `modifier ${guid} can't be read (${slot.unreadable})`);
  return slot.item;
}

/** 清单里头一个「排在最后」的那一种的条目（Modifier.last；平滑工单第 2 刀）：别的加进来、挪到最后、抄进来的都排在它前面。没有 = undefined。 */
function firstLast(registry: ModifierRegistry, slots: readonly ModifierSlot[]): string | undefined {
  const s = slots.find((x) => "item" in x && registry.get(x.item.type)?.last === true);
  return s && "item" in s ? s.item.guid : undefined;
}

/** 这一档的步骤吐出来的每一行都回得到吃进来的行。 */
const traceable = (grade: string): boolean => grade === "rows-unchanged" || grade === "each-from-one";

const P = {
  asset: { schema: { kind: "guid" }, doc: "The definition that carries the modifiers." },
  guid: { schema: { kind: "guid" }, doc: "The modifier item, by its guid." },
} as const satisfies { readonly [k: string]: Param };

export function modifierCommands(registry: ModifierRegistry) {
  const add = defineCommand({
    name: "modifier.add",
    doc: "Adds a modifier to a definition's modifiers. Every param is written out in the item (the modifier's defaults fill the ones not given). Where it goes: a modifier that stays last (smooth_by_angle) goes at the end; any other goes before the first one that stays last. Among those, a modifier whose every element comes from one stored element (mirror) goes before the first modifier that makes new elements (subdivision), so that what it makes can still be picked. modifier.move changes the order.",
    params: {
      asset: P.asset,
      type: { schema: { kind: "string" }, doc: `The kind of modifier: ${registry.types().join(" | ")}.` },
      new_modifier: { schema: { kind: "guid" }, doc: "The guid of the new item (the caller mints it)." },
      params: { schema: { kind: "json" }, optional: true, doc: "The modifier's own params (a dictionary); the ones not given take the modifier's defaults." },
      enabled: { schema: { kind: "boolean" }, optional: true, doc: "Default true." },
    },
    run(ctx, args) {
      const asset = args.asset, type = args.type, guid = args.new_modifier;
      const { slots, written } = slotsOf("modifier.add", ctx, asset);
      const m = registry.get(type);
      if (!m) cancel("modifier.add", "modifierTypeNotKnown", { type }, `no modifier is called ${type}`);
      const geometry = geometryTypeName(ctx.reader, asset);
      if (geometry === null || !m.geometryTypes.includes(geometry)) cancel("modifier.add", "modifierNotForGeometry", { type, geometry: geometry ?? "" }, `${type} does not work on geometry type ${geometry ?? "(none)"}`);
      if (slots.some((s) => ("item" in s ? s.item.guid : s.guid) === guid)) cancel("modifier.add", "modifierGuidTaken", { asset, modifier: guid }, `the modifiers of ${asset} already have an item ${guid}`);
      if (args.params !== undefined && !isDict(args.params)) cancel("modifier.add", "modifierParamsNotRight", { type }, "params is a dictionary");
      const params: Dict = { ...(m.params.defaults as Dict), ...(args.params ?? {}) };
      const bad = registry.paramsProblem(type, params);
      if (bad !== null) cancel("modifier.add", "modifierParamsNotRight", { type }, bad);
      const item: Dict = { [ITEM.guid]: guid, [ITEM.type]: type, [ITEM.scope]: m.scope, [ITEM.enabled]: args.enabled !== false, [ITEM.version]: formatVersion(m.params.version), [ITEM.params]: params };
      // 排在哪（11-14：对称在细分之前）：每一行都回得到存着的行的那一种，排到清单里头一个「有新造的行」的前面——排在它后面的话，算出来的那一部分点不中、吸不到。
      //   排在最后的那一种（按角度平滑）= 加在最后；别的 = 加在头一个排在最后的那一种前面（平滑工单第 2 刀）。
      const lastAt = m.last === true ? undefined : firstLast(registry, slots);
      const making = traceable(m.origin) && m.last !== true ? slots.find((x) => "item" in x && registry.get(x.item.type) !== undefined && registry.get(x.item.type)!.last !== true && !traceable(registry.get(x.item.type)!.origin)) : undefined;
      const before = making && "item" in making ? making.item.guid : lastAt;
      if (!written) call(ctx, "document.asset.set_property_values", { asset, at: [], ids: [MODIFIERS], values: [{ [MODIFIER_ITEMS]: [item] }] });
      else call(ctx, "document.asset.insert_property_items", { asset, at: [MODIFIERS, MODIFIER_ITEMS], by: ITEM.guid, items: [item], ...(before !== undefined ? { before } : {}) });
      return undefined;
    },
  });
  const remove = defineCommand({
    name: "modifier.remove",
    doc: "Removes one modifier item from a definition's modifiers (readable or not).",
    params: { asset: P.asset, modifier: P.guid },
    run(ctx, args) {
      const asset = args.asset, guid = args.modifier;
      const { slots } = slotsOf("modifier.remove", ctx, asset);
      if (!slots.some((s) => ("item" in s ? s.item.guid : s.guid) === guid)) cancel("modifier.remove", "modifierNotFound", { asset, modifier: guid }, `modifier ${guid} is not in the modifiers of ${asset}`);
      call(ctx, "document.asset.delete_property_values", { asset, at: [MODIFIERS, MODIFIER_ITEMS], ids: [guid], by: ITEM.guid });
      return undefined;
    },
  });
  const set = defineCommand({
    name: "modifier.set",
    doc: "Changes one modifier item: its params (the given ones replace the written ones, the rest stay) and / or whether it is enabled.",
    params: {
      asset: P.asset, modifier: P.guid,
      params: { schema: { kind: "json" }, optional: true, doc: "The params to change (a dictionary)." },
      enabled: { schema: { kind: "boolean" }, optional: true, doc: "Whether the modifier is on." },
    },
    run(ctx, args) {
      const asset = args.asset, guid = args.modifier;
      const { slots } = slotsOf("modifier.set", ctx, asset), it = itemOf("modifier.set", slots, asset, guid);
      if (args.params === undefined && args.enabled === undefined) cancel("modifier.set", "nothingToSet", { asset, modifier: guid }, "give params, enabled or both");
      const at = [MODIFIERS, MODIFIER_ITEMS];
      if (args.params !== undefined) {
        if (!registry.get(it.type)) cancel("modifier.set", "modifierTypeNotKnown", { type: it.type }, `no modifier is called ${it.type}; its params can't be changed here`);
        if (!isDict(args.params)) cancel("modifier.set", "modifierParamsNotRight", { type: it.type }, "params is a dictionary");
        const params: Dict = { ...it.params, ...args.params };
        const bad = registry.paramsProblem(it.type, params);
        if (bad !== null) cancel("modifier.set", "modifierParamsNotRight", { type: it.type }, bad);
        call(ctx, "document.asset.set_property_values", { asset, at, ids: [guid], by: ITEM.guid, sub: [ITEM.params], value: params });
      }
      if (args.enabled !== undefined) call(ctx, "document.asset.set_property_values", { asset, at, ids: [guid], by: ITEM.guid, sub: [ITEM.enabled], value: args.enabled });
      return undefined;
    },
  });
  // 应用（工单第 5 刀）：清单里从头到这一个条目为止、这一刻算的那几个的结果写回存着的表，删掉这几个条目；是一步。
  //   人关着的、不算的条目本来就没算进看到的样子，留在清单里，所以应用前后看到的一样。
  //   写回 = 整份表交给管这种几何的那一家（APIRegistry 照几何类型找 replaceAll）；这一家不拿元婴的写入口、不认识几何的规矩。
  const apply = defineCommand({
    name: "modifier.apply",
    doc: "Applies a modifier: what the definition's modifiers make, from the first item up to and including this one, is written into the stored geometry, and those items are removed from the list, in one step. Only items that run count: switched-off items and items this program does not run stay in the list, so what is seen does not change. The item itself must run. Returns the guids of the items applied.",
    params: { asset: P.asset, modifier: P.guid },
    run(ctx, args) {
      const asset = args.asset, guid = args.modifier;
      const { slots } = slotsOf("modifier.apply", ctx, asset), it = itemOf("modifier.apply", slots, asset, guid);
      const st = registry.standing({ item: it }, geometryTypeName(ctx.reader, asset));
      if (st.kind === "off") cancel("modifier.apply", "modifierOff", { asset, modifier: guid }, `modifier ${guid} is switched off; there is nothing of it to apply`);
      if (st.kind === "skipped") cancel("modifier.apply", "modifierNotRun", { asset, modifier: guid, why: st.why }, `modifier ${guid} does not run (${st.said})`);
      const geometry = geometryTypeName(ctx.reader, asset), write = geometry === null ? undefined : ctx.geometryCommand(geometry, "replaceAll");
      if (!write) cancel("modifier.apply", "noGeometryCommand", { asset, modifier: guid }, `geometry type ${geometry ?? "(none)"} has no replaceAll`);
      const running = runningItems(registry, ctx.reader, asset), upTo = running.slice(0, running.findIndex((x) => x.guid === guid) + 1);
      callGeometry(ctx, write, { asset, tables: tablesToJson(runSteps(attributeTablesOf(ctx.reader, asset), upTo.map((x) => x.step))) as unknown as Json });
      const ids = upTo.map((x) => x.guid);
      call(ctx, "document.asset.delete_property_values", { asset, at: [MODIFIERS, MODIFIER_ITEMS], ids, by: ITEM.guid });
      return ids;
    },
  });
  // 换先后（工单第 6 刀）：把一个条目挪到另一个条目前面，或者挪到最后。清单有先后（user 12-06：「对顺序敏感」）；排成什么样都照做，不拦。
  const move = defineCommand({
    name: "modifier.move",
    doc: "Moves one modifier item (readable or not) to just before another item of the same definition, or to the end. The modifiers run in the order of the list. A modifier that stays last (smooth_by_angle) can't be moved in front of one that doesn't, and none can be moved behind it (modifierStaysLast).",
    params: { asset: P.asset, modifier: P.guid, before: { schema: { kind: "guid" }, optional: true, doc: "Put it just before this item (default: at the end)." } },
    run(ctx, args) {
      const asset = args.asset, guid = args.modifier, before = args.before;
      const { slots } = slotsOf("modifier.move", ctx, asset), ids = slots.map((s) => ("item" in s ? s.item.guid : s.guid));
      const from = ids.indexOf(guid);
      if (from < 0) cancel("modifier.move", "modifierNotFound", { asset, modifier: guid }, `modifier ${guid} is not in the modifiers of ${asset}`);
      if (before !== undefined && !ids.includes(before)) cancel("modifier.move", "modifierNotFound", { asset, modifier: before }, `modifier ${before} is not in the modifiers of ${asset}`);
      if (before === guid || (before === undefined ? from === ids.length - 1 : ids.indexOf(before) === from + 1)) cancel("modifier.move", "modifierAlreadyThere", { asset, modifier: guid }, `modifier ${guid} is already there`);
      // 排在最后的那一种（平滑工单第 2 刀）：挪完之后，排在最后的那几格还得都在别的后面。
      const staysLast = (g: string | null): boolean => { const s = slots[ids.indexOf(g)]; return "item" in s && registry.get(s.item.type)?.last === true; };
      const after = ids.filter((g) => g !== guid), to = before === undefined ? after.length : after.indexOf(before);
      after.splice(to, 0, guid);
      const firstStays = after.findIndex(staysLast);
      if (firstStays >= 0 && after.slice(firstStays).some((g) => !staysLast(g))) cancel("modifier.move", "modifierStaysLast", { asset, modifier: guid }, "a modifier that stays last (smooth_by_angle) stays behind every other one");
      const raw = (ctx.reader.find(asset, [MODIFIERS, MODIFIER_ITEMS]) as readonly Json[])[from];
      const item = copyJson(raw, "modifier.move: item");   // 抄一份：下面一删，读出来的那一格就不作数了
      const at = [MODIFIERS, MODIFIER_ITEMS];
      call(ctx, "document.asset.delete_property_values", { asset, at, ids: [guid], by: ITEM.guid });
      call(ctx, "document.asset.insert_property_items", { asset, at, by: ITEM.guid, items: [item], ...(before !== undefined ? { before } : {}) });
      return undefined;
    },
  });
  // 整份抄给另一个定义（2026-12-11 Claude Opus 5.5；user 12-11：「分出去的时候修改器抄，blender也是这样的」）：分出来的几何带着原来的修改器走。
  //   清单照先后原样抄到 dest 的清单末尾，每一格换一个新的 guid（叫的人铸，个数 = 源清单的格数，读不懂的那几格也抄、也换）；参数、开关、号都不动。
  //   不查 dest 的几何类型合不合（抄的是条目原样，读不懂的也带着）；源没有修改器 = 什么都不写。
  const copyAll = defineCommand({
    name: "modifier.copy_all",
    doc: "Copies every modifier item of one definition (readable or not, in order, params and enabled as they are) to the end of another definition's modifiers (the ones that don't stay last go before the first one there that stays last), each with a new guid. Used when elements are separated into a new definition (Blender's Separate keeps the modifiers). The source has no modifiers = nothing is written.",
    params: {
      asset: { schema: { kind: "guid" }, doc: "The definition whose modifiers are copied." },
      dest: { schema: { kind: "guid" }, doc: "The definition that gets the copies." },
      new_modifiers: { schema: { kind: "list", of: { kind: "guid" }, unique: true, allowEmpty: true }, doc: "One new guid per item of the source's modifiers list, in its order. The wrong count = nothing is done (needModifierGuids says how many)." },
    },
    run(ctx, args) {
      const C = "modifier.copy_all", asset = args.asset, dest = args.dest, ids = args.new_modifiers;
      const { slots } = slotsOf(C, ctx, asset), to = slotsOf(C, ctx, dest);
      if (ids.length !== slots.length) cancel(C, "needModifierGuids", { count: slots.length }, `${asset} has ${slots.length} modifier items, ${ids.length} guids were given`);
      if (!slots.length) return undefined;
      const taken = new Set(to.slots.map((s) => ("item" in s ? s.item.guid : s.guid)));
      const clash = ids.find((g) => taken.has(g));
      if (clash !== undefined) cancel(C, "modifierGuidTaken", { asset: dest, modifier: clash }, `the modifiers of ${dest} already have an item ${clash}`);
      const raws = ctx.reader.find(asset, [MODIFIERS, MODIFIER_ITEMS]) as readonly Json[];
      const items = raws.map((raw, i) => { const c = copyJson(raw, `${C}: item`); return isDict(c) ? { ...c, [ITEM.guid]: ids[i] } : c; });
      if (!to.written) { call(ctx, "document.asset.set_property_values", { asset: dest, at: [], ids: [MODIFIERS], values: [{ [MODIFIER_ITEMS]: items }] }); return undefined; }
      // 排在最后的那一种（平滑工单第 2 刀）：抄来的别的条目插在 dest 头一个排在最后的那一格前面，抄来的排在最后的那几格接在 dest 的末尾。
      const destLast = firstLast(registry, to.slots), stays = slots.map((s) => "item" in s && registry.get(s.item.type)?.last === true);
      const front = items.filter((_, i) => !stays[i]), back = items.filter((_, i) => stays[i]);
      if (front.length) call(ctx, "document.asset.insert_property_items", { asset: dest, at: [MODIFIERS, MODIFIER_ITEMS], by: ITEM.guid, items: front, ...(destLast !== undefined ? { before: destLast } : {}) });
      if (back.length) call(ctx, "document.asset.insert_property_items", { asset: dest, at: [MODIFIERS, MODIFIER_ITEMS], by: ITEM.guid, items: back });
      return undefined;
    },
  });
  // face 到了另一个定义之后（绘制工单第 30 刀，2026-12-13 Claude Fable 5.2）：修改器系统在 API 的登记处声明的那一条（MODIFIERS_API.facesArrived）。
  //   统筹的系统照声明叫；以前是 selection.create_parent 点名叫 modifier.copy_all，现在它不写任何一家的名字。
  //   修改器跟不跟由叫的人定：options.new_modifiers 给了 = 把 from 的清单抄给 dest（modifier.copy_all；分出来的几何带着原来的修改器，同 Blender 的 Separate）；
  //   没给 = 不跟（合并、炸开：dest 照它自己的修改器）。
  const facesArrived = defineCommand({
    name: "modifier.faces_arrived",
    doc: "What the modifier system declares for faces that arrived in another definition (called by the orchestrating commands; see selection.create_parent's arrival_options). With options.new_modifiers (one new guid per item of the source's modifiers): the source's modifiers are copied to dest (modifier.copy_all), as Blender's Separate keeps the modifiers. Without options: nothing is done (merge, explode: dest keeps its own modifiers).",
    params: {
      from: { schema: { kind: "guid" }, doc: "The definition the faces came from." },
      dest: { schema: { kind: "guid" }, doc: "The definition they are in now." },
      faces: { schema: { kind: "list", of: { kind: "number" }, allowEmpty: true }, doc: "The faces in dest (element indices). Not used." },
      moved: { schema: { kind: "boolean" }, doc: "Whether the faces are gone from the source. Not used." },
      options: { schema: { kind: "json" }, optional: true, doc: "{ new_modifiers?: one new guid per item of the source's modifiers list, in its order }." },
    },
    run(ctx, args) {
      const C = "modifier.faces_arrived", o = args.options;
      if (o === undefined) return undefined;
      if (!isDict(o) || Object.keys(o).some((k) => k !== "new_modifiers")) cancel(C, "badArgs", {}, "options is { new_modifiers? }");
      const ids = o.new_modifiers;
      if (ids === undefined) return undefined;
      if (!Array.isArray(ids) || ids.some((g) => typeof g !== "string" || !g) || new Set(ids).size !== ids.length) cancel(C, "badArgs", {}, "options.new_modifiers is a list of different guids");
      call(ctx, "modifier.copy_all", { asset: args.from, dest: args.dest, new_modifiers: ids as string[] as Guid[] });
      return undefined;
    },
  });
  return Object.freeze([add, remove, set, apply, move, copyAll, facesArrived] as const);
}
declare module "../api/registry.ts" { interface ApiCommandMap extends CommandMapOf<ReturnType<typeof modifierCommands>> {} }
