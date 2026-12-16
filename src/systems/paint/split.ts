// src/systems/paint/split.ts —— 把一个图层按颜色拆成几个：paint.split_layer_by_color，和它的读法 paintLayerColors。
// created 2026-12-15 by Claude Opus 5.5（绘制工单 ai-docs/20261209-paint-workorder.md 第 64 刀）。
//
// 这个文件只做转手：照「定义 + 语义 + 图层」找到那张画，查参数，叫 document.asset.edit_blob 的 layer_split（画的包装）。
//   怎么挑代表色、每个 texel 归哪一种 = 画画内核的 color-cluster（和画画软件的「按颜色拆分图层」同一份），这里没有颜色的算式。
// 拆成哪几种颜色、各叫什么由叫的人给，命令自己不挑：同一条命令重跑一遍结果一样，脚本也可以拆成自己指定的几种颜色。
//   要一个建议 = 先问 paintLayerColors（弹窗就是这样：挑几种、给人看色块和占比，再拆）。给颜色起名要色表，色表住用户态，系统层不起名。
import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { Painting, PAINTING_MAX_LAYERS, type PaintingLayerColor, type PaintingSplitLayer } from "../../paint-blob/painting.ts";
import { defineCommand, type CommandMapOf } from "../api/registry.ts";
import { imageToPaint, isBackgroundColor as isHexColor, layerOf, paintLayers } from "./layers.ts";
import { COLOR_SEMANTIC, IMAGE_MAPPING, readImageMapping } from "./properties.ts";
import { call, cancel, type Dict } from "./reads.ts";

/** 一个图层里的一种代表色：color = "#rrggbb"，texels = 归它的 texel 有几个。 */
export type PaintLayerColor = PaintingLayerColor;
/** 一个图层里最有代表的几种颜色（最多 count 种），占的 texel 多的在前；空的图层 = 空。这个语义没有能读的画、没有这个图层 = null。只读。 */
export function paintLayerColors(reader: AssetReader, asset: Guid, semantic: string, layer: number, count: number): readonly PaintLayerColor[] | null {
  if (!paintLayers(reader, asset, semantic)?.some((l) => l.id === layer)) return null;
  const row = readImageMapping((reader.find(asset, []) as Dict)[IMAGE_MAPPING]).find((x) => x.name === semantic)!;
  return (reader.blob(row.image as Guid) as Painting).layerColors(layer, count);
}

const SPLIT_LAYER = defineCommand({
  name: "paint.split_layer_by_color",
  doc: "Splits one layer of the image of one entry of image_mapping into one layer per color: the layer is replaced, in its place, by new layers (bottom to top in the order given) that keep its visibility, opacity and blend mode. Every texel that is not blank goes unchanged, whole, to the color nearest to it (distance between the three sRGB numbers), so the new layers together look exactly like the old one. A color no texel is nearest to makes no layer. Does nothing and says a line if the entry has no image, the image is not unfolded yet, layer is not a layer of the image (layerNotFound), a color is not \"#rrggbb\" (colorNotRight), the image could not hold that many layers (tooManyLayers), or fewer than two of the colors get any texel (nothingToSplit). Returns { layers: [{ part: which of the given ones, layer: the id of the new layer, texels }] }, bottom to top.",
  params: {
    asset: { schema: { kind: "guid" }, doc: "The definition (a mesh)." },
    semantic: { schema: { kind: "string" }, optional: true, doc: `The name of the semantic (an entry of image_mapping). Default: ${COLOR_SEMANTIC}.` },
    layer: { schema: { kind: "number" }, doc: "The layer to split (its id, as paintLayers / paint.add_layer gave it). It is gone afterwards." },
    parts: { schema: { kind: "list", of: { kind: "record", fields: {
      color: { schema: { kind: "string" }, doc: 'The color, sRGB, as "#rrggbb".' },
      name: { schema: { kind: "string" }, doc: "The name of the new layer." },
    } } }, doc: "The colors to split into, bottom layer first." },
  },
  run(ctx, args) {
    const C = "paint.split_layer_by_color", { image, painting } = imageToPaint(C, ctx.reader, args.asset, args.semantic ?? COLOR_SEMANTIC);
    layerOf(C, painting, image, args.layer);
    for (const p of args.parts) if (!isHexColor(p.color)) cancel(C, "colorNotRight", { image, color: p.color }, 'color is "#rrggbb"');
    if (args.parts.length < 2) cancel(C, "nothingToSplit", { image, layer: args.layer }, "give at least two colors");
    if (painting.layers()!.length - 1 + args.parts.length > PAINTING_MAX_LAYERS) cancel(C, "tooManyLayers", { image, most: PAINTING_MAX_LAYERS }, `image ${image} cannot hold ${args.parts.length - 1} more layers (at most ${PAINTING_MAX_LAYERS})`);
    const out = call(ctx, "document.asset.edit_blob", { asset: image, edit: { op: "layer_split", layer: args.layer, parts: args.parts.map((p) => ({ color: p.color, name: p.name })) } }) as unknown as { readonly layers: readonly PaintingSplitLayer[] };
    if (!out.layers.length) cancel(C, "nothingToSplit", { image, layer: args.layer }, `fewer than two of the colors get any texel of layer ${args.layer}`);
    return { layers: out.layers.map((l) => ({ part: l.part, layer: l.layer, texels: l.texels })) };
  },
});

export const SPLIT_COMMANDS = Object.freeze([SPLIT_LAYER] as const);
declare module "../api/registry.ts" { interface ApiCommandMap extends CommandMapOf<typeof SPLIT_COMMANDS> {} }
