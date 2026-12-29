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
// 第 29 刀（2026-12-13，Claude Opus 5.5；设计 = 工单第四节「第 26–31 刀的设计」：「分出来、合并都是重排，重排包括压缩」）加两样：
//   · auto_uv.receive = 收下从别的定义搬来、带着那边的 uv 的 face：只把这几张的 chart 整数平移到空地上（uv.pack 点名这几张，别的钉住）；
//     两边密度不一样 = 各是各的，不缩放、不重新 unwrap；搬来的 face 里没有 uv 的不铺（尽量懒：等第一笔画到再铺）。
//   · 全部重排压紧 = auto_uv.pack 不点名 face（全部 chart 都点名、没有钉住的 = 从空的 atlas 排），不另立一条命令。
//   像素跟不跟、画布裁不裁是绘制系统的事（paint.repack；收下这一侧的画跟着走等跨图搬 texel，第 28、30 刀）。
// auto_uv.delete_uvs（绘制返工工单 ai-docs/20261216-paint-rework-workorder.md 第 10 刀，2026-12-16，Claude Opus 5.5；名字 user 定）：删掉点了名的 face 的 uv，face 不动。
//   点名制：为什么删是叫的人的事（绘制系统一笔收笔时，把这一笔铺过、最后没画到的几张交来），这里不找「没用到的」。删不删照政策：手动的、没有指派的 = 不删、说一句。
// auto_uv.delete_policy（2026-12-28 Claude Code；user 12-28 要的「删除」：这套 UV 和照它画的画一起拿掉，回到没开始画的样子）：一个 UV map 不要了，它的条目拿掉。叫的人 = paint.delete_uv_map。
// 系统层的命令：登记在 APIRegistry，拿到的只有读的入口和「叫一条已登记的命令」；写 uv_policy 只经 document.asset.set_property_values。
// 不碰浏览器、不 import 用户态、不 import 别的系统（UV 系统、绘制系统都只照名字叫 / 被叫）。
import { CommandCanceled } from "../../document-model/command-registry/index.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import { copyJson, type Json } from "../../document-model/undo/index.ts";
import { defineCommand, type ApiCommandMap, type CallResult, type CommandContext, type CommandMapOf } from "../api/registry.ts";
import type { Param } from "../api/parameter-schema.ts";
import { attributeTablesOf } from "../../utilities/attribute-tables/index.ts";
import { ringHasPlace } from "../../utilities/place-on-canvas/index.ts";
import { TEXEL_DENSITY_SCALE, densityScaleColumn, densityScaleSpec, isDensityScale } from "./density-scale.ts";
import { DEFAULT_PACK_MARGIN, UNWRAP_KEY, UNWRAP_METHOD, UV_POLICY, UV_POLICY_ITEMS, readUvPolicyEntry, uvPolicyWrites } from "./property.ts";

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

/** uv.pack 交回的两样（哪几张挪了、各挪几格），原样转手。 */
const movedOf = (out: unknown): { readonly moved: readonly number[]; readonly shifts: readonly number[] } => { const o = out as { readonly moved: readonly number[]; readonly shifts: readonly number[] }; return { moved: o.moved, shifts: o.shifts }; };

const P = {
  guid: { schema: { kind: "guid" }, doc: "The definition (a mesh)." },
  column: { schema: { kind: "string" }, doc: "The UV map (a corner attribute) that holds the UVs: two decimal numbers (u, v) per corner, in texels." },
  method: { schema: { kind: "string" }, optional: true, doc: "manual: auto uv does not touch this UV map; the UVs are edited by hand. Any other word: the UV system's unwrap method (per_face: each face becomes one chart). Given = used and remembered in the UV map's uv_policy entry (unwrap.method). Default: the method in the entry." },
  density: { schema: { kind: "number" }, optional: true, doc: "Units of this UV map per meter of surface for the faces unwrapped (texels per meter in a px UV map). Given = used and remembered in the UV map's uv_policy entry (unwrap.texel_density). Default: the texel_density in the entry; if there is none, the command does nothing and says noDensity." },
} as const satisfies { readonly [k: string]: Param };

