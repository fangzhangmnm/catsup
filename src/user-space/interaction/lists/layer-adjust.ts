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

/** − + 一下走 5；要细的点数值打字（几都收）。 */
const amount = (label: string, o: { readonly most?: number; readonly unit?: string; readonly section?: string } = {}): NumberOption =>
  ({ kind: "number", label, def: 0, min: -(o.most ?? 100), max: o.most ?? 100, step: 5, scope: "session", ...(o.unit ? { unit: o.unit } : {}), ...(o.section ? { section: o.section } : {}) });
const METHOD: EnumOption = { kind: "enum", label: "饱和度算法", def: "linear", scope: "session", values: [
  { id: "linear", label: "线性", hint: "每个颜色按同样的比例加减" },
  { id: "vibrance", label: "自然", hint: "本来就鲜艳的少加" },
] };
const TONES = [["shadows", "阴影"], ["midtones", "中间调"], ["highlights", "高光"]] as const;
const AXES = ["青 ⟷ 红", "品 ⟷ 绿", "黄 ⟷ 蓝"] as const;
const num = (v: Values, key: string): number => Number(v[key]);

export const LAYER_ADJUSTMENTS: readonly LayerAdjustment[] = [
  {
    id: "hue_saturation", title: "色相 / 饱和度 / 亮度",
    fields: [
      { key: "hue", def: amount("色相", { most: 180, unit: "°" }) },
      { key: "saturation", def: amount("饱和度") },
      { key: "saturation_method", def: METHOD },
      { key: "brightness", def: amount("亮度") },
      { key: "contrast", def: amount("对比") },
    ],
    call: (t, v) => ({ name: "paint.hue_saturation", args: { ...t, hue: num(v, "hue"), saturation: num(v, "saturation"), brightness: num(v, "brightness"), contrast: num(v, "contrast"), saturation_method: String(v.saturation_method) } }),
  },
  {
    id: "color_balance", title: "色彩平衡",
    fields: TONES.flatMap(([tone, section]) => AXES.map((label, i) => ({ key: `${tone}.${i}`, def: amount(label, { section }) }))),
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
