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
//   给用户态灰掉用的读法 paintLayerState。能不能合是画画的规矩，经画的底座问，这里不另写。
// 第 90 刀（2026-12-17，Claude Opus 5.5）加的：paint.set_layer 多可以省的 clipping_mask（剪贴蒙版）、lock_alpha（锁定不透明度）。
//   锁只管往图层上画的（paint.stroke、paint.fill）；搬 texel、改分辨率、清空、合并不看锁、不看眼睛（对整张画做的几何搬运，定义在画画内核的 warp-by-regions.ts）。
// 图层组（层次控件工单第 5 刀，2026-12-17，Claude Opus 5.5）：paint.add_group、paint.ungroup、paint.merge_group、paint.move_into_group、paint.move_out_of_group；
//   paint.remove_layer、paint.set_layer、paint.move_layer、paint.duplicate_layer、paint.add_layer 的 above 也收组的 id。读法 paintLayerTree（整棵树）、paintLayerPath（从最外面的组走到它）。
//   paintLayers 照旧只交图层（压平的），往图层上画的命令只收图层（给的是组 = 不做、说 layerIsGroup）。规矩全是画画的，经画的底座问。
//
// 背景（绘制工单第 61 刀，2026-12-15，Claude Fable 5.2）：一张画 = 一个不是像素的背景（一个颜色、一个眼睛）+ 图层；背景住画里（画画内核，进文件、进撤销）。
//   读法 paintBackground、命令 paint.set_background 也只做转手。背景色只认画自己的（user 12-15：「以画为准，单一真相，三维不写额外的逻辑」）：
//   三维只在新建一张画的时候写初值（NEW_IMAGE_BACKGROUND，paint.add_image 用；face 到了另一个定义新建的那一张 = 抄源那一张的），之后不另存、不另传底色。
//   眼睛开着而且有颜色 = 合成好的图不透明；不然 = 没画的地方 alpha 是 0，显示把 alpha 不到一半的地方画成洞（渲染引擎的 face-base.ts）。
//   这之前存的画没有背景 = 不显示、没有颜色：人自己点开眼睛（user 12-15：「接受」），这里不替人补。
import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { defineCommand, type CommandContext, type CommandMapOf } from "../api/registry.ts";
import type { Param } from "../api/parameter-schema.ts";
import { PAINTING_BLEND_MODES, PAINTING_GROUP_BLEND_MODES, PAINTING_MAX_LAYERS, Painting, type MergeDownRefusal, type PaintingBackgroundView, type PaintingLayer, type PaintingNode, type PaintingUnreadableNode } from "../../paint-blob/painting.ts";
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
/** 图层树的一个节点（= 画的底座 Painting.tree() 的一个节点）：有 children = 图层组。 */
export type PaintLayerNode = PaintingNode;
/** 一个定义的一个语义的 image 的图层树，最外面一级从最底下到最上面。和 paintLayers 同样的时候交 null。只读。 */
export function paintLayerTree(reader: AssetReader, asset: Guid, semantic: string = COLOR_SEMANTIC): readonly PaintLayerNode[] | null { return readPainting(reader, asset, semantic)?.tree() ?? null; }
/** 树里从最外面走到中的那一个：几个组，最后是它自己；没有 = null。 */
export function layerPath(tree: readonly PaintLayerNode[], is: (n: PaintLayerNode) => boolean): readonly PaintLayerNode[] | null {
  for (const n of tree) { if (is(n)) return [n]; const inside = n.children && layerPath(n.children, is); if (inside) return [n, ...inside]; }
  return null;
}
/** 一个图层（或者组）在图层树里的那条路：它外面的组（最外面的在前），最后是它自己。没有这一个 = null。只读。 */
export function paintLayerPath(reader: AssetReader, asset: Guid, semantic: string, layer: number): readonly PaintLayerNode[] | null {
  const tree = paintLayerTree(reader, asset, semantic);
  return tree && layerPath(tree, (n) => n.id === layer);
}
/** 一个节点里有几个图层（图层自己 = 1；组 = 里面的，组不算）。 */
export const layerCount = (n: PaintLayerNode): number => (n.children ? n.children.reduce((c, x) => c + layerCount(x), 0) : 1);
/** 图层能用的混合模式，照画画软件的先后（"source-over" = 正常）；paintLayers 的 mode、paint.set_layer 的 mode 都是这里的词。 */
export const LAYER_BLEND_MODES = PAINTING_BLEND_MODES;
/** 图层组能用的：多一个 "pass-through"（穿透：里面的图层直接和组下面的混）。 */
export const GROUP_BLEND_MODES = PAINTING_GROUP_BLEND_MODES;
/** 一个图层是不是空白的、能不能向下合并（能 = null）。没有这个图层 = null。只读。 */
export function paintLayerState(reader: AssetReader, asset: Guid, semantic: string, layer: number): { readonly blank: boolean; readonly mergeDown: MergeDownRefusal | null } | null {
  const p = readPainting(reader, asset, semantic);
  return p?.layers()!.some((l) => l.id === layer) ? { blank: p.layerIsBlank(layer), mergeDown: p.mergeDownRefusal(layer) } : null;
}
/** 图层栈里这一版的画画内核读不了的一个节点（= 画的包装 Painting.unreadableNodes() 的一行）：不是图层，命令不认它；group、at = 在哪个组里、那一级里排在它下面的有几个。 */
export type PaintUnreadableNode = PaintingUnreadableNode;
/** 一个定义的一个语义的 image 的参考层（paint.flood_fill 照它判颜色）的 id；没有、和 paintLayers 交 null 的时候 = null。只读（绘制工单第 94 刀）。 */
export function paintReferenceLayer(reader: AssetReader, asset: Guid, semantic: string = COLOR_SEMANTIC): number | null { return readPainting(reader, asset, semantic)?.referenceLayer() ?? null; }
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
  if (!got && pathIn(painting, layer)) cancel(cmd, "layerIsGroup", { image, layer }, `${layer} is a layer group of image ${image}, not a layer`);
  if (!got) cancel(cmd, "layerNotFound", { image, layer }, `image ${image} has no layer ${layer}`);
  return got;
}

