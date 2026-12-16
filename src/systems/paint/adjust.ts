// src/systems/paint/adjust.ts —— 调一个图层的颜色：paint.hue_saturation、paint.color_balance。
// created 2026-12-15 by Claude Opus 5.5（绘制工单 ai-docs/20261209-paint-workorder.md 第 63 刀）。
//
// 这个文件只做转手：照「定义 + 语义 + 图层」找到那张画，查参数的范围，把 API 的参数名换成画画内核滤镜的键名，
//   叫 document.asset.edit_blob 的 filter（画的包装）。怎么算 = 画画内核的 backend/filters（和画画软件的调色同一份），这里没有颜色的算式。
// 参数都是几个数，走 edit 的 JSON，不要 buffers（大块的数才走 buffers，绘制工单第 82 刀）。
// 调的是整个图层：有颜色的 texel 各看自己的旧颜色；空白的和 alpha 不动。每条都是从图层现在的样子调一次，不记「调过多少」。
// 往这里加一种（曲线、渐变映射 = 第 76 刀）= 加一条命令，内核滤镜的 id 放进画的包装的 TEXEL_FILTERS。
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import { defineCommand, type CommandContext, type CommandMapOf } from "../api/registry.ts";
import type { Param } from "../api/parameter-schema.ts";
import { imageToPaint, layerOf } from "./layers.ts";
import { COLOR_SEMANTIC } from "./properties.ts";
import { call, cancel } from "./reads.ts";

/** 饱和度怎么加：linear = 一律按比例；vibrance = 本来就鲜艳的少加。 */
export const SATURATION_METHODS = ["linear", "vibrance"] as const;

const P_GUID = { schema: { kind: "guid" }, doc: "The definition (a mesh)." } as const satisfies Param;
const P_SEMANTIC = { schema: { kind: "string" }, optional: true, doc: `The name of the semantic (an entry of image_mapping). Default: ${COLOR_SEMANTIC}.` } as const satisfies Param;
const P_LAYER = { schema: { kind: "number" }, doc: "The layer to change (its id, as paintLayers / paint.add_layer gave it)." } as const satisfies Param;
const percent = (what: string) => ({ schema: { kind: "number" }, optional: true, doc: `${what} -100 to 100. Default: 0 (no change).` }) as const satisfies Param;
const tone = (what: string) => ({ schema: { kind: "tuple", of: [{ kind: "number" }, { kind: "number" }, { kind: "number" }] }, optional: true, doc: `${what}: [cyan to red, magenta to green, yellow to blue], each -100 to 100. Default: [0, 0, 0] (no change).` }) as const satisfies Param;
const SAME = "Texels that are blank stay blank and no alpha changes. Does nothing and says a line if the entry has no image, the image is not unfolded yet, layer is not a layer of the image, or a number is out of range. Returns { texels: how many texels changed }.";

/** v 在 −most 到 most 之间；不是 = 这条命令不做。 */
function inRange(cmd: string, name: string, v: number, most: number): number {
  if (!(v >= -most && v <= most)) cancel(cmd, "amountNotRight", { name, value: v, most }, `${name} is from ${-most} to ${most}`);
  return v;
}
function filterLayer(ctx: CommandContext, cmd: string, args: { readonly asset: Guid; readonly semantic?: string; readonly layer: number }, filter: string, params: Readonly<Record<string, number | string>>): { texels: number } {
  const { image, painting } = imageToPaint(cmd, ctx.reader, args.asset, args.semantic ?? COLOR_SEMANTIC);
  layerOf(cmd, painting, image, args.layer);
  const out = call(ctx, "document.asset.edit_blob", { asset: image, edit: { op: "filter", layer: args.layer, filter, params } }) as unknown as { readonly texels: number };
  return { texels: out.texels };
}

const HUE_SATURATION = defineCommand({
  name: "paint.hue_saturation",
  doc: `Changes the hue, saturation, brightness and contrast of one layer of the image of one entry of image_mapping. ${SAME}`,
  params: {
    asset: P_GUID, semantic: P_SEMANTIC, layer: P_LAYER,
    hue: { schema: { kind: "number" }, optional: true, doc: "How far the hue turns, in whole degrees, -180 to 180. Default: 0 (no change)." },
    saturation: percent("Saturation; -100 = gray."),
    brightness: percent("Brightness; -100 = black."),
    contrast: percent("Contrast around middle gray; -100 = all middle gray."),
    saturation_method: { schema: { kind: "string" }, optional: true, doc: "linear (every texel by the same factor) or vibrance (texels that are already saturated change less). Default: linear." },
  },
  run(ctx, args) {
    const C = "paint.hue_saturation", method = args.saturation_method ?? "linear", hue = args.hue ?? 0;
    if (!(SATURATION_METHODS as readonly string[]).includes(method)) cancel(C, "saturationMethodNotRight", { method }, `saturation_method is ${SATURATION_METHODS.join(" or ")}`);
    if (!Number.isInteger(hue)) cancel(C, "amountNotRight", { name: "hue", value: hue, most: 180 }, "hue is a whole number of degrees");
    return filterLayer(ctx, C, args, "hsb", {
      hue: inRange(C, "hue", hue, 180), saturation: inRange(C, "saturation", args.saturation ?? 0, 100),
      brightness: inRange(C, "brightness", args.brightness ?? 0, 100), contrast: inRange(C, "contrast", args.contrast ?? 0, 100), satMode: method,
    });
  },
});

const COLOR_BALANCE = defineCommand({
  name: "paint.color_balance",
  doc: `Shifts the color of the dark, middle and light parts of one layer of the image of one entry of image_mapping, each on its own. ${SAME}`,
  params: {
    asset: P_GUID, semantic: P_SEMANTIC, layer: P_LAYER,
    shadows: tone("The dark parts"), midtones: tone("The middle parts"), highlights: tone("The light parts"),
  },
  run(ctx, args) {
    const C = "paint.color_balance", params: Record<string, number> = {};
    for (const [name, key] of [["shadows", "sh"], ["midtones", "m"], ["highlights", "hi"]] as const) {
      const v = args[name] ?? [0, 0, 0];
      (["R", "G", "B"] as const).forEach((axis, i) => { params[key + axis] = inRange(C, name, v[i], 100); });
    }
    return filterLayer(ctx, C, args, "colorBalance", params);
  },
});

export const ADJUST_COMMANDS = Object.freeze([HUE_SATURATION, COLOR_BALANCE] as const);
declare module "../api/registry.ts" { interface ApiCommandMap extends CommandMapOf<typeof ADJUST_COMMANDS> {} }
