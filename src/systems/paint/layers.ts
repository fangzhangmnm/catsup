// src/systems/paint/layers.ts —— 一张 image 里的图层：四条命令和一份读法。
// created 2026-12-14 by Claude Fable 5.2（绘制工单 ai-docs/20261209-paint-workorder.md 第 32 刀；user：「catsup 绘制 32 图层（脚本里）：一张 image 里可以有几层，一笔落在点了名的那一层」）。
//
// 一张 image 的内容是一张画（画的包装 Painting），画里有一个或者几个图层，从下往上合成。这个文件只做转手：
//   · 命令照「定义 + 语义」找到那张 image（和 paint.stroke 同一个读法），把参数换成画的包装的一种改法（layer_add / layer_remove / layer_set / layer_move），
//     叫 document.asset.edit_blob。图层树怎么写、撤销怎么记、存成什么样都是画的包装和画画内核的事。
//   · 读法 paintLayers：这张 image 现在有哪几个图层（从下到上）。给脚本和用户态（以后大纲窗的图层页）。
//
// 一个图层的 id：画的包装交的一个整数，只在这张 image 这一次打开期间有意思——撤销、重做之后同一个图层还是同一个 id；
//   存了再开、抄一份（做成唯一、分出来）之后 id 重新给。命令的参数用 id。
// 一个图层的 guid：存进文件的身份（画画内核发的，ORA 4）。要跨一次打开记住「哪一层」的人（视图里点着的图层）记它（层次控件工单第 3 刀，2026-12-17，Claude Opus 5.5）。
// 哪一层是「点着的」不归这一家：系统层不知道界面。paint.stroke 的 layer 不给 = 最上面的一个图层（topLayer）。
// 第 88 刀（2026-12-17，Claude Opus 5.5）加的：paint.duplicate_layer、paint.clear_layer、paint.merge_layer_down、paint.merge_all_to_new_layer，paint.set_layer 多可以省的 mode；
//   给用户态灰掉用的读法 paintLayerState。能不能合的规矩在画的底座（那里是第二份，真相 = 画画内核的 LayersFace），这里只问。
// 第 90 刀（2026-12-17，Claude Opus 5.5）加的：paint.set_layer 多可以省的 clipping_mask（剪贴蒙版）、lock_alpha（锁定不透明度）。
//   锁只管往图层上画的（paint.stroke、paint.fill）；搬 texel、改分辨率、清空、合并不看锁、不看眼睛（对整张画做的几何搬运，定义在画画内核的 warp-by-table.ts）。
// 还不露：图层组（内核有；带着组的画照原样合成、原样存）。
//
// 背景（绘制工单第 61 刀，2026-12-15，Claude Fable 5.2）：一张画 = 一个不是像素的背景（一个颜色、一个眼睛）+ 图层；背景住画里（画画内核，进文件、进撤销）。
//   读法 paintBackground、命令 paint.set_background 也只做转手。背景色只认画自己的（user 12-15：「以画为准，单一真相，三维不写额外的逻辑」）：
//   三维只在新建一张画的时候写初值（NEW_IMAGE_BACKGROUND，paint.add_image 用；face 到了另一个定义新建的那一张 = 抄源那一张的），之后不另存、不另传底色。
//   眼睛开着而且有颜色 = 合成好的图不透明；不然 = 没画的地方 alpha 是 0，显示把 alpha 不到一半的地方画成洞（渲染引擎的 face-base.ts）。
//   这之前存的画没有背景 = 不显示、没有颜色：人自己点开眼睛（user 12-15：「接受」），这里不替人补。
import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { defineCommand, type CommandContext, type CommandMapOf } from "../api/registry.ts";
import type { Param } from "../api/parameter-schema.ts";
import { PAINTING_BLEND_MODES, PAINTING_MAX_LAYERS, Painting, type MergeDownRefusal, type PaintingBackgroundView, type PaintingLayer, type PaintingUnreadableNode } from "../../paint-blob/painting.ts";
import { call, cancel, meshOf, paintingOf, type Dict } from "./reads.ts";
import { COLOR_SEMANTIC, IMAGE_ASSET_TYPE, IMAGE_MAPPING, readImageMapping } from "./properties.ts";