const pathIn = (painting: Painting, id: number): readonly PaintLayerNode[] | null => layerPath(painting.tree()!, (n) => n.id === id);
/** layer 是这张画的一个图层或者图层组；不是 = 这条命令不做、说 layerNotFound。交回它那条路（最后是它自己）。 */
function nodeOf(cmd: string, painting: Painting, image: Guid, layer: number): readonly PaintLayerNode[] {
  const path = pathIn(painting, layer);
  if (!path) cancel(cmd, "layerNotFound", { image, layer }, `image ${image} has no layer or layer group ${layer}`);
  return path;
}
/** group 是这张画的一个图层组；不是 = 不做、说 groupNotFound。 */
function groupOf(cmd: string, painting: Painting, image: Guid, group: number): PaintLayerNode {
  const got = pathIn(painting, group)?.at(-1);
  if (!got?.children) cancel(cmd, "groupNotFound", { image, group }, `image ${image} has no layer group ${group}`);
  return got;
}
/** 再多 more 个图层就超了 = 不做、说 tooManyLayers。 */
function roomFor(cmd: string, painting: Painting, image: Guid, more: number): void {
  if (painting.layers()!.length + more > PAINTING_MAX_LAYERS) cancel(cmd, "tooManyLayers", { image, most: PAINTING_MAX_LAYERS }, `image ${image} can hold ${PAINTING_MAX_LAYERS} layers at most`);
}
/** 组放不进自己和自己里面 = 不做、说 groupInsideItself。 */
function notInside(cmd: string, image: Guid, node: PaintLayerNode, group: number): void {
  if (layerPath([node], (n) => n.id === group)) cancel(cmd, "groupInsideItself", { image, layer: node.id, group }, `layer group ${node.id} cannot go into itself`);
}