/** 这个 UV map 的设置：方法、密度各自照「给了的 → 条目里记着的」取，margin 照条目里记着的（条目这一下新建 = DEFAULT_PACK_MARGIN）。
 *  查不过 = 抛；查过了交回设置和「把给了的写进条目」（和改这个 UV map 是同一步；后面 UV 系统没做 = 整条退掉，写进条目的也退掉）。 */
function policyOf(C: string, ctx: CommandContext, guid: Guid, column: string, given: { readonly method?: string; readonly density?: number }): { readonly method: string; readonly methodFromEntry: boolean; readonly density: number | undefined; readonly margin: number | undefined; readonly scaleAttribute: string | undefined; record(): void } {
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
  return { method, methodFromEntry: given.method === undefined, density, margin, scaleAttribute: e?.densityScaleAttribute, record };
}
function needDensity(C: string, guid: Guid, column: string, density: number | undefined): number {
  if (density === undefined) cancel(C, "noDensity", { guid, column }, "no texel_density is given and none is remembered for this UV map; give texel_density");
  return density;
}
function needMargin(C: string, guid: Guid, column: string, margin: number | undefined): number {
  if (margin === undefined) cancel(C, "noMargin", { guid, column }, `the ${UV_POLICY} entry of UV map ${JSON.stringify(column)} has no pack.margin`);
  return margin;
}

/** 有密度倍数的那一种（绘制工单第 66 刀）：照倍数分组，每一组照 密度 × 倍数 摊平，最后一起找一次空地。UV 系统一次只收一个密度，不知道倍数。
 *  只有一种倍数 = 就是一条 uv.unwrap_pack。 */
function unwrapPackScaled(C: string, ctx: CommandContext, guid: Guid, column: string, attribute: string, given: ArrayLike<number> | undefined, o: { readonly method: string; readonly fromEntry: boolean; readonly density: number; readonly margin: number }): readonly number[] {
  const scale = densityScaleColumn(ctx.reader, guid, attribute);
  if (!scale) cancel(C, "densityScaleNotFound", { guid, column, attribute }, `the ${UV_POLICY} entry of UV map ${JSON.stringify(column)} reads its density scale from face attribute ${JSON.stringify(attribute)}, and there is no such attribute with one decimal number per face`);
  const faces = given !== undefined ? Array.from(given) : facesWithoutUvs(ctx, guid, column);
  if (!faces.length) return [];
  const groups = new Map<number, number[]>();
  for (const f of faces) {
    const v = f >= 0 && f < scale.length ? scale[f] : 1;   // 不是面的行号：这里不判，UV 系统说 faceNotFound
    if (!isDensityScale(v)) cancel(C, "densityScaleNotRight", { guid, attribute, face: f }, `face ${f} has ${v} in ${JSON.stringify(attribute)}; a density scale is a positive number`);
    const g = groups.get(v); if (g) g.push(f); else groups.set(v, [f]);
  }
  const step = (r: CallResult): unknown => uvStep(C, r, guid, column, o.method, o.fromEntry), base = { asset: guid, uv_map: column, method: o.method };
  if (groups.size === 1) return (step(ctx.call("uv.unwrap_pack", { ...base, faces: Int32Array.from(faces), texel_density: o.density * [...groups.keys()][0]!, margin: o.margin })) as { readonly placed: readonly number[] }).placed;
  const laid: number[] = [];
  for (const [v, fs] of groups) laid.push(...(step(ctx.call("uv.unwrap", { ...base, faces: Int32Array.from(fs), texel_density: o.density * v })) as { readonly unwrapped: readonly number[] }).unwrapped);
  if (laid.length) step(ctx.call("uv.pack", { ...base, faces: Int32Array.from(laid), margin: o.margin }));
  return laid;
}