/** 一个图层给外面看的几样（= 画的包装 Painting.layers() 的一行）。 */
export type PaintLayer = PaintingLayer;

/** 一个定义的一个语义的 image 现在有哪几个图层，从最底下到最上面。这个语义没有 image、image 的内容不是一张画、画还收着 = null。只读。 */
export function paintLayers(reader: AssetReader, asset: Guid, semantic: string = COLOR_SEMANTIC): readonly PaintLayer[] | null {
  if (!reader.has(asset)) return null;
  const row = readImageMapping((reader.find(asset, []) as Dict | undefined)?.[IMAGE_MAPPING]).find((x) => x.name === semantic);
  if (!row?.image || !reader.has(row.image as Guid) || reader.find(row.image as Guid, ["_type"]) !== IMAGE_ASSET_TYPE) return null;
  const blob = reader.blob(row.image as Guid);
  return blob instanceof Painting ? blob.layers() : null;
}
const readPainting = (reader: AssetReader, asset: Guid, semantic: string): Painting | null => {
  if (!paintLayers(reader, asset, semantic)) return null;
  const row = readImageMapping((reader.find(asset, []) as Dict)[IMAGE_MAPPING]).find((x) => x.name === semantic)!;
  return reader.blob(row.image as Guid) as Painting;
};
/** 图层能用的混合模式，照画画软件的先后（"source-over" = 正常）；paintLayers 的 mode、paint.set_layer 的 mode 都是这里的词。 */
export const LAYER_BLEND_MODES = PAINTING_BLEND_MODES;
/** 一个图层是不是空白的、能不能向下合并（能 = null）。没有这个图层 = null。只读。 */
export function paintLayerState(reader: AssetReader, asset: Guid, semantic: string, layer: number): { readonly blank: boolean; readonly mergeDown: MergeDownRefusal | null } | null {
  const p = readPainting(reader, asset, semantic);
  return p?.layers()!.some((l) => l.id === layer) ? { blank: p.layerIsBlank(layer), mergeDown: p.mergeDownRefusal(layer) } : null;
}
/** 图层栈里这一版的画画内核读不了的一个节点（= 画的包装 Painting.unreadableNodes() 的一行）：不是图层，命令不认它；above = 排在它下面的图层有几个。 */
export type PaintUnreadableNode = PaintingUnreadableNode;
/** 一个定义的一个语义的 image 的图层栈里读不了的节点（没有 = 空；绘制工单第 58 刀）。和 paintLayers 同样的时候交 null。只读。 */
export function paintUnreadableNodes(reader: AssetReader, asset: Guid, semantic: string = COLOR_SEMANTIC): readonly PaintUnreadableNode[] | null {
  if (!reader.has(asset)) return null;
  const row = readImageMapping((reader.find(asset, []) as Dict | undefined)?.[IMAGE_MAPPING]).find((x) => x.name === semantic);
  if (!row?.image || !reader.has(row.image as Guid) || reader.find(row.image as Guid, ["_type"]) !== IMAGE_ASSET_TYPE) return null;
  const blob = reader.blob(row.image as Guid);
  return blob instanceof Painting ? blob.unreadableNodes() : null;
}
/** 一张画的背景给外面看的两样（= 画的包装 Painting.background()）：color = "#rrggbb"，没有颜色 = null；visible = 眼睛。 */
export type PaintBackground = PaintingBackgroundView;
/** 一个定义的一个语义的 image 的背景。和 paintLayers 同样的时候交 null。只读。 */
export function paintBackground(reader: AssetReader, asset: Guid, semantic: string = COLOR_SEMANTIC): PaintBackground | null {
  if (!reader.has(asset)) return null;
  const row = readImageMapping((reader.find(asset, []) as Dict | undefined)?.[IMAGE_MAPPING]).find((x) => x.name === semantic);
  if (!row?.image || !reader.has(row.image as Guid) || reader.find(row.image as Guid, ["_type"]) !== IMAGE_ASSET_TYPE) return null;
  const blob = reader.blob(row.image as Guid);
  return blob instanceof Painting ? blob.background() : null;
}
/** 新建一张画时背景的初值（paint.add_image 写进画里；之后只认画自己的）：白、显示着。物体色当初值 = 第 74 刀。 */
export const NEW_IMAGE_BACKGROUND = Object.freeze({ color: "#ffffff", visible: true });
/** 是不是背景色的写法（"#rrggbb"）。 */
export const isBackgroundColor = (s: string): boolean => /^#[0-9a-fA-F]{6}$/.test(s);
/** 一张画最多几个图层（三维自己定的，住画的包装；paint.add_layer 到了就说 tooManyLayers）。给用户态把「新建图层」灰掉用。 */
export const MAX_LAYERS = PAINTING_MAX_LAYERS;
/** 一张画最上面的那个图层的 id（paint.stroke 没点名时落在这一层）。 */
export const topLayer = (painting: Painting): number => { const all = painting.layers()!; return all[all.length - 1].id; };