const P_GUID = { schema: { kind: "guid" }, doc: "The definition (a mesh)." } as const satisfies Param;
const P_SEMANTIC = { schema: { kind: "string" }, optional: true, doc: `The name of the semantic (an entry of image_mapping). Default: ${COLOR_SEMANTIC}.` } as const satisfies Param;
const P_LAYER = { schema: { kind: "number" }, doc: "The layer: its id as paintLayers / paint.add_layer gave it. An id means something only while this image stays open (undo and redo keep it; saving and reopening, or copying the image, gives new ids)." } as const satisfies Param;
const P_NODE = { schema: { kind: "number" }, doc: "The layer or the layer group: its id as paintLayerTree / paint.add_layer / paint.add_group gave it. An id means something only while this image stays open." } as const satisfies Param;
const P_GROUP = { schema: { kind: "number" }, doc: "The layer group: its id as paintLayerTree / paint.add_group gave it. An id means something only while this image stays open." } as const satisfies Param;
const edit = (ctx: CommandContext, image: Guid, e: { readonly [k: string]: string | number | boolean | null }): unknown => call(ctx, "document.asset.edit_blob", { asset: image, edit: e });

const ADD_LAYER = defineCommand({
  name: "paint.add_layer",
  doc: "Adds a layer to the image of one entry of image_mapping: empty, or (pixels and rect given) with these pixels. Layers are composited from the bottom up; a stroke lands in the one layer paint.stroke names. Does nothing and says a line if the entry has no image, the image is not unfolded yet, above is not a layer of the image, the image already holds as many layers as it can (tooManyLayers), only one of pixels and rect is given (pixelsNeedRect), rect is not inside the image (rectOutsideImage) or pixels is not 4 × w × h numbers (pixelsNotRect). Returns { layer }: the id of the new layer.",
  params: {
    asset: P_GUID,
    semantic: P_SEMANTIC,
    name: { schema: { kind: "string" }, doc: "The name of the new layer (not empty; names need not be unique)." },
    above: { schema: { kind: "number" }, optional: true, doc: "Put the new layer right above this layer or layer group, in the group that one is in. Default: on top of all layers." },
    pixels: { schema: { kind: "numbers", of: "u8" }, optional: true, doc: "What is on the new layer: a decoded bitmap, not a PNG or JPEG file (decoding is the caller's). RGBA row by row, straight (not premultiplied) alpha, 4 × rect.w × rect.h numbers from 0 to 255; a Uint8ClampedArray or Uint8Array goes in as it is. Outside rect the layer is blank. Goes with rect." },
    rect: { schema: { kind: "record", fields: { x: { schema: { kind: "number" } }, y: { schema: { kind: "number" } }, w: { schema: { kind: "number" } }, h: { schema: { kind: "number" } } } }, optional: true, doc: "Where pixels goes, in texels of the image: x, y = its top left corner (0, 0 = the top left of the image), w, h = its size. Whole numbers, w and h at least 1, all inside the image; nothing is cropped for you. Goes with pixels." },
  },
  run(ctx, args) {
    const C = "paint.add_layer", semantic = args.semantic ?? COLOR_SEMANTIC, { image, painting } = imageToPaint(C, ctx.reader, args.asset, semantic);
    if (args.above !== undefined) nodeOf(C, painting, image, args.above);
    if ((args.pixels === undefined) !== (args.rect === undefined)) cancel(C, "pixelsNeedRect", { image }, "pixels and rect go together: give both or neither");
    let pixels: Uint8ClampedArray | Uint8Array | null = null;
    if (args.pixels !== undefined && args.rect !== undefined) {
      const { x, y, w, h } = args.rect, size = painting.size()!;
      if (![x, y, w, h].every((v) => Number.isInteger(v) && v >= 0) || w === 0 || h === 0 || x + w > size.width || y + h > size.height) cancel(C, "rectOutsideImage", { image, x, y, w, h, width: size.width, height: size.height }, `rect is whole numbers, w and h at least 1, inside the ${size.width} × ${size.height} image`);
      if (args.pixels.length !== 4 * w * h) cancel(C, "pixelsNotRect", { image, numbers: args.pixels.length, want: 4 * w * h }, `pixels has ${args.pixels.length} numbers; a ${w} × ${h} rect takes ${4 * w * h} (RGBA)`);
      const p = args.pixels;
      pixels = p instanceof Uint8ClampedArray || p instanceof Uint8Array ? p : Uint8ClampedArray.from(p as ArrayLike<number>);
    }
    roomFor(C, painting, image, 1);
    const e = { op: "layer_add", name: args.name, ...(args.above !== undefined ? { above: args.above } : {}) };
    const out = (pixels ? call(ctx, "document.asset.edit_blob", { asset: image, edit: { ...e, rect: { ...args.rect! } }, buffers: { pixels } }) : edit(ctx, image, e)) as { readonly layer: number };
    return { layer: out.layer };
  },
});

