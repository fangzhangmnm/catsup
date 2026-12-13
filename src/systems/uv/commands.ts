// src/systems/uv/commands.ts —— UV 系统的命令：uv.unwrap、uv.pack、uv.unwrap_pack，取整到格点（uv.snap）。
// created 2026-12-09 by Claude Fable 5.2（绘制工单 ai-docs/20261209-paint-workorder.md 第 5 刀；接口 = 内核架构提案 ai-docs/20261209-paint-kernel-architecture-proposal.md 第一节，user 12-09 看过）。
// 2026-12-12 拆 uv.layout（绘制工单第 15 刀，Claude Fable 5.2；设计 = 工单第四节「第 13、15、16 刀」）：
//   user 12-12：「uv.unwrap uv.pack都是无视texture的原子」「unwrap不包括pack，三步是三个step」「支持partial」「pack要求是可以钉住以前的东西的」「pack必须整数，所以只有unwrap会重新采样」。
//   uv.layout 的参数 existing 没有了：钉住谁 = 没点名谁（keep = uv.unwrap_pack，move = uv.pack 不点名）。
// user 12-09：「为什么不是已经有的uv，然后交的是新铺的uv，可以选择不动已经有的，也可以动，就是相当于是增量还是重采样。这样不是更无知吗」「snap是一个explicit的操作」。
// 系统层的命令：登记在 APIRegistry，拿到的只有读的入口和「叫一条已登记的命令」，写只经文件模型 API（document.asset.set_attribute_values、set_property_values）。
// 不碰浏览器、不 import 用户态、不拿元婴的写入口。
//
// 这一家管「face 在 atlas 上的位置」：一张 face 的 corner 在一个 UV map（角上的一列）里各有两个数（u, v），单位 = texel。
//   · 读的是存着的表（不读 derived attributes）：UV map 是存着的列，镜出来的、细分出来的那一份由修改器照列的声明带。
//   · 一张 face 有没有 uv 只问小库 src/utilities/place-on-canvas（绘制工单第 8 刀）：有角是 NaN、或者在 atlas 上围着的面积不到门槛 = 没有 uv。
//     这个文件里不另写判法、不另立门槛。没有 uv 的 face：不点名时 uv.unwrap、uv.unwrap_pack 做的就是它们；它不占着地方；uv.pack 不动它；uv.snap 不动它。
//   · 三个动作：unwrap = 定 chart 的形状（./flatten.ts 摊平，不找位置）；pack = 给 chart 找一块空地（小库 src/utilities/uv-packing），只平移整数个 texel；
//     unwrap_pack = 两样一起（per_face = 依次做两步；以后「unwrap 时看着 atlas 空位」的算法 = 新的方法名，口就是这条命令）。一张 face 的角一起写，不只写一部分。
//   · chart 是什么由 uv_policy 里的 unwrap 方法定：per_face 的 chart = 一张 face。uv.pack 照这个认，不从 uv 的值里猜岛。
//   · 这个 UV map 是哪一列由叫的人说（列的名字）。它不问这一列是不是谁的 UV，不认识像素、image、image_mapping、笔、谁叫它。
//     像素跟不跟是叫的人的事：叫的人拿之前和之后的这一列自己比（绘制系统的 paint.remap 一族）。
//   · 设置记在定义的 property uv_policy 里（./property.ts）：一个 UV map 一个条目（unwrap.method、unwrap.texel_density、pack.margin）。
//     方法和密度各自照「给了的 → 条目里记着的」取；给了的写进条目（和改 uv 是同一步）。没有条目 = 没有指派，不做；方法是 manual = 不做；
//     没有密度 = unwrap 不做（不照已有的面估：估是猜）；没有 margin = pack 不做。user 12-10：没有条目的列当成手动。
// 每条命令先把要用到的全部查一遍，查不过 = 抛 CommandCanceled（一格没写，说一句）。
import { CommandCanceled } from "../../document-model/command-registry/index.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import { geometryTypeName } from "../../document-model/geometry-type/index.ts";
import type { CommandComment, Json } from "../../document-model/undo/index.ts";
import { attributeTablesOf, type AttributeNumbers, type AttributeTables } from "../../utilities/attribute-tables/index.ts";
import { unitEntry } from "../../utilities/units/index.ts";
import { ringHasPlace } from "../../utilities/place-on-canvas/index.ts";
import { pack } from "../../utilities/uv-packing/index.ts";
import { defineCommand, type ApiCommandMap, type CallResult, type CommandContext, type CommandMapOf } from "../api/registry.ts";
import type { Param } from "../api/parameter-schema.ts";
import { flattenRing } from "./flatten.ts";
import { DEFAULT_PACK_MARGIN, PACK_KEY, POLICY_GROUP, UNWRAP_KEY, UNWRAP_METHOD, UV_POLICY, UV_POLICY_ITEMS, isUnwrapMethod, readUvPolicyEntry } from "./property.ts";