/** 这个定义的这个语义的 image 和它的画（能画的那几样都成立；不成立 = 这条命令不做、说一句）。 */
export function imageToPaint(cmd: string, r: AssetReader, guid: Guid, semantic: string): { readonly image: Guid; readonly painting: Painting } {
  meshOf(cmd, r, guid);
  const row = readImageMapping((r.find(guid, []) as Dict | undefined)?.[IMAGE_MAPPING]).find((x) => x.name === semantic);
  if (!row || !row.image) cancel(cmd, "semanticNotPainted", { guid, semantic }, `${guid} has no image for ${JSON.stringify(semantic)} (start painting first)`);
  const image = row.image as Guid;
  return { image, painting: paintingOf(cmd, r, guid, semantic, image) };
}
/** layer 是这张画的一个图层；不是 = 这条命令不做、说 layerNotFound。 */
export function layerOf(cmd: string, painting: Painting, image: Guid, layer: number): PaintLayer {
  const got = painting.layers()!.find((l) => l.id === layer);
  if (!got) cancel(cmd, "layerNotFound", { image, layer }, `image ${image} has no layer ${layer}`);
  return got;
}

const P_GUID = { schema: { kind: "guid" }, doc: "The definition (a mesh)." } as const satisfies Param;
const P_SEMANTIC = { schema: { kind: "string" }, optional: true, doc: `The name of the semantic (an entry of image_mapping). Default: ${COLOR_SEMANTIC}.` } as const satisfies Param;
const P_LAYER = { schema: { kind: "number" }, doc: "The layer: its id as paintLayers / paint.add_layer gave it. An id means something only while this image stays open (undo and redo keep it; saving and reopening, or copying the image, gives new ids)." } as const satisfies Param;
const edit = (ctx: CommandContext, image: Guid, e: { readonly [k: string]: string | number | boolean }): unknown => call(ctx, "document.asset.edit_blob", { asset: image, edit: e });

const ADD_LAYER = defineCommand({
  name: "paint.add_layer",
  doc: "Adds an empty layer to the image of one entry of image_mapping. Layers are composited from the bottom up; a stroke lands in the one layer paint.stroke names. Does nothing and says a line if the entry has no image, the image is not unfolded yet, above is not a layer of the image, or the image already holds as many layers as it can (tooManyLayers). Returns { layer }: the id of the new layer.",
  params: {
    asset: P_GUID,
    semantic: P_SEMANTIC,
    name: { schema: { kind: "string" }, doc: "The name of the new layer (not empty; names need not be unique)." },
    above: { schema: { kind: "number" }, optional: true, doc: "Put the new layer right above this layer. Default: on top of all layers." },
  },
  run(ctx, args) {
    const C = "paint.add_layer", semantic = args.semantic ?? COLOR_SEMANTIC, { image, painting } = imageToPaint(C, ctx.reader, args.asset, semantic);
    if (args.above !== undefined) layerOf(C, painting, image, args.above);
    if (painting.layers()!.length >= PAINTING_MAX_LAYERS) cancel(C, "tooManyLayers", { image, most: PAINTING_MAX_LAYERS }, `image ${image} already has ${PAINTING_MAX_LAYERS} layers`);
    const out = edit(ctx, image, { op: "layer_add", name: args.name, ...(args.above !== undefined ? { above: args.above } : {}) }) as { readonly layer: number };
    return { layer: out.layer };
  },
});