const REMOVE_LAYER = defineCommand({
  name: "paint.remove_layer",
  doc: "Removes one layer of the image of one entry of image_mapping, with what is painted on it; or one layer group, with everything in it (if no layer is left, the image gets one blank layer). Does nothing and says lastLayer if it is the only layer (an image always has at least one), layerNotFound if it is not a layer or a group of the image.",
  params: { asset: P_GUID, semantic: P_SEMANTIC, layer: P_NODE },
  run(ctx, args) {
    const C = "paint.remove_layer", semantic = args.semantic ?? COLOR_SEMANTIC, { image, painting } = imageToPaint(C, ctx.reader, args.asset, semantic);
    const node = nodeOf(C, painting, image, args.layer).at(-1)!;
    if (!node.children && painting.layers()!.length <= 1) cancel(C, "lastLayer", { image }, `layer ${args.layer} is the only layer of image ${image}`);
    edit(ctx, image, { op: "layer_remove", layer: args.layer });
    return null;
  },
});

const SET_LAYER = defineCommand({
  name: "paint.set_layer",
  doc: "Changes one layer or one layer group of the image of one entry of image_mapping: its name, whether it is visible, its opacity, its blend mode, its clipping mask, its alpha lock. Only what is given changes. Does nothing and says nothingToSet if none of them is given, layerNotFound if it is not a layer or a group of the image, modeNotRight if mode is not one of the words, groupHasNoAlphaLock if lock_alpha is given for a group.",
  params: {
    asset: P_GUID, semantic: P_SEMANTIC, layer: P_NODE,
    name: { schema: { kind: "string" }, optional: true, doc: "The new name (not empty)." },
    visible: { schema: { kind: "boolean" }, optional: true, doc: "Whether the layer shows in the composited image." },
    opacity: { schema: { kind: "number" }, optional: true, doc: "0 to 1." },
    mode: { schema: { kind: "string" }, optional: true, doc: `How its colors mix with what is below it in the same image (the words of W3C Compositing and Blending; source-over = normal): ${LAYER_BLEND_MODES.join(", ")}. A layer group also takes pass-through: what is in it mixes directly with what is below the group.` },
    clipping_mask: { schema: { kind: "boolean" }, optional: true, doc: "true = the layer shows only where the layer it is clipped to has paint: the first one below it that has no clipping mask itself, is visible and is not blank. With no such layer it does not show at all." },
    lock_alpha: { schema: { kind: "boolean" }, optional: true, doc: "true = painting (paint.stroke, paint.fill) recolors what is already on the layer and never changes its alpha, so blank texels stay blank; the eraser still erases. Commands that move or rescale texels, clear or merge do not look at it." },
  },
  run(ctx, args) {
    const C = "paint.set_layer", semantic = args.semantic ?? COLOR_SEMANTIC, { image, painting } = imageToPaint(C, ctx.reader, args.asset, semantic);
    const modes = nodeOf(C, painting, image, args.layer).at(-1)!.children ? GROUP_BLEND_MODES : LAYER_BLEND_MODES;
    if ([args.name, args.visible, args.opacity, args.mode, args.clipping_mask, args.lock_alpha].every((x) => x === undefined)) cancel(C, "nothingToSet", { image }, "none of name, visible, opacity, mode, clipping_mask, lock_alpha is given");
    if (args.mode !== undefined && !modes.includes(args.mode)) cancel(C, "modeNotRight", { image, mode: args.mode }, `mode is one of ${modes.join(", ")}`);
    if (args.lock_alpha !== undefined && modes === GROUP_BLEND_MODES) cancel(C, "groupHasNoAlphaLock", { image, layer: args.layer }, "a layer group has no lock_alpha");
    if (args.opacity !== undefined && !(args.opacity >= 0 && args.opacity <= 1)) cancel(C, "opacityNotRight", { image, opacity: args.opacity }, "opacity is from 0 to 1");
    edit(ctx, image, { op: "layer_set", layer: args.layer, ...(args.name !== undefined ? { name: args.name } : {}), ...(args.visible !== undefined ? { visible: args.visible } : {}), ...(args.opacity !== undefined ? { opacity: args.opacity } : {}), ...(args.mode !== undefined ? { mode: args.mode } : {}),
      ...(args.clipping_mask !== undefined ? { clipping_mask: args.clipping_mask } : {}), ...(args.lock_alpha !== undefined ? { lock_alpha: args.lock_alpha } : {}) });
    return null;
  },
});