const unwrapPack = defineCommand({
  name: "auto_uv.unwrap_pack",
  doc: "Gives faces UVs by the UV map's policy: unwraps and packs the given faces (uv.unwrap_pack) with the method, texel_density and pack.margin of the UV map's entry in the definition's property uv_policy (one entry per UV map). method and texel_density given here are used and written into the entry in the same step (the entry is made with pack.margin 1 when the UV map is first given to auto uv). A UV map with no entry is not given to auto uv: the command does nothing and says uvPolicyNotAssigned. Method manual: nothing is done (uvPolicyManual, unless manual was given just now, which records it). No texel_density: noDensity. When the entry has unwrap.texel_density_scale_attribute, each face is unwrapped at texel_density times its value in that face attribute (a face without a positive value there: nothing is done, densityScaleNotRight). Faces not given stay exactly where they are. Pixels are not its business: the caller compares the UV map before and after. Returns { placed: the faces written }.",
  params: {
    asset: P.guid, uv_map: P.column,
    faces: { schema: { kind: "numbers", of: "i32" }, optional: true, doc: "The faces that need UVs (element indices). Default: every face that has no UVs in this UV map." },
    method: P.method, texel_density: P.density,
    times: { schema: { kind: "number" }, optional: true, doc: "Multiplies the density for this call only; it is not remembered. Default: 1." },
  },
  run(ctx, args) {
    const C = "auto_uv.unwrap_pack", guid = args.asset, column = args.uv_map, times = args.times ?? 1;
    if (!isDensityScale(times)) cancel(C, "densityNotRight", { times }, "times is a positive number");
    const pol = policyOf(C, ctx, guid, column, { method: args.method, density: args.texel_density });
    const auto = pol.method !== UNWRAP_METHOD.manual;
    const density = auto ? times * needDensity(C, guid, column, pol.density) : 0, margin = auto ? needMargin(C, guid, column, pol.margin) : 0;
    pol.record();
    if (!auto) return { placed: [] as number[] };
    if (pol.scaleAttribute !== undefined) return { placed: unwrapPackScaled(C, ctx, guid, column, pol.scaleAttribute, args.faces, { method: pol.method, fromEntry: pol.methodFromEntry, density, margin }) };
    const out = uvStep(C, ctx.call("uv.unwrap_pack", { asset: guid, uv_map: column, ...(args.faces !== undefined ? { faces: args.faces } : {}), method: pol.method, texel_density: density, margin }), guid, column, pol.method, pol.methodFromEntry);
    return { placed: (out as { readonly placed: readonly number[] }).placed };
  },
});

const packCommand = defineCommand({
  name: "auto_uv.pack",
  doc: "Packs charts by the UV map's policy: moves the charts of the given faces to free places in the atlas by whole texels (uv.pack), keeping pack.margin texels between charts, with the method and margin of the UV map's uv_policy entry. Faces not given stay exactly where they are. With no faces given, every chart is repacked from an empty atlas (the atlas is packed tight). A UV map with no uv_policy entry: the command does nothing and says uvPolicyNotAssigned; method manual: uvPolicyManual; no pack.margin: noMargin. Returns { moved: the faces whose UVs changed; shifts: how far each moved (uv.pack's) }.",
  params: {
    asset: P.guid, uv_map: P.column,
    faces: { schema: { kind: "numbers", of: "i32" }, optional: true, doc: "The faces whose charts to pack (element indices); each must have UVs in this UV map. Default: every face that has UVs." },
  },
  run(ctx, args) {
    const C = "auto_uv.pack", guid = args.asset, column = args.uv_map;
    const pol = policyOf(C, ctx, guid, column, {}), margin = needMargin(C, guid, column, pol.margin);
    const out = uvStep(C, ctx.call("uv.pack", { asset: guid, uv_map: column, ...(args.faces !== undefined ? { faces: args.faces } : {}), method: pol.method, margin }), guid, column, pol.method, true);
    return movedOf(out);
  },
});

/** 点名的 face 里在这个 UV map 上有 uv 的那几张（有没有 uv 只问小库 place-on-canvas，和 UV 系统同一个读法）。
 *  这样东西不是带角的表、这一列不是角上宽 2 的小数、点名的不是活着的 face = 这里不判，原样交给 UV 系统去说（交回全部点名的）。 */