const REMOVE_LAYER = defineCommand({
  name: "paint.remove_layer",
  doc: "Removes one layer of the image of one entry of image_mapping, with what is painted on it. Does nothing and says lastLayer if it is the only layer (an image always has at least one), layerNotFound if it is not a layer of the image.",
  params: { asset: P_GUID, semantic: P_SEMANTIC, layer: P_LAYER },
  run(ctx, args) {
    const C = "paint.remove_layer", semantic = args.semantic ?? COLOR_SEMANTIC, { image, painting } = imageToPaint(C, ctx.reader, args.asset, semantic);
    layerOf(C, painting, image, args.layer);
    if (painting.layers()!.length <= 1) cancel(C, "lastLayer", { image }, `layer ${args.layer} is the only layer of image ${image}`);
    edit(ctx, image, { op: "layer_remove", layer: args.layer });
    return null;
  },
});

const SET_LAYER = defineCommand({
  name: "paint.set_layer",
  doc: "Changes one layer of the image of one entry of image_mapping: its name, whether it is visible, its opacity, its blend mode, its clipping mask, its alpha lock. Only what is given changes. Does nothing and says nothingToSet if none of them is given, layerNotFound if it is not a layer of the image, modeNotRight if mode is not one of the words.",
  params: {
    asset: P_GUID, semantic: P_SEMANTIC, layer: P_LAYER,
    name: { schema: { kind: "string" }, optional: true, doc: "The new name (not empty)." },
    visible: { schema: { kind: "boolean" }, optional: true, doc: "Whether the layer shows in the composited image." },
    opacity: { schema: { kind: "number" }, optional: true, doc: "0 to 1." },
    mode: { schema: { kind: "string" }, optional: true, doc: `How its colors mix with what is below it in the same image (the words of W3C Compositing and Blending; source-over = normal): ${LAYER_BLEND_MODES.join(", ")}.` },
    clipping_mask: { schema: { kind: "boolean" }, optional: true, doc: "true = the layer shows only where the layer it is clipped to has paint: the first one below it that has no clipping mask itself, is visible and is not blank. With no such layer it does not show at all." },
    lock_alpha: { schema: { kind: "boolean" }, optional: true, doc: "true = painting (paint.stroke, paint.fill) recolors what is already on the layer and never changes its alpha, so blank texels stay blank; the eraser still erases. Commands that move or rescale texels, clear or merge do not look at it." },
  },
  run(ctx, args) {
    const C = "paint.set_layer", semantic = args.semantic ?? COLOR_SEMANTIC, { image, painting } = imageToPaint(C, ctx.reader, args.asset, semantic);
    layerOf(C, painting, image, args.layer);
    if ([args.name, args.visible, args.opacity, args.mode, args.clipping_mask, args.lock_alpha].every((x) => x === undefined)) cancel(C, "nothingToSet", { image }, "none of name, visible, opacity, mode, clipping_mask, lock_alpha is given");
    if (args.mode !== undefined && !LAYER_BLEND_MODES.includes(args.mode)) cancel(C, "modeNotRight", { image, mode: args.mode }, `mode is one of ${LAYER_BLEND_MODES.join(", ")}`);
    if (args.opacity !== undefined && !(args.opacity >= 0 && args.opacity <= 1)) cancel(C, "opacityNotRight", { image, opacity: args.opacity }, "opacity is from 0 to 1");
    edit(ctx, image, { op: "layer_set", layer: args.layer, ...(args.name !== undefined ? { name: args.name } : {}), ...(args.visible !== undefined ? { visible: args.visible } : {}), ...(args.opacity !== undefined ? { opacity: args.opacity } : {}), ...(args.mode !== undefined ? { mode: args.mode } : {}),
      ...(args.clipping_mask !== undefined ? { clipping_mask: args.clipping_mask } : {}), ...(args.lock_alpha !== undefined ? { lock_alpha: args.lock_alpha } : {}) });
    return null;
  },
});

