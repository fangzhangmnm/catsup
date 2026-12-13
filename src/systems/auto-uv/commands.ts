// src/systems/auto-uv/commands.ts —— auto uv 的命令：auto_uv.unwrap_pack、auto_uv.pack。
// created 2026-12-13 by Claude Fable 5.2（绘制工单 ai-docs/20261209-paint-workorder.md 第 26 刀：纯搬家；设计 = 工单第四节「第 26–31 刀的设计」）。
// user 12-13：「自动uv应该是一个专门的系统，不是uv系统。我们就做一个官方词汇，就叫【auto uv】吧」「自动uv我们可以定一个尽量懒的原则」。
//
// 三家排成一条直线，上面叫下面：绘制系统 → auto uv → UV 系统。
//   · auto uv 管：uv_policy（./property.ts）、一个 UV map 归不归它管、照什么方法和密度 unwrap、pack 留多少 margin。
//   · auto uv 不知道：像素、图、image_mapping、谁在问；一张 face 怎么摊平、chart 怎么找空地（UV 系统的原子）。
//   · 没有 uv_policy 条目的 UV map、方法是 manual 的 UV map = 手动的，它不碰（说一句、一格不写）。
// 这一刀搬来的是第 15 刀起住在 UV 系统里的那一段「读政策」：方法和密度各自照「给了的 → 条目里记着的」取，给了的写进条目（和改 uv 是同一步）；
//   没有条目 = 没有指派，不做；方法是 manual = 不做；没有密度 = 不做（不照已有的面估：估是猜）；没有 margin = 不做。
//   查过了之后照名字叫 UV 系统的原子（uv.unwrap_pack、uv.pack），参数全部明写；UV 系统没做 = 这一条整条不做、说它说的那一句。
// 系统层的命令：登记在 APIRegistry，拿到的只有读的入口和「叫一条已登记的命令」；写 uv_policy 只经 document.asset.set_property_values。
// 不碰浏览器、不 import 用户态、不 import 别的系统（UV 系统、绘制系统都只照名字叫 / 被叫）。
import { CommandCanceled } from "../../document-model/command-registry/index.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { defineCommand, type ApiCommandMap, type CallResult, type CommandContext, type CommandMapOf } from "../api/registry.ts";
import type { Param } from "../api/parameter-schema.ts";
import { DEFAULT_PACK_MARGIN, UNWRAP_KEY, UNWRAP_METHOD, UV_POLICY, readUvPolicyEntry, uvPolicyWrites } from "./property.ts";

function cancel(cmd: string, code: string, fields: Readonly<Record<string, string | number>>, what: string): never {
  throw new CommandCanceled({ code, ...fields, why: `${cmd}: ${what}` });
}
function call<N extends keyof ApiCommandMap>(ctx: CommandContext, name: N, args: ApiCommandMap[N]): unknown {
  const r = ctx.call(name, args);
  if (!r.done) throw new CommandCanceled(r.said);
  return r.out;
}
/** 叫 UV 系统的一个原子。方法是条目里记着的、UV 系统说不认识这个方法 = 换成 auto uv 的那一句（条目里的方法这个程序不认识）；别的没做 = 原样往外说。 */
function uvStep(C: string, r: CallResult, guid: Guid, column: string, method: string, fromEntry: boolean): unknown {
  if (r.done) return r.out;
  if (fromEntry && (r.said as { readonly code?: unknown }).code === "methodNotRight") cancel(C, "uvPolicyMethodNotKnown", { guid, column, method }, `the ${UV_POLICY} entry of UV map ${JSON.stringify(column)} has a method this program does not know (${JSON.stringify(method)})`);
  throw new CommandCanceled(r.said);
}

const P = {
  guid: { schema: { kind: "guid" }, doc: "The definition (a mesh)." },
  column: { schema: { kind: "string" }, doc: "The UV map (a corner attribute) that holds the UVs: two decimal numbers (u, v) per corner, in texels." },
  method: { schema: { kind: "string" }, optional: true, doc: "manual: auto uv does not touch this UV map; the UVs are edited by hand. Any other word: the UV system's unwrap method (per_face: each face becomes one chart). Given = used and remembered in the UV map's uv_policy entry (unwrap.method). Default: the method in the entry." },
  density: { schema: { kind: "number" }, optional: true, doc: "Units of this UV map per meter of surface for the faces unwrapped (texels per meter in a px UV map). Given = used and remembered in the UV map's uv_policy entry (unwrap.texel_density). Default: the texel_density in the entry; if there is none, the command does nothing and says noDensity." },
} as const satisfies { readonly [k: string]: Param };

/** 这个 UV map 的设置：方法、密度各自照「给了的 → 条目里记着的」取，margin 照条目里记着的（条目这一下新建 = DEFAULT_PACK_MARGIN）。
 *  查不过 = 抛；查过了交回设置和「把给了的写进条目」（和改这个 UV map 是同一步；后面 UV 系统没做 = 整条退掉，写进条目的也退掉）。 */
