// src/systems/paint/adjust.ts —— 调一个图层的颜色：paint.hue_saturation、paint.color_balance、paint.curves、paint.gradient_map。
// created 2026-12-15 by Claude Opus 5.5（绘制工单 ai-docs/20261209-paint-workorder.md 第 63 刀）。
//
// 这个文件只做转手：照「定义 + 语义 + 图层」找到那张画，查参数的范围，把 API 的参数名换成画画内核滤镜的键名，
//   叫 document.asset.edit_blob 的 filter（画的底座 → 画画的装配根的滤镜档口，绘制返工工单第 20 刀）。怎么算 = 画画的 backend/filters（和画画软件的调色同一份），这里没有颜色的算式。
// 参数都是几个数，走 edit 的 JSON，不要 buffers（大块的数才走 buffers，绘制工单第 82 刀）。
// 调的是整个图层：有颜色的 texel 各看自己的旧颜色；空白的和 alpha 不动。每条都是从图层现在的样子调一次，不记「调过多少」。
// 第 76 刀（2026-12-15，Claude Opus 5.5）加的：paint.curves、paint.gradient_map。点和色标的先后、范围在这里查，不对 = 不做；不替人排序、不夹。
// 往这里加一种 = 加一条命令；能不能用看画画那边的滤镜有没有声明 perPixel（一个 texel 的新值只看它自己的旧值），没声明的画的底座不收。
// 空白的图层 = 不做、说 layerBlank。
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import { defineCommand, type CommandContext, type CommandMapOf } from "../api/registry.ts";
import type { InferSchema, Param } from "../api/parameter-schema.ts";
import type { Json } from "../../document-model/undo/index.ts";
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
const SAME = "Texels that are blank stay blank and no alpha changes. Does nothing and says a line if the entry has no image, the image is not unfolded yet, layer is not a layer of the image, the layer is blank (layerBlank), or a number is out of range. Returns { changed: whether any texel changed }.";