/** 这一家会铺的几何类型。 */
const GEOMETRY = "mesh";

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

/** 读好的一份：每张面的角（照圈的先后）、这一列、点的位置（米）。 */
interface Sheet {
  readonly t: AttributeTables;
  readonly faces: number;
  /** 第 f 张面的角的行号，照圈的先后；死的面、没有角的面 = 空。 */
  ring(f: number): readonly number[];
  readonly uv: AttributeNumbers;
  /** 这张面的一圈点（米）写进 P，交回几个点。 */
  points(ring: readonly number[], P: number[]): number;
}

/** 东西在、是 mesh、这一列是角上宽 2 的小数，才读得出来；不是 = 这条不做，说一句。 */
function sheetOf(cmd: string, ctx: CommandContext, guid: Guid, column: string): Sheet {
  if (!ctx.reader.has(guid)) cancel(cmd, "assetNotFound", { guid }, `asset ${guid} is not there`);
  const geometry = geometryTypeName(ctx.reader, guid);
  if (geometry !== GEOMETRY) cancel(cmd, "uvNotForGeometry", { guid, geometry: geometry ?? "" }, `geometry type ${geometry ?? "(none)"} has no faces to lay out`);
  const t = attributeTablesOf(ctx.reader, guid);
  const spec = t.columns("corner").find((c) => c.name === column);
  const uv = spec ? t.column("corner", column) : undefined;
  if (!spec || spec.tuple_size !== 2 || !(uv instanceof Float64Array)) cancel(cmd, "uvColumnNotRight", { guid, column }, `corner column ${JSON.stringify(column)} is not there or is not two decimal numbers per corner`);
  const unit = unitEntry(t.columns("point").find((c) => c.name === "position")?.unit);
  if (!unit) cancel(cmd, "uvNotForGeometry", { guid, geometry }, "the point positions have no registered length unit");
  const perMeter = unit.perSI, pos = t.column("point", "position"), cp = t.column("corner", "point"), cn = t.column("corner", "next"), fc = t.column("face", "corner");
  const faces = t.rows("face"), rings = new Map<number, readonly number[]>();
  return {
    t, faces, uv,
    ring(f) {
      let r = rings.get(f);
      if (r) return r;
      const out: number[] = [];
      if (f >= 0 && f < faces && t.alive("face", f) && fc[f] !== -1) for (let c0 = fc[f], cur = c0; ; ) { out.push(cur); cur = cn[cur]; if (cur === c0) break; }
      rings.set(f, (r = out));
      return r;
    },
    points(ring, P) {
      for (let i = 0; i < ring.length; i++) { const p = 3 * cp[ring[i]]; P[3 * i] = pos[p] / perMeter; P[3 * i + 1] = pos[p + 1] / perMeter; P[3 * i + 2] = pos[p + 2] / perMeter; }
      return ring.length;
    },
  };
}
/** 这张面现在在画布上的样子 [u0, v0, u1, v1, …]；没有位置（问小库）= null。 */
function placedPolygon(s: Sheet, f: number): Float64Array | null {
  const ring = s.ring(f);
  if (!ringHasPlace(s.uv, ring, 0, ring.length)) return null;
  const out = new Float64Array(2 * ring.length);
  for (let i = 0; i < ring.length; i++) { out[2 * i] = s.uv[2 * ring[i]]; out[2 * i + 1] = s.uv[2 * ring[i] + 1]; }
  return out;
}
/** 点名的面：都得是活着的面的行号、不重。没给 = undefined。 */
function namedFaces(cmd: string, s: Sheet, guid: Guid, given: unknown): readonly number[] | undefined {
  if (given === undefined) return undefined;
  const rows = Array.from(given as ArrayLike<number>), seen = new Set<number>();
  for (const f of rows) {
    if (f < 0 || f >= s.faces || !s.t.alive("face", f)) cancel(cmd, "faceNotFound", { guid, face: f }, `face ${f} is not a face of ${guid}`);
    if (seen.has(f)) cancel(cmd, "faceGivenTwice", { guid, face: f }, `face ${f} is given twice`);
    seen.add(f);
  }
  return rows;
}
/** 把几张面的角写上（polys[i] = faces[i] 的角照圈的先后的位置）。 */
function write(ctx: CommandContext, s: Sheet, guid: Guid, column: string, faces: readonly number[], polys: readonly Float64Array[]): void {
  const rows: number[] = [], values: number[] = [];
  faces.forEach((f, i) => { const ring = s.ring(f), p = polys[i]; for (let k = 0; k < ring.length; k++) { rows.push(ring[k]); values.push(p[2 * k], p[2 * k + 1]); } });
  if (rows.length) call(ctx, "document.asset.set_attribute_values", { asset: guid, domain: "corner", attribute: column, indices: Int32Array.from(rows), values: Float64Array.from(values) });
}