const SET_REFERENCE_LAYER = defineCommand({
  name: "paint.set_reference_layer",
  doc: "Says which layer of the image of one entry of image_mapping is its reference layer: paint.flood_fill reads colors there instead of in the layer it fills, so lines on one layer bound what is filled on another. An image has at most one. It is saved with the image and does not change how the image looks. Does nothing and says layerNotFound if it is not a layer of the image.",
  params: { asset: P_GUID, semantic: P_SEMANTIC, layer: { schema: { kind: "number" }, optional: true, doc: "The layer (its id, as paintLayers / paint.add_layer gave it). Not given = no reference layer." } },
  run(ctx, args) {
    const C = "paint.set_reference_layer", { image, painting } = imageToPaint(C, ctx.reader, args.asset, args.semantic ?? COLOR_SEMANTIC);
    edit(ctx, image, { op: "layer_reference", layer: args.layer === undefined ? null : layerOf(C, painting, image, args.layer).id });
    return null;
  },
});

const MOVE_LAYER = defineCommand({
  name: "paint.move_layer",
  doc: "Moves one layer or one layer group of the image of one entry of image_mapping to another place in the order layers are composited in: within the group it is in (or the outermost level), into another group, or out to the outermost level. Does nothing and says layerNotFound if it is not a layer or a group of the image, groupNotFound if into_group is not a group of the image, groupInsideItself if a group would go into itself, placeNotRight if to is not a place.",
  params: {
    asset: P_GUID, semantic: P_SEMANTIC, layer: P_NODE,
    to: { schema: { kind: "number" }, doc: "The place it ends up at among its siblings, counted from the bottom: 0 = the bottom, (number of siblings, itself included, − 1) = the top." },
    into_group: { schema: { kind: "number" }, optional: true, doc: "Put it into this layer group. Default: it stays in the group it is in." },
    to_outermost: { schema: { kind: "boolean" }, optional: true, doc: "true = put it on the outermost level, in no group. Not together with into_group." },
  },
  run(ctx, args) {
    const C = "paint.move_layer", semantic = args.semantic ?? COLOR_SEMANTIC, { image, painting } = imageToPaint(C, ctx.reader, args.asset, semantic);
    const path = nodeOf(C, painting, image, args.layer), node = path.at(-1)!, here = path.at(-2);
    if (args.into_group !== undefined && args.to_outermost) cancel(C, "badArgs", { image }, "into_group and to_outermost are not given together");
    const group = args.to_outermost ? undefined : args.into_group === undefined ? here : groupOf(C, painting, image, args.into_group);
    if (group && group !== here) notInside(C, image, node, group.id);
    const level = group ? group.children! : painting.tree()!, places = level.filter((n) => n.id !== node.id).length + 1;
    if (!Number.isInteger(args.to) || args.to < 0 || args.to >= places) cancel(C, "placeNotRight", { image, to: args.to, places }, `to is a whole number from 0 to ${places - 1}`);
    edit(ctx, image, { op: "layer_move", layer: args.layer, to: args.to, ...(group?.id === here?.id ? {} : { into: group?.id ?? null }) });
    return null;
  },
});

