// curve-ramp-field.ts —— 曲线编辑器、色带编辑器的接头（预制块「曲线」「色带」field-controls/curve-ramp.ts 用）。created 2026-12-15 by Claude Opus 5.5（绘制工单第 76 刀）
// 两个编辑器住界面零件库（@internal/workbench-elements 0.9.6，画画软件搬来的；手感、画法都在库里）；三维要它们的只经这个文件。这里只做三样：
//   ① 界面上的字，用词照画画软件；② 值的写法（一串字，src/controller/curve-ramp-values.ts）和库的数据之间来回；③ 下拉的皮照窗里别的下拉。
// 交值（UI 预制件工单第 1 刀，2026-12-16 Claude Fable 5.2）：库说「动了」= 手还没松，库说「定了」、点着的那一个换了 = 定了；「一帧最多交一次」归预制块的宿主。
import { hexToRgba8, makeCurveEditor, makeRampEditor, type AnimCurve, type ColorRamp, type CurveEditorText, type Keyframe, type RampEditorText, type RampInterp, type RampSpace } from "@internal/workbench-elements";
import { readCurve, readRamp, writeCurve, writeRamp } from "../../controller/curve-ramp-values.ts";

const CURVE_TEXT: CurveEditorText = {
  tangent: "切线", modes: { clampedAuto: "自动（不过冲）", auto: "自动", free: "自由", flat: "水平", linear: "直线", constant: "阶跃" },
  broken: "断开", weighted: "加权", reset: "复位", addKey: "加点", removeKey: "删点",
};
const RAMP_TEXT: RampEditorText = {
  interp: "插值", interps: { linear: "线性", constant: "阶跃", ease: "缓和" }, space: "色彩空间", spaces: { srgb: "sRGB", oklab: "OKLab" },
  flip: "翻转", addStop: "加色标", removeStop: "删色标", position: "位置",
};
const SELECT_CLASS = "strip-select cu-select-field";

/** 一块编辑器：read = 现在的值（一串字）；write = 照外面来的值换；dragging = 手还按着。 */
export interface EditorCell { readonly el: HTMLElement; read(): string; write(value: string): void; dragging(): boolean; dispose(): void }
const dragging = (el: HTMLElement): boolean => el.classList.contains("is-dragging");

/** 曲线：绘图区、读数、切线那一行。accent = 曲线的颜色（CSS）。横竖的读数都是 0–255。 */
export function curveEditor(o: { readonly label: string; readonly value: string; readonly accent?: string; changed(changing: boolean): void }): EditorCell {
  const parse = (value: string): { curve: AnimCurve; selected: number } => {
    const v = readCurve(value);
    if (!v) throw new Error(`curveEditor: not a curve: ${value}`);
    return { curve: { keys: v.keys.map((k): Keyframe => ({ ...k }) as Keyframe), preWrap: "clamp", postWrap: "clamp" }, selected: v.selected };
  };
  let { curve, selected } = parse(o.value), writing = false;   // writing = 正在照外面来的值换：库这时报的「点着的换了」不是人点的
  const ed = makeCurveEditor({
    curve, selected, lockEndpointsT: true, text: CURVE_TEXT, ariaLabel: o.label, selectClass: SELECT_CLASS, ...(o.accent ? { accent: o.accent } : {}),
    fmt: (t, y) => `${Math.round(t * 255)} → ${Math.round(y * 255)}`,
    onInput: () => o.changed(true), onCommit: () => o.changed(false), onSelect: (i) => { if (writing || i === selected) return; selected = i; o.changed(false); },
  });
  return { el: ed.el, read: () => writeCurve({ keys: curve.keys, selected }), dragging: () => dragging(ed.el), dispose: () => ed.dispose(),
    write(value) { const n = parse(value); curve = n.curve; selected = n.selected; writing = true; try { ed.setCurve(curve); ed.select(selected); } finally { writing = false; } } };
}

/** 色带：色带条、色标、插值和色彩空间。 */
export function rampEditor(o: { readonly label: string; readonly value: string; changed(changing: boolean): void }): EditorCell {
  const parse = (value: string): { ramp: ColorRamp; selected: number } => {
    const v = readRamp(value);
    if (!v) throw new Error(`rampEditor: not a ramp: ${value}`);
    return { ramp: { stops: v.stops.map((s) => ({ t: s.t, rgba: hexToRgba8(s.color)! })), interp: v.interp as RampInterp, space: v.space as RampSpace }, selected: v.selected };
  };
  const hex = (c: readonly number[]): string => `#${[0, 1, 2].map((i) => c[i]!.toString(16).padStart(2, "0")).join("")}`;
  let { ramp, selected } = parse(o.value), writing = false;
  const ed = makeRampEditor({
    ramp, selected, text: RAMP_TEXT, ariaLabel: o.label, selectClass: SELECT_CLASS,
    onInput: () => o.changed(true), onCommit: () => o.changed(false), onSelect: (i) => { if (writing || i === selected) return; selected = i; o.changed(false); },
  });
  return { el: ed.el, read: () => writeRamp({ stops: ramp.stops.map((s) => ({ t: s.t, color: hex(s.rgba) })), interp: ramp.interp, space: ramp.space, selected }), dragging: () => dragging(ed.el), dispose: () => ed.dispose(),
    write(value) { const n = parse(value); ramp = n.ramp; selected = n.selected; writing = true; try { ed.setRamp(ramp); ed.select(selected); } finally { writing = false; } } };
}