function facesWithUvs(ctx: CommandContext, guid: Guid, column: string, faces: readonly number[]): readonly number[] {
  const t = attributeTablesOf(ctx.reader, guid);
  if (!t.domains().includes("corner") || !t.domains().includes("face")) return faces;
  const spec = t.columns("corner").find((c) => c.name === column), uv = spec ? t.column("corner", column) : undefined;
  if (!spec || spec.tuple_size !== 2 || !(uv instanceof Float64Array)) return faces;
  const fc = t.column("face", "corner"), cn = t.column("corner", "next"), rows = t.rows("face"), ring: number[] = [];
  return faces.filter((f) => {
    if (!(f >= 0 && f < rows && t.alive("face", f)) || fc[f] === -1) return true;   // 不是活着的 face：UV 系统说 faceNotFound
    ring.length = 0;
    for (let c0 = fc[f], c = c0; ; ) { ring.push(c); c = cn[c]; if (c === c0) break; }
    return ringHasPlace(uv, ring, 0, ring.length);
  });
}

/** 活着的面里在这个 UV map 上没有 uv 的。 */
function facesWithoutUvs(ctx: CommandContext, guid: Guid, column: string): readonly number[] {
  const t = attributeTablesOf(ctx.reader, guid), all: number[] = [];
  if (!t.domains().includes("face")) return all;
  const fc = t.column("face", "corner");
  for (let f = 0; f < t.rows("face"); f++) if (t.alive("face", f) && fc[f] !== -1) all.push(f);
  const has = new Set(facesWithUvs(ctx, guid, column, all));
  return all.filter((f) => !has.has(f));
}

/** 这个 UV map 在 dest 没有条目、在 from 有 = 整个条目照抄过来（绘制工单第 30 刀：UV map 跟着 face 来的，它的政策也跟着来；连这个程序不认识的键）。
 *  dest 已经有条目 = 不动（两边密度不一样 = 各是各的）。哪一边读不懂 = 不抄（下面照常说 uvPolicyUnreadable / uvPolicyNotAssigned）。 */
function inheritEntry(C: string, ctx: CommandContext, from: Guid, dest: Guid, column: string): void {
  if (from === dest || !ctx.reader.has(from) || !ctx.reader.has(dest)) return;
  const valueOf = (g: Guid): unknown => (ctx.reader.find(g, []) as { readonly [k: string]: unknown } | undefined)?.[UV_POLICY];
  const there = readUvPolicyEntry(valueOf(from), column), here = readUvPolicyEntry(valueOf(dest), column);
  if (there === "unreadable" || here === "unreadable" || !there.entry || here.entry) return;
  const raw = copyJson(ctx.reader.find(from, [UV_POLICY, UV_POLICY_ITEMS, column]) as Json, `${C}: uv_policy entry`);
  if (!here.written) call(ctx, "document.asset.set_property_values", { asset: dest, at: [], ids: [UV_POLICY], values: [{ [UV_POLICY_ITEMS]: { [column]: raw } }] });
  else call(ctx, "document.asset.set_property_values", { asset: dest, at: [UV_POLICY, UV_POLICY_ITEMS], ids: [column], values: [raw] });
}

const receive = defineCommand({
  name: "auto_uv.receive",
  doc: "Takes in faces that came from another definition with their UVs (merge, explode, separate; with from given, the UV map's uv_policy entry comes along when there is none here): moves only the charts of these faces, each by whole texels only, to free places in the atlas clear of every other chart, which stays exactly where it is (uv.pack of the given faces, with the method and pack.margin of the UV map's uv_policy entry). Charts are not rescaled or unwrapped again, so the two definitions may keep different texel densities. Given faces that have no UVs in this UV map are left without UVs (auto uv is lazy: they get UVs when first painted). A UV map with no uv_policy entry: the command does nothing and says uvPolicyNotAssigned; method manual: uvPolicyManual; no pack.margin: noMargin. Returns { moved: the faces whose UVs changed; shifts: how far each moved (uv.pack's); left: the given faces that have no UVs }.",
  params: {
    asset: P.guid, uv_map: P.column,
    faces: { schema: { kind: "numbers", of: "i32" }, doc: "The faces that came in (element indices)." },
    from: { schema: { kind: "guid" }, optional: true, doc: "The definition the faces came from. When this UV map has no uv_policy entry here and has one there, that entry is copied here first (the UV map came along with the faces, so its policy comes along too). An entry that is already here is never changed." },
  },
  run(ctx, args) {
    const C = "auto_uv.receive", guid = args.asset, column = args.uv_map, given = Array.from(args.faces);
    if (args.from !== undefined) inheritEntry(C, ctx, args.from, guid, column);
    const pol = policyOf(C, ctx, guid, column, {}), margin = needMargin(C, guid, column, pol.margin);
    const placed = facesWithUvs(ctx, guid, column, given), has = new Set(placed), left = given.filter((f) => !has.has(f));
    if (!placed.length) return { moved: [] as number[], shifts: [] as number[], left };
    const out = uvStep(C, ctx.call("uv.pack", { asset: guid, uv_map: column, faces: placed, method: pol.method, margin }), guid, column, pol.method, true);
    return { ...movedOf(out), left };
  },
});

