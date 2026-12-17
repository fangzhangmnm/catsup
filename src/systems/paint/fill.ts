// src/systems/paint/fill.ts —— 把一批 face 的 texel 在一个图层上填成一个颜色（paint.fill）。
// created 2026-12-15 by Claude Opus 5.5（绘制工单 ai-docs/20261209-paint-workorder.md 第 65 刀）。
//
// 「填一批 face 的 texel」全仓只有这一份：油漆桶叫它；以后把颜色从面搬到图上（第 74 刀）也叫它，不另写。
// 怎么填：存着的 face → 没有 uv 的先铺（和 paint.stroke 同一个 layFaces）→ 照这批 face 开一笔、马上收（绘制返工工单第 2 刀，2026-12-16 Claude Opus 5.5：和画笔同一条落层的路，
//   ./base/open-stroke.ts）。哪些 texel 归这批 face、写满不留软边 = ./base/tips-on-surface.ts 的 coverFaces。
// 不知道：这一批 face 是怎么挑出来的（范围、停在哪归用户态）。
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import { attributeTablesOf } from "../../utilities/attribute-tables/index.ts";
import { defineCommand, type CommandMapOf } from "../api/registry.ts";
import type { Param } from "../api/parameter-schema.ts";
import { openFacesStroke } from "./base/open-stroke.ts";
import { alphaLocked, growToUvMap, landPseudoLayer, layFaces, skipUnplaced } from "./commands.ts";
import { imageToPaint, layerOf, topLayer } from "./layers.ts";
import { PIXEL_UNIT, cancel, pixelColumn, storedFacesWithPlace, texelOwners, type Dict } from "./reads.ts";
import { COLOR_SEMANTIC, IMAGE_MAPPING, readImageMapping } from "./properties.ts";

const FILL = defineCommand({
  name: "paint.fill",
  doc: "Fills every texel of the given faces with one opaque color, in one layer of the image of one entry of image_mapping. Faces that have no UVs in the UV map get UVs first (auto_uv.unwrap_pack) and the texels they land on are cleared; the image grows if the UV map's extent outgrows it. Mirrored and subdivided faces that come from a given face are filled with it. Texels of other faces are not touched. Does nothing and says a line if the entry has no image, layer is not a layer of the image, the UV map is not there, the image is not unfolded yet, or a stroke is open in the layer. Returns { texels: how many texels were filled }.",
  params: {
    asset: { schema: { kind: "guid" }, doc: "The definition (a mesh)." } as const satisfies Param,
    semantic: { schema: { kind: "string" }, optional: true, doc: `The name of the semantic (an entry of image_mapping). Default: ${COLOR_SEMANTIC}.` } as const satisfies Param,
    layer: { schema: { kind: "number" }, optional: true, doc: "The layer of the image to fill in (its id, as paintLayers / paint.add_layer gave it). Default: the top layer." } as const satisfies Param,
    faces: { schema: { kind: "numbers", of: "i32" }, doc: "The faces to fill (element indices of the stored mesh)." } as const satisfies Param,
    color: { schema: { kind: "tuple", of: [{ kind: "number" }, { kind: "number" }, { kind: "number" }] }, doc: "sRGB, each from 0 to 1." } as const satisfies Param,
  },
  run(ctx, args, comment) {
    const C = "paint.fill", r = ctx.reader, guid: Guid = args.asset, semantic = args.semantic ?? COLOR_SEMANTIC, color = args.color;
    if (color.some((c) => !(c >= 0 && c <= 1))) cancel(C, "colorNotRight", {}, "each of color is from 0 to 1");
    const { image, painting } = imageToPaint(C, r, guid, semantic);
    const column = readImageMapping((r.find(guid, []) as Dict | undefined)?.[IMAGE_MAPPING]).find((x) => x.name === semantic)!.uv, have = pixelColumn(r, guid, column);
    if (have === null) cancel(C, "uvColumnNotFound", { guid, column }, `corner column ${JSON.stringify(column)} of the row ${JSON.stringify(semantic)} is not there`);
    if (have === "notPixels") cancel(C, "uvColumnNotPixels", { guid, column }, `corner column ${JSON.stringify(column)} is not two decimal numbers per corner in ${PIXEL_UNIT}`);
    const layer = args.layer === undefined ? topLayer(painting) : layerOf(C, painting, image, args.layer).id;
    const t = attributeTablesOf(r, guid), faces = new Set(Array.from(args.faces));
    for (const f of faces) if (!Number.isInteger(f) || f < 0 || f >= t.rows("face") || !t.alive("face", f)) cancel(C, "rowNotFound", { guid, face: f }, `there is no face ${f}`);
    if (!faces.size) return { texels: 0 };
    const has = storedFacesWithPlace(ctx, guid, column), toLay = new Set([...faces].filter((f) => !has.has(f)));
    if (alphaLocked(painting, layer)) skipUnplaced(comment, C, guid, layer, toLay);
    if (toLay.size) layFaces(ctx, C, guid, column, toLay);
    const owners = texelOwners(ctx, guid, column);
    if (!owners) cancel(C, "surfaceNotReadable", { guid }, `the canvas positions of ${guid} in column ${JSON.stringify(column)} can't be read`);
    growToUvMap(ctx, image, painting, owners);
    const stroke = openFacesStroke(ctx, C, { asset: guid, column, image, layer, pseudoLayer: painting.pseudoLayer(layer), canvas: () => painting.size()! }, color, faces), texels = stroke.finish(landPseudoLayer(ctx, image, layer))?.cells ?? null;
    if (texels === null) cancel(C, "surfaceNotReadable", { guid }, `the canvas positions of ${guid} in column ${JSON.stringify(column)} can't be read`);
    return { texels };
  },
});

export const FILL_COMMANDS = Object.freeze([FILL] as const);
declare module "../api/registry.ts" { interface ApiCommandMap extends CommandMapOf<typeof FILL_COMMANDS> {} }