function policyOf(C: string, ctx: CommandContext, guid: Guid, column: string, given: { readonly method?: string; readonly density?: number }): { readonly method: string; readonly methodFromEntry: boolean; readonly density: number | undefined; readonly margin: number | undefined; record(): void } {
  if (!ctx.reader.has(guid)) cancel(C, "assetNotFound", { guid }, `asset ${guid} is not there`);
  if (given.density !== undefined && !(given.density > 0)) cancel(C, "densityNotRight", { density: given.density }, "texel_density is a positive number of texels per meter");
  const read = readUvPolicyEntry((ctx.reader.find(guid, []) as { readonly [k: string]: unknown } | undefined)?.[UV_POLICY], column);
  if (read === "unreadable") cancel(C, "uvPolicyUnreadable", { guid, column }, `the ${UV_POLICY} entry of UV map ${JSON.stringify(column)} can't be read`);
  const e = read.entry, method = given.method ?? e?.method, density = given.density ?? e?.density;
  if (method === undefined) cancel(C, "uvPolicyNotAssigned", { guid, column }, `UV map ${JSON.stringify(column)} has no ${UV_POLICY} entry with a method, so auto uv does not touch it; give method`);
  if (method === UNWRAP_METHOD.manual && given.method === undefined) cancel(C, "uvPolicyManual", { guid, column }, `UV map ${JSON.stringify(column)} is edited by hand (method ${UNWRAP_METHOD.manual})`);
  const margin = e ? e.margin : DEFAULT_PACK_MARGIN;
  const record = (): void => {
    const changed: { [k: string]: Json } = {};
    if (given.method !== undefined && given.method !== e?.method) changed[UNWRAP_KEY.method] = given.method;
    if (given.density !== undefined && given.density !== e?.density) changed[UNWRAP_KEY.density] = given.density;
    if (!Object.keys(changed).length) return;
    // 条目这一下新建 = 交给 auto uv 管的那一下：默认值明写进去（怎么写只在 uvPolicyWrites 一处）
    const writes = uvPolicyWrites((ctx.reader.find(guid, []) as { readonly [k: string]: unknown } | undefined)?.[UV_POLICY], column, "unwrap", changed);
    if (writes === "unreadable") return;   // 上面已经读过一次、读得懂；同一条命令里没人改过它
    for (const w of writes) call(ctx, "document.asset.set_property_values", { asset: guid, at: w.at, ids: w.ids, values: w.values });
  };
  return { method, methodFromEntry: given.method === undefined, density, margin, record };
}
function needDensity(C: string, guid: Guid, column: string, density: number | undefined): number {
  if (density === undefined) cancel(C, "noDensity", { guid, column }, "no texel_density is given and none is remembered for this UV map; give texel_density");
  return density;
}
function needMargin(C: string, guid: Guid, column: string, margin: number | undefined): number {
  if (margin === undefined) cancel(C, "noMargin", { guid, column }, `the ${UV_POLICY} entry of UV map ${JSON.stringify(column)} has no pack.margin`);
  return margin;
}

const unwrapPack = defineCommand({
  name: "auto_uv.unwrap_pack",
  doc: "Gives faces UVs by the UV map's policy: unwraps and packs the given faces (uv.unwrap_pack) with the method, texel_density and pack.margin of the UV map's entry in the definition's property uv_policy (one entry per UV map). method and texel_density given here are used and written into the entry in the same step (the entry is made with pack.margin 1 when the UV map is first given to auto uv). A UV map with no entry is not given to auto uv: the command does nothing and says uvPolicyNotAssigned. Method manual: nothing is done (uvPolicyManual, unless manual was given just now, which records it). No texel_density: noDensity. Faces not given stay exactly where they are. Pixels are not its business: the caller compares the UV map before and after. Returns { placed: the faces written }.",
  params: {
    asset: P.guid, uv_map: P.column,
    faces: { schema: { kind: "numbers", of: "i32" }, optional: true, doc: "The faces that need UVs (element indices). Default: every face that has no UVs in this UV map." },
    method: P.method, texel_density: P.density,
  },
  run(ctx, args) {
    const C = "auto_uv.unwrap_pack", guid = args.asset, column = args.uv_map;
    const pol = policyOf(C, ctx, guid, column, { method: args.method, density: args.texel_density });
    const auto = pol.method !== UNWRAP_METHOD.manual;
    const density = auto ? needDensity(C, guid, column, pol.density) : 0, margin = auto ? needMargin(C, guid, column, pol.margin) : 0;
    pol.record();
    if (!auto) return { placed: [] as number[] };
    const out = uvStep(C, ctx.call("uv.unwrap_pack", { asset: guid, uv_map: column, ...(args.faces !== undefined ? { faces: args.faces } : {}), method: pol.method, texel_density: density, margin }), guid, column, pol.method, pol.methodFromEntry);
    return { placed: (out as { readonly placed: readonly number[] }).placed };
  },
});

const packCommand = defineCommand({
  name: "auto_uv.pack",
  doc: "Packs charts by the UV map's policy: moves the charts of the given faces to free places in the atlas by whole texels (uv.pack), keeping pack.margin texels between charts, with the method and margin of the UV map's uv_policy entry. Faces not given stay exactly where they are. A UV map with no uv_policy entry: the command does nothing and says uvPolicyNotAssigned; method manual: uvPolicyManual; no pack.margin: noMargin. Returns { moved: the faces whose UVs changed }.",
  params: {
    asset: P.guid, uv_map: P.column,
    faces: { schema: { kind: "numbers", of: "i32" }, optional: true, doc: "The faces whose charts to pack (element indices); each must have UVs in this UV map. Default: every face that has UVs." },
  },
  run(ctx, args) {
    const C = "auto_uv.pack", guid = args.asset, column = args.uv_map;
    const pol = policyOf(C, ctx, guid, column, {}), margin = needMargin(C, guid, column, pol.margin);
    const out = uvStep(C, ctx.call("uv.pack", { asset: guid, uv_map: column, ...(args.faces !== undefined ? { faces: args.faces } : {}), method: pol.method, margin }), guid, column, pol.method, true);
    return { moved: (out as { readonly moved: readonly number[] }).moved };
  },
});

export const AUTO_UV_COMMANDS = Object.freeze([unwrapPack, packCommand] as const);
declare module "../api/registry.ts" { interface ApiCommandMap extends CommandMapOf<typeof AUTO_UV_COMMANDS> {} }
