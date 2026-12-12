// src/systems/uv/commands.ts —— UV 系统的两条命令：铺（uv.layout）、取整到格点（uv.snap）。
// created 2026-12-09 by Claude Fable 5.2（绘制工单 ai-docs/20261209-paint-workorder.md 第 5 刀；接口 = 内核架构提案 ai-docs/20261209-paint-kernel-architecture-proposal.md 第一节，user 12-09 看过）。
// user 12-09：「为什么不是已经有的uv，然后交的是新铺的uv，可以选择不动已经有的，也可以动，就是相当于是增量还是重采样。这样不是更无知吗」「snap是一个explicit的操作」。
// 系统层的命令：登记在 APIRegistry，拿到的只有读的入口和「叫一条已登记的命令」，写只经文件模型 API（document.asset.set_attribute_values）。
// 不碰浏览器、不 import 用户态、不拿元婴的写入口。
//
// 这一家管「面在画布上的位置」：一张面的角在角上的一列里各有两个数（u, v），单位 = 格。
//   · 读的是存着的表（不读 derived attributes）：UV 是存着的列，镜出来的、细分出来的那一份由修改器照列的声明带。
//   · 一张面有没有位置只问小库 src/utilities/place-on-canvas（绘制工单第 8 刀，2026-12-10）：有角是 NaN、或者在画布上围着的面积不到门槛（角挤在一个点、一条线上）= 没有位置。
//     这个文件里不另写判法、不另立门槛。没有位置的面：uv.layout 没点名面时铺的就是它们；它不占着地方、说不出密度；move 不带它；uv.snap 不动它。
//   · 铺一张面 = 把它摊平（./flatten.ts）、给它找一块空地（小库 src/utilities/uv-packing）、把这张面的每个角写上。一张面的角一起写，不只写一部分。
//   · 这一列是哪一列由叫的人说（列的名字）。它不问这一列是不是谁的 UV，不认识像素、图、image_mapping、笔、谁叫它。
//     像素跟不跟是叫的人的事：叫的人拿铺之前和之后的这一列自己比。
//   · 这一列怎么自动 pack 记在定义的 property uv_layout 里（./property.ts；绘制工单第 10 刀，2026-12-10）：一列一个条目（method、density）。
//     uv.layout 的方法和密度各自照「给了的 → 条目里记着的」取；给了的写进条目（和 pack 是同一步）。没有条目 = 没有指派，不做；方法是 manual = 不做；
//     没有密度 = 不做（不照已有的面估：估是猜）。user 12-10：没有条目的列当成手动。
// 每条命令先把要用到的全部查一遍，查不过 = 抛 CommandCanceled（一格没写，说一句）。
import { CommandCanceled } from "../../document-model/command-registry/index.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import { geometryTypeName } from "../../document-model/geometry-type/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { attributeTablesOf, type AttributeNumbers, type AttributeTables } from "../../utilities/attribute-tables/index.ts";
import { unitEntry } from "../../utilities/units/index.ts";
import { ringHasPlace } from "../../utilities/place-on-canvas/index.ts";
import { pack } from "../../utilities/uv-packing/index.ts";
import { defineCommand, type ApiCommandMap, type CallResult, type CommandContext, type CommandMapOf } from "../api/registry.ts";
import type { Param } from "../api/parameter-schema.ts";
import { flattenRing } from "./flatten.ts";
import { LAYOUT_ENTRY, LAYOUT_METHOD, UV_LAYOUT, UV_LAYOUT_ITEMS, isLayoutMethod, readUvLayoutEntry } from "./property.ts";

/** uv pack margin（名字 user 2026-12-10 定）：atlas 里两个 chart 之间留的空，单位 = 这一列的单位（px 的列 = texel）。
 *  留 1：贴图取样时一个 chart 的边不沾到旁边那一个的颜色；补边（第二期）做了之后再看这个数。 */
const UV_PACK_MARGIN = 1;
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
} as const satisfies { readonly [k: string]: Param };