const P = {
  guid: { schema: { kind: "guid" }, doc: "The definition (a mesh)." },
  column: { schema: { kind: "string" }, doc: "The UV map (a corner attribute) that holds the UVs: two decimal numbers (u, v) per corner, in texels." },
  method: { schema: { kind: "string" }, optional: true, doc: "per_face: each face becomes one chart. manual: the UV system neither unwraps nor packs this UV map; the UVs are edited by hand. Given = used and remembered in the UV map's uv_policy entry (unwrap.method). Default: the method in the entry." },
  density: { schema: { kind: "number" }, optional: true, doc: "Units of this UV map per meter of surface for the faces unwrapped (texels per meter in a px UV map). Given = used and remembered in the UV map's uv_policy entry (unwrap.texel_density). Default: the texel_density in the entry; if there is none, the command does nothing and says noDensity." },
} as const satisfies { readonly [k: string]: Param };

/** 这个 UV map 的设置：方法、密度各自照「给了的 → 条目里记着的」取，margin 照条目里记着的（条目这一下新建 = DEFAULT_PACK_MARGIN）。
 *  查不过 = 抛；查过了交回设置和「把给了的写进条目」（叫的人把别的都查完了再叫它，和改这个 UV map 是同一步）。 */
function policyOf(C: string, ctx: CommandContext, guid: Guid, column: string, given: { readonly method?: string; readonly density?: number }): { readonly method: string; readonly density: number | undefined; readonly margin: number | undefined; record(): void } {
  if (given.density !== undefined && !(given.density > 0)) cancel(C, "densityNotRight", { density: given.density }, "texel_density is a positive number of texels per meter");
  if (given.method !== undefined && !isUnwrapMethod(given.method)) cancel(C, "methodNotRight", { method: given.method }, `method is ${UNWRAP_METHOD.perFace} or ${UNWRAP_METHOD.manual}`);
  const read = readUvPolicyEntry((ctx.reader.find(guid, []) as { readonly [k: string]: unknown } | undefined)?.[UV_POLICY], column);
  if (read === "unreadable") cancel(C, "uvPolicyUnreadable", { guid, column }, `the ${UV_POLICY} entry of UV map ${JSON.stringify(column)} can't be read`);
  const e = read.entry, method = given.method ?? e?.method, density = given.density ?? e?.density;
  if (method === undefined) cancel(C, "uvPolicyNotAssigned", { guid, column }, `UV map ${JSON.stringify(column)} has no ${UV_POLICY} entry with a method, so the UV system does not touch it; give method`);
  if (!isUnwrapMethod(method)) cancel(C, "uvPolicyMethodNotKnown", { guid, column, method }, `the ${UV_POLICY} entry of UV map ${JSON.stringify(column)} has a method this program does not know (${JSON.stringify(method)})`);
  if (method === UNWRAP_METHOD.manual && given.method === undefined) cancel(C, "uvPolicyManual", { guid, column }, `UV map ${JSON.stringify(column)} is edited by hand (method ${UNWRAP_METHOD.manual})`);
  const margin = e ? e.margin : DEFAULT_PACK_MARGIN;
  const record = (): void => {
    const changed: { [k: string]: Json } = {};
    if (given.method !== undefined && given.method !== e?.method) changed[UNWRAP_KEY.method] = given.method;
    if (given.density !== undefined && given.density !== e?.density) changed[UNWRAP_KEY.density] = given.density;
    const keys = Object.keys(changed);
    if (!keys.length) return;
    const set = (at: string[], ids: string[], values: Json[]): void => { call(ctx, "document.asset.set_property_values", { asset: guid, at, ids, values }); };
    // 条目这一下新建 = 交给 UV 系统管的那一下：默认值明写进去
    const whole: Json = { [POLICY_GROUP.unwrap]: changed, [POLICY_GROUP.pack]: { [PACK_KEY.margin]: DEFAULT_PACK_MARGIN } };
    if (!read.written) set([], [UV_POLICY], [{ [UV_POLICY_ITEMS]: { [column]: whole } }]);
    else if (!e) set([UV_POLICY, UV_POLICY_ITEMS], [column], [whole]);
    else if (!e.hasUnwrap) set([UV_POLICY, UV_POLICY_ITEMS, column], [POLICY_GROUP.unwrap], [changed]);
    else set([UV_POLICY, UV_POLICY_ITEMS, column, POLICY_GROUP.unwrap], keys, keys.map((k) => changed[k]));
  };
  return { method, density, margin, record };
}
function needDensity(C: string, guid: Guid, column: string, density: number | undefined): number {
  if (density === undefined) cancel(C, "noDensity", { guid, column }, "no texel_density is given and none is remembered for this UV map; give texel_density");
  return density;
}
function needMargin(C: string, guid: Guid, column: string, margin: number | undefined): number {
  if (margin === undefined) cancel(C, "noMargin", { guid, column }, `the ${UV_POLICY} entry of UV map ${JSON.stringify(column)} has no pack.margin`);
  return margin;
}
/** 每张活着的面现在的样子（没有位置 = null）。 */
function nowOf(s: Sheet): Map<number, Float64Array | null> {
  const now = new Map<number, Float64Array | null>();
  for (let f = 0; f < s.faces; f++) if (s.ring(f).length) now.set(f, placedPolygon(s, f));
  return now;
}
/** 点名的面摊平（per_face：一张 face 一个 chart，包围盒的左上角在 (0, 0)）；摊不了的（面积是零）不算、说一句。 */
function unwrapFaces(C: string, s: Sheet, guid: Guid, faces: readonly number[], density: number, comment: (c: CommandComment) => void): { faces: number[]; shapes: Float64Array[] } {
  const scratch: number[] = [], out: number[] = [], shapes: Float64Array[] = [];
  let flat = 0;
  for (const f of faces) {
    const ring = s.ring(f), poly = ring.length ? flattenRing(scratch, s.points(ring, scratch), density) : null;
    if (poly) { out.push(f); shapes.push(poly); } else flat++;
  }
  if (flat) comment({ code: "facesWithoutArea", guid, count: flat, why: `${C}: ${flat} face(s) have no area and were not unwrapped` });
  return { faces: out, shapes };
}