const ADD_GROUP = defineCommand({
  name: "paint.add_group",
  doc: "Adds an empty layer group to the image of one entry of image_mapping (opacity 1, normal blending). What is in a group is composited together first, then mixed with what is below the group. Does nothing and says layerNotFound if above is not a layer or a group of the image. Returns { layer }: the id of the group.",
  params: {
    asset: P_GUID, semantic: P_SEMANTIC,
    name: { schema: { kind: "string" }, doc: "The name of the new group (not empty; names need not be unique)." },
    above: { schema: { kind: "number" }, optional: true, doc: "Put the new group right above this layer or layer group, in the group that one is in. Default: on top of all layers." },
  },
  run(ctx, args) {
    const C = "paint.add_group", { image, painting } = imageToPaint(C, ctx.reader, args.asset, args.semantic ?? COLOR_SEMANTIC);
    if (args.above !== undefined) nodeOf(C, painting, image, args.above);
    return { layer: (edit(ctx, image, { op: "group_add", name: args.name, ...(args.above !== undefined ? { above: args.above } : {}) }) as { readonly layer: number }).layer };
  },
});

const UNGROUP = defineCommand({
  name: "paint.ungroup",
  doc: "Takes one layer group of the image of one entry of image_mapping apart: what is in it moves to where the group was, in the same order, and the group is gone, with its opacity, blend mode, visibility and clipping mask. Does nothing and says groupNotFound if it is not a layer group of the image.",
  params: { asset: P_GUID, semantic: P_SEMANTIC, group: P_GROUP },
  run(ctx, args) {
    const C = "paint.ungroup", { image, painting } = imageToPaint(C, ctx.reader, args.asset, args.semantic ?? COLOR_SEMANTIC);
    groupOf(C, painting, image, args.group);
    edit(ctx, image, { op: "group_ungroup", group: args.group });
    return null;
  },
});

const MERGE_GROUP = defineCommand({
  name: "paint.merge_group",
  doc: "Composites one layer group of the image of one entry of image_mapping into one layer that takes its place, its name and its settings (pass-through becomes normal); the group and the layers in it are gone. The image looks the same as with the group blended as normal. Does nothing and says groupNotFound if it is not a layer group of the image, tooManyLayers if the group holds no layer and the image already holds as many layers as it can. Returns { layer }: the id of the new layer.",
  params: { asset: P_GUID, semantic: P_SEMANTIC, group: P_GROUP },
  run(ctx, args) {
    const C = "paint.merge_group", { image, painting } = imageToPaint(C, ctx.reader, args.asset, args.semantic ?? COLOR_SEMANTIC);
    roomFor(C, painting, image, 1 - layerCount(groupOf(C, painting, image, args.group)));
    return { layer: (edit(ctx, image, { op: "group_merge", group: args.group }) as { readonly layer: number }).layer };
  },
});

