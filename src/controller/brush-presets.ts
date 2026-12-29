// src/controller/brush-presets.ts —— 画笔、橡皮右下那个下拉里的几支笔（绘制工单第 25 刀）。
// created 2026-12-13 by Claude Opus 5.5。
// 数据照画画软件的出厂笔原样搬（WeebPaint 仓根上的 builtin-brushes.json，2026-12-13 那一版；id 照抄，键照画画内核的笔的预设 resolveBrush 认的写法）。
//   画画软件里 size 是画布像素，这里是屏幕像素（笔的大小按屏幕，绘制工单第二节第 9 条）；像素笔、像素橡皮的大小是 texel（一格一格的笔）。
//   大小、不透明度、硬度是工具选项（推子组、「…」），这里的 size / hardness 只是那支笔的出厂值，换笔时不改人调过的值。
// 这一家知道：一支笔 = 画画内核的一个预设 + 它在 paint.stroke 里怎么叠（wash = max、buildup = over）、擦不擦、是不是一格一格的。不碰浏览器、不认识文档。
// 加一支笔 = 表里加一行（id 定了不改、不重用）；下拉里的先后 = 表的先后。

import { uiText } from "./ui-language.ts";
export interface BrushPresetRow {
  readonly id: string;
  readonly label: string;
  /** 对像素做什么：brush 上色、eraser 擦。 */
  readonly tool: "brush" | "eraser";
  /** 一格一格的笔：texel 要么整个在笔尖里、要么不在；大小的单位是 texel。 */
  readonly pixel: boolean;
  /** 出厂的大小（屏幕像素；像素笔 = texel）、大小的上限。 */
  readonly size: number;
  readonly sizeMax: number;
  readonly hardness: number;
  /** 一笔里自己叠自己：wash = 取最浓（paint.stroke 的 max）、buildup = 越叠越浓（over）。 */
  readonly composite: "wash" | "buildup";
  /** 画画内核的预设里手感那几样（间距、压感、渐细、跟手）。 */
  readonly feel: { readonly spacing: number; readonly sizeCoeff: number; readonly opaCoeff: number; readonly flowCoeff: number; readonly pressureGamma: number; readonly pressureLPF: number; readonly taper: { readonly in: number; readonly out: number }; readonly taperFloor: number; readonly smooth: { readonly streamline: number; readonly stabilization: number } };
}

const row = (r: BrushPresetRow): BrushPresetRow => r;

/** 画笔那一个下拉。 */
export const PEN_PRESETS: readonly BrushPresetRow[] = [
  row({ id: "default-brush-pencil", label: uiText("铅笔", "Pencil"), tool: "brush", pixel: false, size: 6, sizeMax: 80, hardness: 0.75, composite: "wash",
    feel: { spacing: 0.06, sizeCoeff: 0.5, opaCoeff: 0.35, flowCoeff: 0.3, pressureGamma: 1, pressureLPF: 50, taper: { in: 0, out: 0 }, taperFloor: 0.4, smooth: { streamline: 0.1, stabilization: 0.15 } } }),
  row({ id: "default-brush-ink", label: uiText("勾线", "Ink"), tool: "brush", pixel: false, size: 8, sizeMax: 60, hardness: 0.5, composite: "wash",
    feel: { spacing: 0.06, sizeCoeff: 0.95, opaCoeff: 0, flowCoeff: 0, pressureGamma: 0.5, pressureLPF: 50, taper: { in: 0.5, out: 0 }, taperFloor: 0.4, smooth: { streamline: 0.5, stabilization: 0.5 } } }),
  row({ id: "default-brush-fill", label: uiText("平涂", "Flat"), tool: "brush", pixel: false, size: 50, sizeMax: 800, hardness: 0.9, composite: "wash",
    feel: { spacing: 0.06, sizeCoeff: 1, opaCoeff: 0, flowCoeff: 0, pressureGamma: 1.2, pressureLPF: 50, taper: { in: 0.5, out: 0 }, taperFloor: 0.4, smooth: { streamline: 0.1, stabilization: 0.2 } } }),
  row({ id: "default-brush-pixel", label: uiText("像素笔", "Pixel"), tool: "brush", pixel: true, size: 1, sizeMax: 64, hardness: 1, composite: "wash",
    feel: { spacing: 0.5, sizeCoeff: 0, opaCoeff: 0, flowCoeff: 0, pressureGamma: 1, pressureLPF: 0, taper: { in: 0, out: 0 }, taperFloor: 0.4, smooth: { streamline: 0, stabilization: 0 } } }),
];
/** 橡皮那一个下拉。 */
export const ERASER_PRESETS: readonly BrushPresetRow[] = [
  row({ id: "default-eraser-hard", label: uiText("硬橡皮", "Hard eraser"), tool: "eraser", pixel: false, size: 30, sizeMax: 300, hardness: 0.5, composite: "wash",
    feel: { spacing: 0.04, sizeCoeff: 1, opaCoeff: 0, flowCoeff: 0, pressureGamma: 1, pressureLPF: 50, taper: { in: 0.5, out: 0.5 }, taperFloor: 0.4, smooth: { streamline: 0, stabilization: 0 } } }),
  row({ id: "default-eraser-soft", label: uiText("软橡皮", "Soft eraser"), tool: "eraser", pixel: false, size: 125, sizeMax: 800, hardness: 0, composite: "buildup",
    feel: { spacing: 0.1, sizeCoeff: 0, opaCoeff: 0, flowCoeff: 1, pressureGamma: 1, pressureLPF: 50, taper: { in: 0, out: 0 }, taperFloor: 0.4, smooth: { streamline: 0, stabilization: 0.1 } } }),
  row({ id: "default-eraser-pixel", label: uiText("像素橡皮", "Pixel eraser"), tool: "eraser", pixel: true, size: 1, sizeMax: 64, hardness: 1, composite: "wash",
    feel: { spacing: 0.5, sizeCoeff: 0, opaCoeff: 0, flowCoeff: 0, pressureGamma: 1, pressureLPF: 0, taper: { in: 0, out: 0 }, taperFloor: 0.4, smooth: { streamline: 0, stabilization: 0 } } }),
];

export function presetOf(rows: readonly BrushPresetRow[], id: unknown): BrushPresetRow {
  return rows.find((r) => r.id === id) ?? rows[0];
}
/** 画画内核要的那一份预设的样子（硬度照工具选项现在的值；类型由画笔工具对上内核的 KernelBrushPreset）。 */
export function kernelPresetOf(r: BrushPresetRow, hardness: number): Readonly<Record<string, unknown>> {
  return { ...r.feel, shape: { kind: "round", aspect: 1, rotation: 0, hardness }, compositeMode: r.composite, blendMode: "source-over", pixelMode: r.pixel };
}
/** 下拉的几档。 */
export const presetChoices = (rows: readonly BrushPresetRow[]) => rows.map((r) => ({ id: r.id, label: r.label }));
/** 一格一格的那几支的 id。 */
export const pixelIds = (rows: readonly BrushPresetRow[]): string[] => rows.filter((r) => r.pixel).map((r) => r.id);
export const smoothIds = (rows: readonly BrushPresetRow[]): string[] => rows.filter((r) => !r.pixel).map((r) => r.id);