const unwrap = defineCommand({
  name: "uv.unwrap",
  doc: "Unwraps faces: gives each given face the shape of its chart in the UV map, without looking for a place (charts unwrapped alone lie on top of each other at the top-left corner of the atlas; uv.pack places them). Faces not given are not touched. Method per_face: each face is one chart, the face flattened onto its own plane, its longest edge horizontal, no stretching, sized by texel_density. A face has no UVs when one of its corners is NaN or its corners enclose no area in the atlas. The settings come from the definition's property uv_policy, one entry per UV map; method and texel_density given here are used and written into the entry in the same step (the entry is made with pack.margin 1 when the UV map is first given to the UV system). A UV map with no entry is not given to the UV system: the command does nothing and says uvPolicyNotAssigned. Method manual: nothing is unwrapped (uvPolicyManual, unless manual was given just now, which records it). Returns { unwrapped: the faces written }.",
  params: {
    asset: P.guid, uv_map: P.column,
    faces: { schema: { kind: "numbers", of: "i32" }, optional: true, doc: "The faces to unwrap (element indices). Default: every face that has no UVs in this UV map." },
    method: P.method, texel_density: P.density,
  },
  run(ctx, args, comment) {
    const C = "uv.unwrap", guid = args.asset, column = args.uv_map;
    const s = sheetOf(C, ctx, guid, column), named = namedFaces(C, s, guid, args.faces);
    const pol = policyOf(C, ctx, guid, column, { method: args.method, density: args.texel_density });
    const density = pol.method === UNWRAP_METHOD.perFace ? needDensity(C, guid, column, pol.density) : 0;
    pol.record();
    if (pol.method === UNWRAP_METHOD.manual) return { unwrapped: [] };
    const fresh = named ?? [...nowOf(s)].filter(([, p]) => p === null).map(([f]) => f);
    const u = unwrapFaces(C, s, guid, fresh, density, comment);
    write(ctx, s, guid, column, u.faces, u.shapes);
    return { unwrapped: u.faces };
  },
});