const layout = defineCommand({
  name: "uv.layout",
  doc: "Lays faces out: gives each face UVs in the atlas and writes them into the UV map (a corner attribute) (every corner of a laid-out face is written). A face has no UVs when one of its corners is NaN, or when its corners enclose no area in the atlas (less than a billionth of a square texel: they sit on one point or one line). Each face becomes one chart: the face flattened onto its own plane, its longest edge horizontal, no stretching; charts do not overlap and sit at whole texels. Pixels are not its business: the caller compares the UV map before and after. How a UV map is laid out is remembered in the definition's property uv_layout, one entry per UV map (method, density): method and density each come from the argument if given, else from the entry; what is given is written into the entry in the same step. A UV map with no entry is not assigned to automatic layout: the command does nothing and says uvLayoutNotAssigned. Method manual: nothing is laid out (uvLayoutManual, unless manual was given just now, which records it). Returns { placed: the faces written }.",
  params: {
    asset: P.guid, uv_map: P.column,
    faces: { schema: { kind: "numbers", of: "i32" }, optional: true, doc: "The faces to lay out (element indices). Default: every face that has no UVs in this UV map." },
    existing: { schema: { kind: "string" }, optional: true, doc: "keep (default): faces not given stay exactly where they are, and the given ones keep clear of them. move: every face that has UVs may move too (it keeps its shape and moves by whole texels; faces that have no UVs and are not given stay as they are)." },
    method: { schema: { kind: "string" }, optional: true, doc: "per_face: each face becomes one chart. manual: the UV system lays nothing out in this UV map; the positions are edited by hand. Given = used and remembered in the UV map's uv_layout entry. Default: the method in the entry." },
    texel_density: { schema: { kind: "number" }, optional: true, doc: "Units of this UV map per meter of surface for the faces laid out (texels per meter in a px UV map). Given = used and remembered in the UV map's uv_layout entry. Default: the density in the entry; if there is none, the command does nothing and says noDensity." },
  },
  run(ctx, args, comment) {
    const C = "uv.layout", guid = args.asset, column = args.uv_map, existing = args.existing ?? "keep";
    if (existing !== "keep" && existing !== "move") cancel(C, "existingNotRight", { existing }, "existing is keep or move");
    if (args.texel_density !== undefined && !(args.texel_density > 0)) cancel(C, "densityNotRight", { density: args.texel_density }, "texel_density is a positive number of texels per meter");
    const givenMethod = args.method;
    if (givenMethod !== undefined && !isLayoutMethod(givenMethod)) cancel(C, "methodNotRight", { method: givenMethod }, `method is ${LAYOUT_METHOD.perFace} or ${LAYOUT_METHOD.manual}`);
    const s = sheetOf(C, ctx, guid, column), named = namedFaces(C, s, guid, args.faces);
    // 这一列记着怎么 pack 没有；方法、密度各自照「给了的 → 条目里记着的」取
    const read = readUvLayoutEntry((ctx.reader.find(guid, []) as { readonly [k: string]: unknown } | undefined)?.[UV_LAYOUT], column);
    if (read === "unreadable") cancel(C, "uvLayoutUnreadable", { guid, column }, `the ${UV_LAYOUT} entry of column ${JSON.stringify(column)} can't be read`);
    const method = givenMethod ?? read.entry?.method, density = args.texel_density ?? read.entry?.density;
    if (method === undefined) cancel(C, "uvLayoutNotAssigned", { guid, column }, `column ${JSON.stringify(column)} has no ${UV_LAYOUT} entry with a method, so it is not laid out automatically; give method`);
    if (!isLayoutMethod(method)) cancel(C, "uvLayoutMethodNotKnown", { guid, column, method }, `the ${UV_LAYOUT} entry of column ${JSON.stringify(column)} has a method this program does not know (${JSON.stringify(method)})`);
    if (method === LAYOUT_METHOD.manual && givenMethod === undefined) cancel(C, "uvLayoutManual", { guid, column }, `column ${JSON.stringify(column)} is laid out by hand (method ${LAYOUT_METHOD.manual})`);
    if (method === LAYOUT_METHOD.perFace && density === undefined) cancel(C, "noDensity", { guid, column }, "no texel_density is given and none is remembered for this UV map; give texel_density");
    // 给了的、和记着的不一样的，写进条目（查都查过了才写；和下面的 pack 是同一步）
    const keys: string[] = [], vals: Json[] = [];
    if (givenMethod !== undefined && givenMethod !== read.entry?.method) { keys.push(LAYOUT_ENTRY.method); vals.push(givenMethod); }
    if (args.texel_density !== undefined && args.texel_density !== read.entry?.density) { keys.push(LAYOUT_ENTRY.density); vals.push(args.texel_density); }
    if (keys.length) {
      const whole: { [k: string]: Json } = {};
      keys.forEach((k, i) => { whole[k] = vals[i]; });
      if (!read.written) call(ctx, "document.asset.set_property_values", { asset: guid, at: [], ids: [UV_LAYOUT], values: [{ [UV_LAYOUT_ITEMS]: { [column]: whole } }] });
      else if (!read.entry) call(ctx, "document.asset.set_property_values", { asset: guid, at: [UV_LAYOUT, UV_LAYOUT_ITEMS], ids: [column], values: [whole] });
      else call(ctx, "document.asset.set_property_values", { asset: guid, at: [UV_LAYOUT, UV_LAYOUT_ITEMS, column], ids: keys, values: vals });
    }
    if (method === LAYOUT_METHOD.manual) return { placed: [] };
    // 每张活着的面现在的样子（没有位置 = null）
    const now = new Map<number, Float64Array | null>();
    for (let f = 0; f < s.faces; f++) if (s.ring(f).length) now.set(f, placedPolygon(s, f));
    // 要重新摊的：点名的；没点名 = 没有位置的全部（有角是 NaN 的、画布上没有面积的；user 12-09「甲乙都要」）
    const fresh = named ?? [...now].filter(([, p]) => p === null).map(([f]) => f);
    if (fresh.length === 0 && existing === "keep") return { placed: [] };
    const scratch: number[] = [];
    // 摊平；摊不了的（面积是零）不铺、说一句
    const faces: number[] = [], shapes: Float64Array[] = [];
    let flat = 0;
    const freshSet = new Set(fresh);
    for (const f of fresh) {
      const ring = s.ring(f), poly = ring.length ? flattenRing(scratch, s.points(ring, scratch), density!) : null;
      if (poly) { faces.push(f); shapes.push(poly); } else flat++;
    }
    // 别的有位置的面：keep = 占着地方、不动；move = 一起重新找地方，形状不变
    const occupied: Float64Array[] = [];
    //   没有位置的不占地方、不跟着动
    for (const [f, p] of now) if (p && !freshSet.has(f)) { if (existing !== "keep") { faces.push(f); shapes.push(p); } else occupied.push(p); }
    if (flat) comment({ code: "facesWithoutArea", guid, count: flat, why: `${C}: ${flat} face(s) have no area and were not laid out` });
    if (faces.length === 0) return { placed: [] };
    write(ctx, s, guid, column, faces, pack(occupied, shapes, { gap: UV_PACK_MARGIN }));
    return { placed: faces };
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

export const UV_COMMANDS = Object.freeze([layout, snap] as const);
declare module "../api/registry.ts" { interface ApiCommandMap extends CommandMapOf<typeof UV_COMMANDS> {} }