const deleteUvs = defineCommand({
  name: "auto_uv.delete_uvs",
  doc: "Deletes the UVs of the given faces (uv.delete_uvs) when this UV map is given to auto uv: they have no UVs afterwards and get new ones when next painted. Which faces, and why, is the caller's business; what is painted there is not looked at. The faces themselves and images stay. A UV map with no uv_policy entry: the command does nothing and says uvPolicyNotAssigned; method manual: uvPolicyManual. Returns { deleted: the given faces that had UVs }.",
  params: {
    asset: P.guid, uv_map: P.column,
    faces: { schema: { kind: "numbers", of: "i32" }, doc: "The faces whose UVs to delete (element indices)." },
  },
  run(ctx, args): { readonly deleted: readonly number[] } {
    const C = "auto_uv.delete_uvs", guid = args.asset, column = args.uv_map;
    policyOf(C, ctx, guid, column, {});
    return { deleted: (call(ctx, "uv.delete_uvs", { asset: guid, uv_map: column, faces: args.faces }) as { readonly deleted: readonly number[] }).deleted };
  },
});

/** 文件头「点名制」的另一头：整个 UV map 不要了。uv 那一列不归这里删（叫的人删），这里只拿掉自己记的：条目，和条目指派的密度倍数那一列（别的条目还读着的留着）。
 *  手动的 UV map 的条目也拿：不是碰它的 uv，是这个 UV map 没有了。 */
const deletePolicy = defineCommand({
  name: "auto_uv.delete_policy",
  doc: "Forgets a UV map: removes its entry from the definition's property uv_policy (whatever its method, manual included), and the face attribute the entry reads its density scale from, unless another entry reads it too. The property goes away with its last entry. The UVs themselves are not touched. No entry = nothing to do. Returns { deleted }.",
  params: { asset: P.guid, uv_map: P.column },
  run(ctx, args): { readonly deleted: boolean } {
    const C = "auto_uv.delete_policy", guid = args.asset, column = args.uv_map, r = ctx.reader;
    if (!r.has(guid)) cancel(C, "assetNotFound", { guid }, `asset ${guid} is not there`);
    const value = (r.find(guid, []) as { readonly [k: string]: unknown } | undefined)?.[UV_POLICY], read = readUvPolicyEntry(value, column);
    if (read === "unreadable") cancel(C, "uvPolicyUnreadable", { guid, column }, `the ${UV_POLICY} entry of UV map ${JSON.stringify(column)} can't be read`);
    if (!read.entry) return { deleted: false };
    const others = Object.keys((value as { readonly [k: string]: object })[UV_POLICY_ITEMS]).filter((k) => k !== column), scale = read.entry.densityScaleAttribute;
    // 整个 property 里只剩这一条、也没有不认识的键 = 连 property 一起拿掉
    if (!others.length && Object.keys(value as object).length === 1) call(ctx, "document.asset.delete_property_values", { asset: guid, at: [], ids: [UV_POLICY] });
    else call(ctx, "document.asset.delete_property_values", { asset: guid, at: [UV_POLICY, UV_POLICY_ITEMS], ids: [column] });
    // 别的条目读不懂 = 不知道它读不读这一列，留着
    if (scale !== undefined && densityScaleColumn(r, guid, scale) && others.every((k) => { const o = readUvPolicyEntry(value, k); return o !== "unreadable" && o.entry?.densityScaleAttribute !== scale; }))
      call(ctx, "document.asset.delete_attribute", { asset: guid, domain: "face", attribute: scale });
    return { deleted: true };
  },
});

