// src/user-space/interaction/lists/layer-adjust.ts —— 图层行的「…」里的调色：有哪几种、弹窗里有哪几格、换了值交哪条命令。
// created 2026-12-15 by Claude Opus 5.5（绘制工单第 63 刀）。
// 弹窗用现成的（../dialog.ts：改一格重跑、确定一步、取消像没做过）。这里只有声明，不碰像素：算 = 绘制系统的 paint.hue_saturation、paint.color_balance。
// 加一种调色（第 76 刀的曲线、渐变映射）= LAYER_ADJUSTMENTS 加一行。
import type { Guid } from "../../../document-model/asset-workpiece/index.ts";
import type { ApiCall } from "../../../systems/api/index.ts";
import type { EnumOption, NumberOption, OptionDef, OptionValue } from "../../../controller/tool-options.ts";
import type { LastStepEdit } from "../../tools/tool.ts";

interface Target { readonly asset: Guid; readonly semantic: string; readonly layer: number }
type Values = Readonly<Record<string, OptionValue>>;
interface LayerAdjustment {
  /** 「…」里那一项的 id。 */
  readonly id: string;
  readonly title: string;
  readonly fields: readonly { readonly key: string; readonly def: OptionDef }[];
  call(t: Target, v: Values): ApiCall;
}

/** 一根滑条，落在整数上；colors = 轨道的颜色（照画画软件那两扇；没有 = 从 0 填起）。 */
const amount = (label: string, o: { readonly most?: number; readonly unit?: string; readonly section?: string; readonly colors?: readonly string[] } = {}): NumberOption =>
  ({ kind: "number", label, def: 0, min: -(o.most ?? 100), max: o.most ?? 100, step: 1, scope: "session", slider: o.colors ? { colors: o.colors } : {}, ...(o.unit ? { unit: o.unit } : {}), ...(o.section ? { section: o.section } : {}) });
/** 色相那根：正中（0°）= 红，往右 = 红变成的颜色（120° = 绿）。 */
const HUES = ["#0ff", "#00f", "#f0f", "#f00", "#ff0", "#0f0", "#0ff"] as const;
const METHOD: EnumOption = { kind: "enum", label: "饱和度算法", def: "linear", scope: "session", values: [
  { id: "linear", label: "线性", hint: "每个颜色按同样的比例加减" },
  { id: "vibrance", label: "自然", hint: "本来就鲜艳的少加" },
] };
/** 三段各三根；轨道的颜色深浅 = 那一段的深浅。 */
const TONES = [
  ["shadows", "阴影", [["#044", "#222", "#600"], ["#404", "#222", "#060"], ["#660", "#222", "#006"]]],
  ["midtones", "中间调", [["#0aa", "#777", "#c33"], ["#a0a", "#777", "#3c3"], ["#cc3", "#777", "#33c"]]],
  ["highlights", "高光", [["#cff", "#ddd", "#fcc"], ["#fcf", "#ddd", "#cfc"], ["#ffc", "#ddd", "#ccf"]]],
] as const;
const AXES = ["青 ⟷ 红", "品 ⟷ 绿", "黄 ⟷ 蓝"] as const;
const num = (v: Values, key: string): number => Number(v[key]);

export const LAYER_ADJUSTMENTS: readonly LayerAdjustment[] = [
  {
    id: "hue_saturation", title: "色相 / 饱和度 / 亮度",
    fields: [
      { key: "hue", def: amount("色相", { most: 180, unit: "°", colors: HUES }) },
      { key: "saturation", def: amount("饱和度", { colors: ["#999", "#d33"] }) },
      { key: "saturation_method", def: METHOD },
      { key: "brightness", def: amount("亮度", { colors: ["#000", "#888", "#fff"] }) },
      { key: "contrast", def: amount("对比") },
    ],
    call: (t, v) => ({ name: "paint.hue_saturation", args: { ...t, hue: num(v, "hue"), saturation: num(v, "saturation"), brightness: num(v, "brightness"), contrast: num(v, "contrast"), saturation_method: String(v.saturation_method) } }),
  },
  {
    id: "color_balance", title: "色彩平衡",
    fields: TONES.flatMap(([tone, section, colors]) => AXES.map((label, i) => ({ key: `${tone}.${i}`, def: amount(label, { section, colors: colors[i]! }) }))),
    call: (t, v) => {
      const at = (tone: string): [number, number, number] => [num(v, `${tone}.0`), num(v, `${tone}.1`), num(v, `${tone}.2`)];
      return { name: "paint.color_balance", args: { ...t, shadows: at("shadows"), midtones: at("midtones"), highlights: at("highlights") } };
    },
  },
];

/** 对着一个图层的一种调色要开的弹窗（和马后炮同一个形状）。每次都从「不变」开始。 */
export const layerAdjustEdit = (a: LayerAdjustment, t: Target, layerName: string): LastStepEdit => ({
  title: `${a.title}（${layerName}）`,
  fields: a.fields,
  values: Object.fromEntries(a.fields.map((f) => [f.key, f.def.def])),
  changed: (v) => [a.call(t, v)],
});
