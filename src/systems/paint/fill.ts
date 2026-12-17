// src/systems/paint/fill.ts —— 把一批 face 的 texel 在一个图层上填成一个颜色（paint.fill）。
// created 2026-12-15 by Claude Opus 5.5（绘制工单 ai-docs/20261209-paint-workorder.md 第 65 刀）。
//
// 「填一批 face 的 texel」全仓只有这一份：油漆桶叫它；以后把颜色从面搬到图上（第 74 刀）也叫它，不另写。
// 怎么填（绘制返工工单第 26 刀，2026-12-17 Claude Opus 5.5；画画的油漆桶不算一笔，这里也不算）：存着的 face → 没有 uv 的先铺（和 paint.stroke 同一个 layFaces）
//   → 这批 face 是「每一格归谁」里的哪几块 → 一条 document.asset.edit_blob { op: "fill" }：区号图 = 「每一格归谁」那一份，原样递；点名的块号一块一个数；范围 = 这几块的外框（./region-rects.ts）。
//   归这几块的 texel 整个写满，没有软边。怎么写进图层、锁着不透明度怎么办 = 画画的 fillByRegions。不开一笔、不经笔迹缓冲和伪图层。
// erase = 清成空白（橡皮式的桶）：没有 uv 的 face 上本来就没有可清的，不铺。和橡皮一样不看锁。
// 有一笔开着时（同一张图、或者照同一个 UV map 画的别的图上）= 不做，说 strokeOpen：收笔时会删掉它铺了又没画到的 uv，那上面可能刚填过。
// 不知道：这一批 face 是怎么挑出来的（范围、停在哪归用户态）。
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import { attributeTablesOf } from "../../utilities/attribute-tables/index.ts";
import { defineCommand, type CommandMapOf } from "../api/registry.ts";
import type { Param } from "../api/parameter-schema.ts";
import { openStrokeOn } from "./base/open-stroke.ts";
import { alphaLocked, growToUvMap, layFaces, layersAlong, skipUnplaced } from "./commands.ts";
import { imageToPaint, layerOf, topLayer } from "./layers.ts";
import { PIXEL_UNIT, call, cancel, finalSurface, pixelColumn, storedFacesWithPlace, texelOwners, type Dict } from "./reads.ts";
import { COLOR_SEMANTIC, IMAGE_MAPPING, readImageMapping } from "./properties.ts";
import { cellsOf, coverRects } from "./region-rects.ts";

const hexOf = (color: readonly number[]): string => `#${color.map((c) => Math.round(c * 255).toString(16).padStart(2, "0")).join("")}`;