const setDensityScale = defineCommand({
  name: "auto_uv.set_texel_density_scale",
  doc: "Sets how much finer or coarser than the rest the given faces are: a number per face in a face attribute that multiplies the texel_density of the uv_policy entry. Give times (multiplies what each face has now) or texel_density_scale (the same value for all), not both. Every UV map given that auto uv manages reads the attribute its entry names (unwrap.texel_density_scale_attribute); an entry that names none gets texel_density_scale written there, and the attribute is made with 1 on every face when it is not there. UV maps edited by hand or without an entry are left out; if none is left the command does nothing and says why. No UVs change: unwrap the faces again (auto_uv.unwrap_pack) or use paint.set_texel_density_scale. Returns { uv_maps: the UV maps that read the scale; changed: the faces whose scale changed; coarser: those that went down }.",
  params: {
    asset: P.guid,
    uv_maps: { schema: { kind: "list", of: { kind: "string" }, unique: true }, doc: "The UV maps (corner attributes) whose density follows the scale." },
    faces: { schema: { kind: "numbers", of: "i32" }, doc: "The faces (element indices)." },
    times: { schema: { kind: "number" }, optional: true, doc: "Multiplies the scale each face has now. A positive number." },
    texel_density_scale: { schema: { kind: "number" }, optional: true, doc: "The scale every face given gets. A positive number; 1 = the same density as the rest." },
  },
  run(ctx, args): { readonly uv_maps: readonly string[]; readonly changed: readonly number[]; readonly coarser: readonly number[] } {
    const C = "auto_uv.set_texel_density_scale", guid = args.asset, r = ctx.reader, faces = [...new Set(Array.from(args.faces))];
    const by = args.times ?? args.texel_density_scale;
    if (by === undefined || (args.times !== undefined && args.texel_density_scale !== undefined) || !isDensityScale(by)) cancel(C, "densityScaleNotRight", { guid }, "give times or texel_density_scale, one of them, a positive number");
    if (!r.has(guid)) cancel(C, "assetNotFound", { guid }, `asset ${guid} is not there`);
    const t = attributeTablesOf(r, guid), mesh = t.domains().includes("face");
    for (const f of faces) if (!mesh || f < 0 || f >= t.rows("face") || !t.alive("face", f)) cancel(C, "faceNotFound", { guid, face: f }, `face ${f} is not a face of ${guid}`);
    // 归 auto uv 管的 UV map 各读哪一列；一张都不归它管 = 说头一张为什么
    const reads = new Map<string, string>(), fresh: string[] = [];
    let why: CommandCanceled | null = null;
    for (const column of args.uv_maps) {
      try { const name = policyOf(C, ctx, guid, column, {}).scaleAttribute; reads.set(column, name ?? TEXEL_DENSITY_SCALE); if (name === undefined) fresh.push(column); }
      catch (e) { if (!(e instanceof CommandCanceled)) throw e; why ??= e; }
    }
    if (!reads.size) throw why ?? new CommandCanceled({ code: "uvPolicyNotAssigned", guid, why: `${C}: no UV map is given` });
    const changed = new Set<number>(), coarser = new Set<number>();
    for (const name of new Set(reads.values())) {
      const there = mesh && t.columns("face").some((c) => c.name === name), now = densityScaleColumn(r, guid, name);
      if (there && !now) cancel(C, "densityScaleNotFound", { guid, attribute: name }, `face attribute ${JSON.stringify(name)} does not hold one decimal number per face`);
      const rows: number[] = [], values: number[] = [];
      for (const f of faces) {
        const was = now ? now[f] : 1;
        if (args.times !== undefined && !isDensityScale(was)) cancel(C, "densityScaleNotRight", { guid, attribute: name, face: f }, `face ${f} has ${was} in ${JSON.stringify(name)}; a density scale is a positive number`);
        const v = args.times !== undefined ? was * by : by;
        if (!isDensityScale(v)) cancel(C, "densityScaleNotRight", { guid, attribute: name, face: f }, `the density scale of face ${f} would not be a positive number`);
        if (v !== was) { rows.push(f); values.push(v); changed.add(f); if (v < was) coarser.add(f); }
      }
      if (!rows.length) continue;
      if (!there) call(ctx, "document.asset.add_attribute", { asset: guid, domain: "face", spec: densityScaleSpec(name) });
      call(ctx, "document.asset.set_attribute_values", { asset: guid, domain: "face", attribute: name, indices: Int32Array.from(rows), values: Float64Array.from(values) });
    }
    if (changed.size) for (const column of fresh) assignDensityScale(ctx, guid, column, TEXEL_DENSITY_SCALE);
    return { uv_maps: [...reads.keys()], changed: [...changed], coarser: [...coarser] };
  },
});
/** 条目里写上「密度倍数读哪一列」。读不懂的条目 = 不写。 */
function assignDensityScale(ctx: CommandContext, guid: Guid, column: string, attribute: string): void {
  const writes = uvPolicyWrites((ctx.reader.find(guid, []) as { readonly [k: string]: unknown } | undefined)?.[UV_POLICY], column, "unwrap", { [UNWRAP_KEY.densityScaleAttribute]: attribute });
  if (writes !== "unreadable") for (const w of writes) call(ctx, "document.asset.set_property_values", { asset: guid, at: w.at, ids: w.ids, values: w.values });
}

