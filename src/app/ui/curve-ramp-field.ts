// curve-ramp-field.ts —— 曲线编辑器、色带编辑器的接头（预制块「曲线」「色带」field-controls/curve-ramp.ts 用）。created 2026-12-15 by Claude Opus 5.5（绘制工单第 76 刀）
// 两个编辑器住界面零件库（@internal/workbench-elements，画画软件搬来的；手感、画法、外面来的值什么时候照它画都在库里）；三维要它们的只经这个文件。这里只做三样：
//   ① 界面上的字，用词照画画软件；② 值的写法（一串字，src/controller/curve-ramp-values.ts）和库的数据之间来回；③ 下拉的皮照窗里别的下拉。
// 交回的和库的零件同一种写法（库的 value-control：el、update、dispose，交值带「手还没松」），只是值换成了一串字。只是换了点着的那一个 = 不交值；「一帧最多交一次」归预制块的宿主。
//   2026-12-16 Claude Opus 5.5（UI 预制件工单第 5 刀）：库的 0.9.8 起编辑器自己留一份值，这里不再拿着库的数据。
import { uiText } from "../../controller/ui-language.ts";
import { hexToRgba8, mountCurveEditor, mountRampEditor, type AnimCurve, type ColorRamp, type CurveEditorText, type Keyframe, type RampEditorText, type RampInterp, type RampSpace, type ValueControl, type ValueControlOpts } from "@internal/workbench-elements";
import { readCurve, readRamp, writeCurve, writeRamp } from "../../controller/curve-ramp-values.ts";

const CURVE_TEXT: CurveEditorText = {
  tangent: "切线", modes: { clampedAuto: "自动（不过冲）", auto: uiText("自动", "Auto"), free: uiText("自由", "Free"), flat: "水平", linear: uiText("直线", "Straight"), constant: "阶跃" },
  broken: "断开", weighted: "加权", reset: uiText("复位", "Reset"), addKey: "加点", removeKey: "删点",
};
const RAMP_TEXT: RampEditorText = {
  interp: "插值", interps: { linear: uiText("线性", "Linear"), constant: "阶跃", ease: "缓和" }, space: "色彩空间", spaces: { srgb: "sRGB", oklab: "OKLab" },
  flip: "翻转", addStop: "加色标", removeStop: "删色标", position: uiText("位置", "Position"),
};
const SELECT_CLASS = "strip-select cu-select-field";

/** 曲线：绘图区、读数、切线那一行。accent = 曲线的颜色（CSS）。横竖的读数都是 0–255。 */
export function curveEditor(o: ValueControlOpts<string> & { readonly label: string; readonly accent?: string }): ValueControl<string> {
  const parse = (value: string): AnimCurve => {
    const v = readCurve(value);
    if (!v) throw new Error(`curveEditor: not a curve: ${value}`);
    return { keys: v.keys.map((k): Keyframe => ({ ...k }) as Keyframe), preWrap: "clamp", postWrap: "clamp" };
  };
  const ed = mountCurveEditor({
    value: parse(o.value), emit: (c, changing) => o.emit(writeCurve({ keys: c.keys }), changing),
    lockEndpointsT: true, text: CURVE_TEXT, ariaLabel: o.label, keyboard: "host", selectClass: SELECT_CLASS, ...(o.accent ? { accent: o.accent } : {}),
    fmt: (t, y) => `${Math.round(t * 255)} → ${Math.round(y * 255)}`,
  });
  return { el: ed.el, keyboard: ed.keyboard!, update: (value) => ed.update(parse(value)), dispose: () => ed.dispose() };
}

/** 色带：色带条、色标、插值和色彩空间。一开始点着头一个色标；点着的换了（人点的、加了、删了、拖过了邻居、外面换的值里没有那个号了）= 叫 onSelect，排在这一下的交值前面。 */
export interface RampCell extends ValueControl<string> { /** 点着第几个色标、它现在的颜色（"#rrggbb"）；没有 = null。 */ selected(): { readonly index: number; readonly color: string } | null }
export function rampEditor(o: ValueControlOpts<string> & { readonly label: string; onSelect(): void }): RampCell {
  const parse = (value: string): ColorRamp => {
    const v = readRamp(value);
    if (!v) throw new Error(`rampEditor: not a ramp: ${value}`);
    return { stops: v.stops.map((s) => ({ t: s.t, rgba: hexToRgba8(s.color)! })), interp: v.interp as RampInterp, space: v.space as RampSpace };
  };
  const hex = (c: readonly number[]): string => `#${[0, 1, 2].map((i) => c[i]!.toString(16).padStart(2, "0")).join("")}`;
  const ed = mountRampEditor({
    value: parse(o.value), emit: (r, changing) => o.emit(writeRamp({ stops: r.stops.map((s) => ({ t: s.t, color: hex(s.rgba) })), interp: r.interp, space: r.space }), changing),
    selected: 0, text: RAMP_TEXT, ariaLabel: o.label, keyboard: "host", selectClass: SELECT_CLASS, onSelect: () => o.onSelect(),
  });
  return { el: ed.el, keyboard: ed.keyboard!, update: (value) => ed.update(parse(value)), dispose: () => ed.dispose(),
    selected: () => { const s = ed.selectedStop(); return s && { index: ed.selected(), color: hex(s.rgba) }; } };
}