const FILL = defineCommand({
  name: "paint.fill",
  doc: "Fills every texel of the given faces with one opaque color, or clears them (erase), in one layer of the image of one entry of image_mapping. Faces that have no UVs in the UV map get UVs first (auto_uv.unwrap_pack) and the texels they land on are cleared; the image grows if the UV map's extent outgrows it. Mirrored and subdivided faces that come from a given face are filled with it. Texels of other faces are not touched. Does nothing and says a line if the entry has no image, layer is not a layer of the image, the UV map is not there, the image is not unfolded yet, or a stroke is open in an image painted along the UV map. Faces without UVs get none when erasing. Returns { texels: how many texels belong to the given faces }.",
  params: {
    asset: { schema: { kind: "guid" }, doc: "The definition (a mesh)." } as const satisfies Param,
    semantic: { schema: { kind: "string" }, optional: true, doc: `The name of the semantic (an entry of image_mapping). Default: ${COLOR_SEMANTIC}.` } as const satisfies Param,
    layer: { schema: { kind: "number" }, optional: true, doc: "The layer of the image to fill in (its id, as paintLayers / paint.add_layer gave it). Default: the top layer." } as const satisfies Param,
    faces: { schema: { kind: "numbers", of: "i32" }, doc: "The faces to fill (element indices of the stored mesh)." } as const satisfies Param,
    color: { schema: { kind: "tuple", of: [{ kind: "number" }, { kind: "number" }, { kind: "number" }] }, optional: true, doc: "sRGB, each from 0 to 1. Not given only together with erase: true." } as const satisfies Param,
    erase: { schema: { kind: "boolean" }, optional: true, doc: "true = clear the texels to blank instead (like the eraser, it does not look at lock_alpha); give no color. Default: false." } as const satisfies Param,
  },
  run(ctx, args, comment): { readonly texels: number } {
    const C = "paint.fill", r = ctx.reader, guid: Guid = args.asset, semantic = args.semantic ?? COLOR_SEMANTIC, color = args.color, erase = args.erase === true;
    if (erase === (color !== undefined)) cancel(C, "colorNotRight", {}, "give either color or erase: true");
    if (color?.some((c) => !(c >= 0 && c <= 1))) cancel(C, "colorNotRight", {}, "each of color is from 0 to 1");
    const { image, painting } = imageToPaint(C, r, guid, semantic);
    const column = readImageMapping((r.find(guid, []) as Dict | undefined)?.[IMAGE_MAPPING]).find((x) => x.name === semantic)!.uv, have = pixelColumn(r, guid, column);
    if (have === null) cancel(C, "uvColumnNotFound", { guid, column }, `corner column ${JSON.stringify(column)} of the row ${JSON.stringify(semantic)} is not there`);
    if (have === "notPixels") cancel(C, "uvColumnNotPixels", { guid, column }, `corner column ${JSON.stringify(column)} is not two decimal numbers per corner in ${PIXEL_UNIT}`);
    const layer = args.layer === undefined ? topLayer(painting) : layerOf(C, painting, image, args.layer).id;
    const t = attributeTablesOf(r, guid), faces = new Set(Array.from(args.faces));
    for (const f of faces) if (!Number.isInteger(f) || f < 0 || f >= t.rows("face") || !t.alive("face", f)) cancel(C, "rowNotFound", { guid, face: f }, `there is no face ${f}`);
    if (!faces.size) return { texels: 0 };
    const open = layersAlong(ctx, guid, column).find((l) => openStrokeOn(ctx, l.image, l.layer));
    if (open) cancel(C, "strokeOpen", { image: open.image, layer: open.layer }, `a stroke is still open in layer ${open.layer} of image ${open.image} (finish it first)`);
    const has = storedFacesWithPlace(ctx, guid, column), toLay = new Set([...faces].filter((f) => !has.has(f)));
    if (erase) toLay.clear();
    else if (alphaLocked(painting, layer)) skipUnplaced(comment, C, guid, layer, toLay);
    if (toLay.size) layFaces(ctx, C, guid, column, toLay);
    const owners = texelOwners(ctx, guid, column), surface = finalSurface(ctx, guid, column);
    if (!owners || !surface) cancel(C, "surfaceNotReadable", { guid }, `the canvas positions of ${guid} in column ${JSON.stringify(column)} can't be read`);
    growToUvMap(ctx, image, painting, owners);
    // 一块的小面都回到同一张存着的面（texel-owners 定义 ①）：看头一张就够
    const blocks: number[] = [];
    owners.blockFaces.forEach((fs, b) => { if (fs.length && faces.has(surface.storedFace(fs[0]))) blocks.push(b); });
    const W = owners.width, rects = coverRects(blocks.map((b) => cellsOf(owners.boundsOf(b), W, owners.height)));
    if (!rects.length) return { texels: 0 };
    const out = call(ctx, "document.asset.edit_blob", { asset: image, edit: { op: "fill", layer, color: color ? hexOf(color) : null, to: rects.map((q) => ({ ...q, offset: q.y * W + q.x, stride: W })) }, buffers: { to: owners.owner, regions: Int32Array.from(blocks) } });
    return { texels: (out as { readonly texels: number }).texels };
  },
});

export const FILL_COMMANDS = Object.freeze([FILL] as const);
declare module "../api/registry.ts" { interface ApiCommandMap extends CommandMapOf<typeof FILL_COMMANDS> {} }
