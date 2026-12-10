// src/systems/uv/commands.ts —— UV 系统的两条命令：铺（uv.layout）、取整到格点（uv.snap）。
// created 2026-12-09 by Claude Fable 5.2（绘制工单 ai-docs/20261209-paint-workorder.md 第 5 刀；接口 = 内核架构提案 ai-docs/20261209-paint-kernel-architecture-proposal.md 第一节，user 12-09 看过）。
// user 12-09：「为什么不是已经有的uv，然后交的是新铺的uv，可以选择不动已经有的，也可以动，就是相当于是增量还是重采样。这样不是更无知吗」「snap是一个explicit的操作」。
// 系统层的命令：登记在 APIRegistry，拿到的只有读的入口和「叫一条已登记的命令」，写只经文件模型 API（document.asset.setAttributeValues）。
// 不碰浏览器、不 import 用户态、不拿元婴的写入口。
//
// 这一家管「面在画布上的位置」：一张面的角在角上的一列里各有两个数（u, v），单位 = 格。
//   · 读的是存着的表（不读 derived attributes）：UV 是存着的列，镜出来的、细分出来的那一份由修改器照列的声明带。
//   · 一张面「没有位置」= 它有一个角的 u 或者 v 不是有限的数（数据契约第二节：NaN）。
//   · 一张面有位置、在画布上却没有面积（角挤在一个点、一条线上）：uv.layout 没点名面时把它和没有位置的一起铺；它不算占着地方，也说不出密度。
//   · 铺一张面 = 把它摊平（./flatten.ts）、给它找一块空地（小库 src/utilities/uv-packing）、把这张面的每个角写上。一张面的角一起写，不只写一部分。
//   · 这一列是哪一列由叫的人说（列的名字）。它不问这一列是不是谁的 UV，不认识像素、图、image_mapping、笔、谁叫它。
//     像素跟不跟是叫的人的事：叫的人拿铺之前和之后的这一列自己比。
// 每条命令先把要用到的全部查一遍，查不过 = 抛 CommandCanceled（一格没写，说一句）。
import { CommandCanceled } from "../../document-model/command-registry/index.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import { geometryTypeName } from "../../document-model/geometry-type/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { attributeTablesOf, type AttributeNumbers, type AttributeTables } from "../../utilities/attribute-tables/index.ts";
import { unitEntry } from "../../utilities/units/index.ts";
import { pack } from "../../utilities/uv-packing/index.ts";
import type { ApiCommandSpec, CallResult, CommandContext } from "../api/registry.ts";
import type { Param } from "../api/shape.ts";
import { flattenRing, polygonArea, ringArea } from "./flatten.ts";

/** 块和块之间隔几格（格）。隔一格：贴图取样时一块的边不沾到旁边那一块的颜色；补边（第二期）做了之后再看这个数。 */
const BLOCK_GAP = 1;
/** 画布上围着的面积不到这么多（格的平方）= 这张面在画布上没有面积：它的角挤在一个点、一条线上。十亿分之一：比任何画得上去的东西都小。 */
const NO_AREA = 1e-9;
/** 这一家会铺的几何类型。 */
const GEOMETRY = "mesh";