const MOVE_LAYER = defineCommand({
  name: "paint.move_layer",
  doc: "Moves one layer of the image of one entry of image_mapping to another place in the order layers are composited in. Does nothing and says layerNotFound if it is not a layer of the image, placeNotRight if to is not a place.",
  params: {
    asset: P_GUID, semantic: P_SEMANTIC, layer: P_LAYER,
    to: { schema: { kind: "number" }, doc: "The place it ends up at, counted from the bottom: 0 = the bottom layer, (number of layers − 1) = the top layer. (In an image that has layer groups: the place among the layers of its own group.)" },
  },
  run(ctx, args) {
    const C = "paint.move_layer", semantic = args.semantic ?? COLOR_SEMANTIC, { image, painting } = imageToPaint(C, ctx.reader, args.asset, semantic);
    layerOf(C, painting, image, args.layer);
    const places = painting.siblingCount(args.layer);
    if (!Number.isInteger(args.to) || args.to < 0 || args.to >= places) cancel(C, "placeNotRight", { image, to: args.to, places }, `to is a whole number from 0 to ${places - 1}`);
    edit(ctx, image, { op: "layer_move", layer: args.layer, to: args.to });
    return null;
  },
});

const DUPLICATE_LAYER = defineCommand({
  name: "paint.duplicate_layer",
  doc: "Puts a copy of one layer of the image of one entry of image_mapping right above it: same pixels, name, visibility, opacity and blend mode. Does nothing and says layerNotFound if it is not a layer of the image, tooManyLayers if the image already holds as many layers as it can. Returns { layer }: the id of the copy.",
  params: { asset: P_GUID, semantic: P_SEMANTIC, layer: P_LAYER },
  run(ctx, args) {
    const C = "paint.duplicate_layer", { image, painting } = imageToPaint(C, ctx.reader, args.asset, args.semantic ?? COLOR_SEMANTIC);
    layerOf(C, painting, image, args.layer);
    if (painting.layers()!.length >= PAINTING_MAX_LAYERS) cancel(C, "tooManyLayers", { image, most: PAINTING_MAX_LAYERS }, `image ${image} already has ${PAINTING_MAX_LAYERS} layers`);
    return { layer: (edit(ctx, image, { op: "layer_duplicate", layer: args.layer }) as { readonly layer: number }).layer };
  },
});

const CLEAR_LAYER = defineCommand({
  name: "paint.clear_layer",
  doc: "Makes every texel of one layer of the image of one entry of image_mapping blank. The layer stays, with its name, visibility, opacity and blend mode. Does nothing and says layerNotFound if it is not a layer of the image, layerBlank if it is blank already.",
  params: { asset: P_GUID, semantic: P_SEMANTIC, layer: P_LAYER },
  run(ctx, args) {
    const C = "paint.clear_layer", { image, painting } = imageToPaint(C, ctx.reader, args.asset, args.semantic ?? COLOR_SEMANTIC);
    layerOf(C, painting, image, args.layer);
    if (painting.layerIsBlank(args.layer)) cancel(C, "layerBlank", { image, layer: args.layer }, `layer ${args.layer} is blank already`);
    edit(ctx, image, { op: "layer_clear", layer: args.layer });
    return null;
  },
});

const MERGE_LAYER_DOWN = defineCommand({
  name: "paint.merge_layer_down",
  doc: "Merges one layer of the image of one entry of image_mapping into the layer right below it. The lower layer stays (its id, name and visibility) with opacity 1 and normal blending; the opacities of both and the blend mode of the upper one go into the pixels. A blank upper layer is just removed and the lower one is left as it is. The background of the image is not merged in. Does nothing and says layerNotFound if it is not a layer of the image, cannotMergeDown with why_not = bottom (no layer below), belowNotLayer (a group or an unreadable node is right below) or belowClipped (the one below has a clipping mask and this one does not). Returns { layer }: the id of the layer that stays.",
  params: { asset: P_GUID, semantic: P_SEMANTIC, layer: P_LAYER },
  run(ctx, args) {
    const C = "paint.merge_layer_down", { image, painting } = imageToPaint(C, ctx.reader, args.asset, args.semantic ?? COLOR_SEMANTIC);
    layerOf(C, painting, image, args.layer);
    const no = painting.mergeDownRefusal(args.layer);
    if (no) cancel(C, "cannotMergeDown", { image, layer: args.layer, why_not: no }, `layer ${args.layer} cannot be merged down: ${no}`);
    return { layer: (edit(ctx, image, { op: "layer_merge_down", layer: args.layer }) as { readonly layer: number }).layer };
  },
});