const packCommand = defineCommand({
  name: "uv.pack",
  doc: "Packs charts: moves the charts of the given faces to free places in the atlas, each by whole texels only (shapes do not change, so the texels under them can be copied as they are). Faces not given stay exactly where they are and the given ones keep clear of them. What a chart is comes from the UV map's unwrap method (per_face: one face is one chart). Charts keep pack.margin texels between each other (from the UV map's uv_policy entry). A UV map with no uv_policy entry: the command does nothing and says uvPolicyNotAssigned; method manual: uvPolicyManual. Returns { moved: the faces whose UVs changed }.",
  params: {
    asset: P.guid, uv_map: P.column,
    faces: { schema: { kind: "numbers", of: "i32" }, optional: true, doc: "The faces whose charts to pack (element indices); each must have UVs in this UV map. Default: every face that has UVs." },
  },
  run(ctx, args) {
    const C = "uv.pack", guid = args.asset, column = args.uv_map;
    const s = sheetOf(C, ctx, guid, column), named = namedFaces(C, s, guid, args.faces);
    const pol = policyOf(C, ctx, guid, column, {}), margin = needMargin(C, guid, column, pol.margin);
    const now = nowOf(s), given = named ?? [...now].filter(([, p]) => p !== null).map(([f]) => f), givenSet = new Set(given);
    for (const f of given) if (!now.get(f)) cancel(C, "faceHasNoUvs", { guid, face: f }, `face ${f} has no UVs in UV map ${JSON.stringify(column)}, so it has no chart to pack`);
    // 没点名的、有位置的占着地方、不动；没有位置的不占地方
    const occupied: Float64Array[] = [];
    for (const [f, p] of now) if (p && !givenSet.has(f)) occupied.push(p);
    const was = given.map((f) => now.get(f)!), moved = given.length ? pack(occupied, was, { gap: margin }) : [];
    const faces: number[] = [], polys: Float64Array[] = [];
    given.forEach((f, i) => { if (moved[i].some((x, k) => x !== was[i][k])) { faces.push(f); polys.push(moved[i]); } });
    write(ctx, s, guid, column, faces, polys);
    return { moved: faces };
  },
});