function cancel(cmd: string, code: string, fields: Readonly<Record<string, string | number>>, what: string): never {
  throw new CommandCanceled({ code, ...fields, why: `${cmd}: ${what}` });
}
function call(ctx: CommandContext, name: string, args: Json): unknown {
  const r: CallResult = ctx.call(name, args);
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
  if (!spec || spec.width !== 2 || !(uv instanceof Float64Array)) cancel(cmd, "uvColumnNotRight", { guid, column }, `corner column ${JSON.stringify(column)} is not there or is not two decimal numbers per corner`);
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
/** 这张面现在在画布上的样子 [u0, v0, u1, v1, …]；没有位置（有角不是有限的数）、没有角 = null。 */
function placedPolygon(s: Sheet, f: number): Float64Array | null {
  const ring = s.ring(f);
  if (ring.length === 0) return null;
  const out = new Float64Array(2 * ring.length);
  for (let i = 0; i < ring.length; i++) {
    const u = s.uv[2 * ring[i]], v = s.uv[2 * ring[i] + 1];
    if (!Number.isFinite(u) || !Number.isFinite(v)) return null;
    out[2 * i] = u; out[2 * i + 1] = v;
  }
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
  if (rows.length) call(ctx, "document.asset.setAttributeValues", { guid, domain: "corner", name: column, rows: Int32Array.from(rows), values: Float64Array.from(values) } as unknown as Json);
}

const P = {
  guid: { shape: { kind: "guid" }, doc: "The definition (a mesh)." },
  column: { shape: { kind: "string" }, doc: "The corner column that holds the positions: two decimal numbers (u, v) per corner, in cells." },
} as const satisfies { readonly [k: string]: Param };

const layout: ApiCommandSpec = {
  name: "uv.layout",
  doc: "Lays faces out: finds each face a place on the canvas and writes it into the corner column (every corner of a laid-out face is written). A face has no place when one of its corners is NaN. Each face becomes one block: the face flattened onto its own plane, its longest edge horizontal, no stretching; blocks do not overlap and sit at whole cells. Pixels are not its business: the caller compares the column before and after. Returns { placed: the faces written }.",
  params: {
    guid: P.guid, column: P.column,
    faces: { shape: { kind: "numbers", of: "i32" }, optional: true, doc: "The faces to lay out (row numbers). Default: every face that has no place in this column, and every face whose place has no area on the canvas (its corners sit on one point or one line)." },
    existing: { shape: { kind: "string" }, optional: true, doc: "keep (default): faces not given stay exactly where they are, and the given ones keep clear of them. move: every face that has a place may move too (it keeps its shape and moves by whole cells)." },
    density: { shape: { kind: "number" }, optional: true, doc: "Cells per meter for the faces laid out. Default: the density of the faces that already have a place in this column (the median over those faces); if none has, the command does nothing and says noDensity." },
  },
  run(ctx, args, comment) {
    const C = "uv.layout", guid = args.guid as Guid, column = args.column as string, existing = (args.existing as string | undefined) ?? "keep";
    if (existing !== "keep" && existing !== "move") cancel(C, "existingNotRight", { existing }, "existing is keep or move");
    if (args.density !== undefined && !((args.density as number) > 0)) cancel(C, "densityNotRight", { density: args.density as number }, "density is a positive number of cells per meter");
    const s = sheetOf(C, ctx, guid, column), named = namedFaces(C, s, guid, args.faces);
    // 每张活着的面现在的样子（没有位置 = null）
    const now = new Map<number, Float64Array | null>();
    for (let f = 0; f < s.faces; f++) if (s.ring(f).length) now.set(f, placedPolygon(s, f));
    // 要重新摊的：点名的；没点名 = 没有位置的全部，加上有位置、画布上没有面积的（角挤在一个点、一条线上：刚加的列全是 0、被操作挤扁的；user 12-09「甲乙都要」）
    const fresh = named ?? [...now].filter(([, p]) => p === null || polygonArea(p) < NO_AREA).map(([f]) => f);
    if (fresh.length === 0 && existing === "keep") return { placed: [] };
    // 密度（有要摊的面才用得到）：给了照给的；没给 = 照已经有位置的面——每张面自己的密度（画布上的面积 ÷ 面上的面积，开方）的中位数。
    //   用中位数：被操作带歪了的面（内插之后挤成一条线的、拉长的）不把这个数带歪。画布上没有面积的面说不出密度，不算。
    const scratch: number[] = [];
    let density = args.density as number | undefined;
    if (density === undefined && fresh.length > 0) {
      const each: number[] = [];
      for (const [f, p] of now) {
        if (!p) continue;
        const onCanvas = polygonArea(p), onFace = ringArea(scratch, s.points(s.ring(f), scratch));
        if (onCanvas >= NO_AREA && onFace > 0) each.push(Math.sqrt(onCanvas / onFace));
      }
      if (each.length === 0) cancel(C, "noDensity", { guid, column }, "no face has a place (with some area) in this column yet, so there is no density to follow; give density");
      each.sort((a, b) => a - b);
      density = each.length % 2 ? each[(each.length - 1) / 2] : (each[each.length / 2 - 1] + each[each.length / 2]) / 2;
    }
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
    //   画布上没有面积的不占地方
    for (const [f, p] of now) if (p && !freshSet.has(f)) { if (existing !== "keep") { faces.push(f); shapes.push(p); } else if (polygonArea(p) >= NO_AREA) occupied.push(p); }
    if (flat) comment({ code: "facesWithoutArea", guid, count: flat, why: `${C}: ${flat} face(s) have no area and were not laid out` });
    if (faces.length === 0) return { placed: [] };
    write(ctx, s, guid, column, faces, pack(occupied, shapes, { gap: BLOCK_GAP }));
    return { placed: faces };
  },
};

const snap: ApiCommandSpec = {
  name: "uv.snap",
  doc: "Snaps positions to the grid: every corner of the given faces moves to the nearest whole cell (u and v each rounded). Faces that have no place are left alone. Returns { snapped: the faces a corner of which moved }.",
  params: {
    guid: P.guid, column: P.column,
    faces: { shape: { kind: "numbers", of: "i32" }, optional: true, doc: "The faces to snap (row numbers). Default: every face that has a place in this column." },
  },
  run(ctx, args) {
    const C = "uv.snap", guid = args.guid as Guid, column = args.column as string;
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
};

export const UV_COMMANDS: readonly ApiCommandSpec[] = Object.freeze([layout, snap]);