const MERGE_ALL_TO_NEW_LAYER = defineCommand({
  name: "paint.merge_all_to_new_layer",
  doc: "Composites everything visible in the image of one entry of image_mapping into a new layer on top of all layers (opacity 1, normal blending) and hides the layers it came from; they all stay. The background of the image is not merged in. Does nothing and says tooManyLayers if the image already holds as many layers as it can. Returns { layer }: the id of the new layer.",
  params: { asset: P_GUID, semantic: P_SEMANTIC, name: { schema: { kind: "string" }, doc: "The name of the new layer (not empty; names need not be unique)." } },
  run(ctx, args) {
    const C = "paint.merge_all_to_new_layer", { image, painting } = imageToPaint(C, ctx.reader, args.asset, args.semantic ?? COLOR_SEMANTIC);
    if (painting.layers()!.length >= PAINTING_MAX_LAYERS) cancel(C, "tooManyLayers", { image, most: PAINTING_MAX_LAYERS }, `image ${image} already has ${PAINTING_MAX_LAYERS} layers`);
    return { layer: (edit(ctx, image, { op: "layer_merge_all", name: args.name }) as { readonly layer: number }).layer };
  },
});

const SET_BACKGROUND = defineCommand({
  name: "paint.set_background",
  doc: "Changes the background of the image of one entry of image_mapping: its color, whether it shows. An image is a background (one color and one switch, not pixels) under its layers. Showing with a color = the composited image is opaque (that color wherever nothing is painted); otherwise the composited image keeps its alpha, and the display draws a hole wherever alpha is under one half. Only what is given changes. Does nothing and says nothingToSet if neither is given, colorNotRight if color is not \"#rrggbb\", backgroundHasNoColor if visible is true while the background has no color and none is given (an image saved before backgrounds existed has none).",
  params: {
    asset: P_GUID, semantic: P_SEMANTIC,
    color: { schema: { kind: "string" }, optional: true, doc: 'The color, sRGB, as "#rrggbb".' },
    visible: { schema: { kind: "boolean" }, optional: true, doc: "Whether the background shows." },
  },
  run(ctx, args) {
    const C = "paint.set_background", semantic = args.semantic ?? COLOR_SEMANTIC, { image, painting } = imageToPaint(C, ctx.reader, args.asset, semantic);
    if (args.color === undefined && args.visible === undefined) cancel(C, "nothingToSet", { image }, "neither color nor visible is given");
    if (args.color !== undefined && !isBackgroundColor(args.color)) cancel(C, "colorNotRight", { image, color: args.color }, 'color is "#rrggbb"');
    if (args.visible === true && args.color === undefined && painting.background()!.color === null) cancel(C, "backgroundHasNoColor", { image }, `the background of image ${image} has no color; give color together with visible`);
    edit(ctx, image, { op: "background_set", ...(args.color !== undefined ? { color: args.color } : {}), ...(args.visible !== undefined ? { visible: args.visible } : {}) });
    return null;
  },
});

/** 图层的八条命令，和背景的一条。 */
export const LAYER_COMMANDS = Object.freeze([ADD_LAYER, REMOVE_LAYER, SET_LAYER, MOVE_LAYER, DUPLICATE_LAYER, CLEAR_LAYER, MERGE_LAYER_DOWN, MERGE_ALL_TO_NEW_LAYER, SET_BACKGROUND] as const);
declare module "../api/registry.ts" { interface ApiCommandMap extends CommandMapOf<typeof LAYER_COMMANDS> {} }