const MOVE_INTO_GROUP = defineCommand({
  name: "paint.move_into_group",
  doc: "Moves one layer or one layer group of the image of one entry of image_mapping into a layer group, keeping what is above what: coming from below the group it lands at the bottom of the group, coming from above it lands on top. To choose the place, use paint.move_layer. Does nothing and says layerNotFound, groupNotFound, or groupInsideItself if a group would go into itself.",
  params: { asset: P_GUID, semantic: P_SEMANTIC, layer: P_NODE, group: P_GROUP },
  run(ctx, args) {
    const C = "paint.move_into_group", { image, painting } = imageToPaint(C, ctx.reader, args.asset, args.semantic ?? COLOR_SEMANTIC);
    const node = nodeOf(C, painting, image, args.layer).at(-1)!;
    groupOf(C, painting, image, args.group); notInside(C, image, node, args.group);
    edit(ctx, image, { op: "group_move_in", layer: args.layer, group: args.group });
    return null;
  },
});

const MOVE_OUT_OF_GROUP = defineCommand({
  name: "paint.move_out_of_group",
  doc: "Moves one layer or one layer group of the image of one entry of image_mapping out of the layer group it is in, next to that group: right below it if it was at the bottom of the group, right above it otherwise. Does nothing and says layerNotFound if it is not a layer or a group of the image, notInGroup if it is in no group.",
  params: { asset: P_GUID, semantic: P_SEMANTIC, layer: P_NODE },
  run(ctx, args) {
    const C = "paint.move_out_of_group", { image, painting } = imageToPaint(C, ctx.reader, args.asset, args.semantic ?? COLOR_SEMANTIC);
    if (nodeOf(C, painting, image, args.layer).length < 2) cancel(C, "notInGroup", { image, layer: args.layer }, `${args.layer} is in no layer group`);
    edit(ctx, image, { op: "group_move_out", layer: args.layer });
    return null;
  },
});

const DUPLICATE_LAYER = defineCommand({
  name: "paint.duplicate_layer",
  doc: "Puts a copy of one layer, or of one layer group with everything in it, of the image of one entry of image_mapping right above it: same pixels, name, visibility, opacity and blend mode. Does nothing and says layerNotFound if it is not a layer or a group of the image, tooManyLayers if the image already holds as many layers as it can. Returns { layer }: the id of the copy.",
  params: { asset: P_GUID, semantic: P_SEMANTIC, layer: P_NODE },
  run(ctx, args) {
    const C = "paint.duplicate_layer", { image, painting } = imageToPaint(C, ctx.reader, args.asset, args.semantic ?? COLOR_SEMANTIC);
    roomFor(C, painting, image, layerCount(nodeOf(C, painting, image, args.layer).at(-1)!));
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
  doc: "Merges one layer of the image of one entry of image_mapping into the layer right below it. The lower layer stays (its id, name and visibility) with opacity 1 and normal blending; the opacities of both and the blend mode of the upper one go into the pixels. The background of the image is not merged in. Does nothing and says layerNotFound if it is not a layer of the image, cannotMergeDown with why_not = bottom (no layer below), belowNotLayer (a group or an unreadable node is right below), belowClipped (the one below has a clipping mask and this one does not) or blank (this layer is blank: there is nothing to merge). Returns { layer }: the id of the layer that stays.",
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
    roomFor(C, painting, image, 1);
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

/** 图层的八条命令、图层组的五条，和背景的一条。 */
export const LAYER_COMMANDS = Object.freeze([ADD_LAYER, REMOVE_LAYER, SET_LAYER, SET_REFERENCE_LAYER, MOVE_LAYER, DUPLICATE_LAYER, CLEAR_LAYER, MERGE_LAYER_DOWN, MERGE_ALL_TO_NEW_LAYER, ADD_GROUP, UNGROUP, MERGE_GROUP, MOVE_INTO_GROUP, MOVE_OUT_OF_GROUP, SET_BACKGROUND] as const);
declare module "../api/registry.ts" { interface ApiCommandMap extends CommandMapOf<typeof LAYER_COMMANDS> {} }