const facesArrived = defineCommand({
  name: "auto_uv.faces_arrived",
  doc: "What auto uv declares for faces that arrived in another definition (called by the orchestrating commands; the face attributes were already copied as numbers): for every UV map whose uv_policy entry in the source names a density scale attribute, the entry here names it too, so the scales that came along count. A UV map with no entry here gets the source's entry; an entry here that names another attribute is left as it is. No UVs change. Takes no options.",
  params: {
    from: { schema: { kind: "guid" }, doc: "The definition the faces came from." },
    dest: { schema: { kind: "guid" }, doc: "The definition they are in now." },
    faces: { schema: { kind: "list", of: { kind: "number" }, allowEmpty: true }, doc: "The faces in dest (element indices)." },
    moved: { schema: { kind: "boolean" }, doc: "true = the faces are gone from the source (separate); false = the source still has them. Not used." },
    options: { schema: { kind: "json" }, optional: true, doc: "Not used." },
  },
  run(ctx, args) {
    const C = "auto_uv.faces_arrived", { from, dest } = args, r = ctx.reader;
    if (from === dest || !args.faces.length || !r.has(from) || !r.has(dest)) return { uv_maps: [] as string[] };
    const items = r.find(from, [UV_POLICY, UV_POLICY_ITEMS]), done: string[] = [];
    if (items === null || typeof items !== "object" || Array.isArray(items)) return { uv_maps: done };
    const t = attributeTablesOf(r, dest), hasUvMap = (column: string): boolean => t.domains().includes("corner") && t.columns("corner").some((c) => c.name === column);
    for (const column of Object.keys(items)) {
      const entryOf = (g: Guid) => readUvPolicyEntry((r.find(g, []) as { readonly [k: string]: unknown } | undefined)?.[UV_POLICY], column);
      const there = entryOf(from), name = there === "unreadable" ? undefined : there.entry?.densityScaleAttribute;
      if (name === undefined || !densityScaleColumn(r, dest, name) || !hasUvMap(column)) continue;
      inheritEntry(C, ctx, from, dest, column);
      const here = entryOf(dest);
      if (here === "unreadable" || !here.entry) continue;
      if (here.entry.densityScaleAttribute === undefined && here.entry.method !== UNWRAP_METHOD.manual) assignDensityScale(ctx, dest, column, name);
      done.push(column);
    }
    return { uv_maps: done };
  },
});

export const AUTO_UV_COMMANDS = Object.freeze([unwrapPack, packCommand, receive, deleteUvs, deletePolicy, setDensityScale, facesArrived] as const);
declare module "../api/registry.ts" { interface ApiCommandMap extends CommandMapOf<typeof AUTO_UV_COMMANDS> {} }