/** v 在 −most 到 most 之间；不是 = 这条命令不做。 */
function inRange(cmd: string, name: string, v: number, most: number): number {
  if (!(v >= -most && v <= most)) cancel(cmd, "amountNotRight", { name, value: v, most }, `${name} is from ${-most} to ${most}`);
  return v;
}
function filterLayer(ctx: CommandContext, cmd: string, args: { readonly asset: Guid; readonly semantic?: string; readonly layer: number }, filter: string, params: { readonly [key: string]: Json }): { changed: boolean } {
  const { image, painting } = imageToPaint(cmd, ctx.reader, args.asset, args.semantic ?? COLOR_SEMANTIC);
  layerOf(cmd, painting, image, args.layer);
  if (painting.layerIsBlank(args.layer)) cancel(cmd, "layerBlank", { image, layer: args.layer }, `layer ${args.layer} is blank: there is nothing to change`);
  const out = call(ctx, "document.asset.edit_blob", { asset: image, edit: { op: "filter", layer: args.layer, filter, params } }) as unknown as { readonly changed: boolean };
  return { changed: out.changed };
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

/** 切线怎么来（API 的词 → 内核的词）：clamped_auto = 照左右两个点算、不冲过头；auto = 照左右两个点算；free = 用 in_tangent / out_tangent；flat = 平；linear = 直直连到那一边的点；constant = 到下一个点之前不变。 */
const TANGENT_MODES: Readonly<Record<string, string>> = { clamped_auto: "clampedAuto", auto: "auto", free: "free", flat: "flat", linear: "linear", constant: "constant" };
const MIN_WEIGHT = 0.05;
const N = { kind: "number" } as const;
const CURVE = { kind: "list", of: { kind: "record", fields: {
  t: { schema: N, doc: "The old value, 0 to 1." }, v: { schema: N, doc: "The new value, 0 to 1." },
  in_mode: { schema: { kind: "string" }, optional: true, doc: `The tangent on the side of the key before: ${Object.keys(TANGENT_MODES).join(", ")}. Default: clamped_auto.` },
  out_mode: { schema: { kind: "string" }, optional: true, doc: "The tangent on the side of the key after. Default: clamped_auto." },
  in_tangent: { schema: N, optional: true, doc: "The slope dv/dt for in_mode free. Default: 0." }, out_tangent: { schema: N, optional: true, doc: "The slope dv/dt for out_mode free. Default: 0." },
  in_weight: { schema: N, optional: true, doc: `How far the handle reaches, as a part of the way to the key before, ${MIN_WEIGHT} to 1. Left out = not weighted.` }, out_weight: { schema: N, optional: true, doc: "The same toward the key after." },
} } } as const;
const curve = (what: string) => ({ schema: CURVE, optional: true, doc: `${what}: keys in order of t. Default: no change.` }) as const satisfies Param;

/** 内核的曲线。t 没有照先后排、有两个一样，数不在范围里 = 这条命令不做。 */
function kernelCurve(cmd: string, name: string, keys: InferSchema<typeof CURVE>): Json {
  const bad = (i: number, why: string): never => cancel(cmd, "curveNotRight", { name, key: i }, `${name}, key ${i}: ${why}`);
  const mode = (i: number, m: string | undefined): string => { const k = m ?? "clamped_auto"; return Object.prototype.hasOwnProperty.call(TANGENT_MODES, k) ? TANGENT_MODES[k]! : bad(i, `a mode is ${Object.keys(TANGENT_MODES).join(", ")}`); };
  const unit = (v: number): boolean => v >= 0 && v <= 1;
  return { preWrap: "clamp", postWrap: "clamp", keys: keys.map((k, i) => {
    if (!unit(k.t) || !unit(k.v)) bad(i, "t and v are from 0 to 1");
    if (i > 0 && !(k.t > keys[i - 1]!.t)) bad(i, "t is larger than in the key before");
    for (const w of [k.in_weight, k.out_weight]) if (w !== undefined && !(w >= MIN_WEIGHT && w <= 1)) bad(i, `a weight is from ${MIN_WEIGHT} to 1`);
    return { t: k.t, v: k.v, inMode: mode(i, k.in_mode), outMode: mode(i, k.out_mode), inTan: k.in_tangent ?? 0, outTan: k.out_tangent ?? 0, broken: true,
      ...(k.in_weight !== undefined ? { inWeight: k.in_weight } : {}), ...(k.out_weight !== undefined ? { outWeight: k.out_weight } : {}) };
  }) };
}

const CURVES = defineCommand({
  name: "paint.curves",
  doc: `Maps the old channel values of one layer of the image of one entry of image_mapping to new ones through curves: first rgb on all three channels, then red, green and blue each on its own. ${SAME.replace("or a number is out of range", "or a curve is not right")}`,
  params: { asset: P_GUID, semantic: P_SEMANTIC, layer: P_LAYER, rgb: curve("All three channels"), red: curve("Red"), green: curve("Green"), blue: curve("Blue") },
  run(ctx, args) {
    const C = "paint.curves", params: { [key: string]: Json } = {};
    for (const [name, key] of [["rgb", "comp"], ["red", "r"], ["green", "g"], ["blue", "b"]] as const) { const v = args[name]; if (v !== undefined) params[key] = kernelCurve(C, name, v); }
    return filterLayer(ctx, C, args, "curves", params);
  },
});

/** 两个色标之间怎么过渡、在哪个色彩空间里过渡（和内核同一套词）。 */
export const RAMP_INTERPOLATIONS = ["linear", "constant", "ease"] as const, RAMP_COLOR_SPACES = ["srgb", "oklab"] as const;
const GRADIENT_MAP = defineCommand({
  name: "paint.gradient_map",
  doc: `Replaces every color of one layer of the image of one entry of image_mapping by the color of a ramp at its brightness (Rec. 709 luma, 0 to 1). ${SAME.replace("or a number is out of range", "or the ramp is not right")}`,
  params: {
    asset: P_GUID, semantic: P_SEMANTIC, layer: P_LAYER,
    stops: { schema: { kind: "list", of: { kind: "record", fields: {
      t: { schema: N, doc: "The brightness, 0 to 1." }, color: { schema: { kind: "tuple", of: [N, N, N] }, doc: "sRGB, each from 0 to 1." },
    } } }, doc: "The color stops, in order of t (two may be at the same t). Before the first and after the last the color stays." },
    interpolation: { schema: { kind: "string" }, optional: true, doc: "Between two stops: linear, constant (the color of the stop before) or ease. Default: linear." },
    color_space: { schema: { kind: "string" }, optional: true, doc: "Where colors are mixed: srgb or oklab. Default: srgb." },
  },
  run(ctx, args) {
    const C = "paint.gradient_map", interp = args.interpolation ?? "linear", space = args.color_space ?? "srgb", unit = (v: number): boolean => v >= 0 && v <= 1;
    const bad = (why: string): never => cancel(C, "rampNotRight", {}, why);
    if (!(RAMP_INTERPOLATIONS as readonly string[]).includes(interp)) bad(`interpolation is ${RAMP_INTERPOLATIONS.join(", ")}`);
    if (!(RAMP_COLOR_SPACES as readonly string[]).includes(space)) bad(`color_space is ${RAMP_COLOR_SPACES.join(", ")}`);
    const stops = args.stops.map((s, i) => {
      if (!unit(s.t) || !s.color.every(unit)) bad(`stop ${i}: t and the three numbers of color are from 0 to 1`);
      if (i > 0 && s.t < args.stops[i - 1]!.t) bad(`stop ${i}: t is not smaller than in the stop before`);
      return { t: s.t, rgba: [...s.color.map((c) => Math.round(c * 255)), 255] };
    });
    return filterLayer(ctx, C, args, "gradientMap", { ramp: { stops, interp, space } });
  },
});

export const ADJUST_COMMANDS = Object.freeze([HUE_SATURATION, COLOR_BALANCE, CURVES, GRADIENT_MAP] as const);
declare module "../api/registry.ts" { interface ApiCommandMap extends CommandMapOf<typeof ADJUST_COMMANDS> {} }