const unwrapPack = defineCommand({
  name: "uv.unwrap_pack",
  doc: "Unwraps and packs faces: gives each given face UVs in the atlas, its chart unwrapped (as uv.unwrap) and placed (as uv.pack) clear of every face not given, which stays exactly where it is. How the two steps are done is the method's business (per_face: unwrap each face, then pack). The settings come from the definition's property uv_policy as in uv.unwrap; method and texel_density given here are remembered in the entry in the same step. Pixels are not its business: the caller compares the UV map before and after. Returns { placed: the faces written }.",
  params: {
    asset: P.guid, uv_map: P.column,
    faces: { schema: { kind: "numbers", of: "i32" }, optional: true, doc: "The faces to unwrap and pack (element indices). Default: every face that has no UVs in this UV map." },
    method: P.method, texel_density: P.density,
  },
  run(ctx, args, comment) {
    const C = "uv.unwrap_pack", guid = args.asset, column = args.uv_map;
    const s = sheetOf(C, ctx, guid, column), named = namedFaces(C, s, guid, args.faces);
    const pol = policyOf(C, ctx, guid, column, { method: args.method, density: args.texel_density });
    const perFace = pol.method === UNWRAP_METHOD.perFace;
    const density = perFace ? needDensity(C, guid, column, pol.density) : 0, margin = perFace ? needMargin(C, guid, column, pol.margin) : 0;
    pol.record();
    if (!perFace) return { placed: [] };
    const now = nowOf(s), fresh = named ?? [...now].filter(([, p]) => p === null).map(([f]) => f), freshSet = new Set(fresh);
    if (fresh.length === 0) return { placed: [] };
    const u = unwrapFaces(C, s, guid, fresh, density, comment);
    if (u.faces.length === 0) return { placed: [] };
    // 别的有位置的面占着地方、不动；点名的原来占着的地方不算占着；没有位置的不占地方
    const occupied: Float64Array[] = [];
    for (const [f, p] of now) if (p && !freshSet.has(f)) occupied.push(p);
    write(ctx, s, guid, column, u.faces, pack(occupied, u.shapes, { gap: margin }));
    return { placed: u.faces };
  },
});

const snap = defineCommand({
  name: "uv.snap",
  doc: "Snaps positions to the grid: every corner of the given faces moves to the nearest whole texel (u and v each rounded). Faces that have no UVs are left alone. Returns { snapped: the faces a corner of which moved }.",
  params: {
    asset: P.guid, uv_map: P.column,
    faces: { schema: { kind: "numbers", of: "i32" }, optional: true, doc: "The faces to snap (element indices). Default: every face that has UVs in this UV map." },
  },
  run(ctx, args) {
    const C = "uv.snap", guid = args.asset, column = args.uv_map;
    const s = sheetOf(C, ctx, guid, column), named = namedFaces(C, s, guid, args.faces);
    const faces: number[] = [], polys: Float64Array[] = [];
    for (const f of named ?? Array.from({ length: s.faces }, (_, i) => i)) {
      const p = placedPolygon(s, f);
      if (!p) continue;
      let moved = false;
      for (let k = 0; k < p.length; k++) { const r = Math.round(p[k]); if (r !== p[k]) { p[k] = r; moved = true; } }
      if (moved) { faces.push(f); polys.push(p); }
    }
    write(ctx, s, guid, column, faces, polys);
    return { snapped: faces };
  },
});

export const UV_COMMANDS = Object.freeze([unwrap, packCommand, unwrapPack, snap] as const);
declare module "../api/registry.ts" { interface ApiCommandMap extends CommandMapOf<typeof UV_COMMANDS> {} }
