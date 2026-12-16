// curve-ramp-field.ts —— 一格曲线、一格色带的控件（field-control.ts 用；声明的 kind 是 "curve"、"ramp"）。created 2026-12-15 by Claude Opus 5.5（绘制工单第 76 刀）
// 两个编辑器住界面零件库（@internal/workbench-elements 0.9.6，画画软件搬来的；手感、画法都在库里）；三维要它们的只经这个文件。这里只做四样：
//   ① 界面上的字，用词照画画软件；② 值的写法（一串字，src/controller/curve-ramp-values.ts）和库的数据之间来回；
//   ③ 交值：一帧最多一次（收的人每次要重算整个图层），松手、点钮、选下拉当场交；④ 下拉的皮照窗里别的下拉。
// 拖着时库在根元素上挂 is-dragging，宿主先不重画（field-control.ts 的 fieldEditing）。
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
/** 正在拖的编辑器（宿主重画前看它）。 */
export const EDITOR_DRAGGING = ".wbe-curve-editor.is-dragging, .wbe-ramp-editor.is-dragging";

/** 交值：一帧最多一次；flush = 现在就交。和上次交的一样 = 不交。 */
function sender(first: string, read: () => string, send: (v: string) => void): { soon(): void; flush(): void } {
  let sent = first, frame = 0;
  const flush = (): void => { if (frame) cancelAnimationFrame(frame); frame = 0; const v = read(); if (v !== sent) { sent = v; send(v); } };
  return { soon() { if (!frame) frame = requestAnimationFrame(flush); }, flush };
}

/** 一格曲线：绘图区、读数、切线那一行。accent = 曲线的颜色（CSS）。横竖的读数都是 0–255。 */
export function curveControl(label: string, value: string, onChange: (v: string) => void, accent?: string): HTMLElement {
  const v = readCurve(value);
  if (!v) throw new Error(`curveControl: not a curve: ${value}`);
  const curve: AnimCurve = { keys: v.keys.map((k): Keyframe => ({ ...k }) as Keyframe), preWrap: "clamp", postWrap: "clamp" };
  let selected = v.selected;
  const out = sender(value, () => writeCurve({ keys: curve.keys, selected }), onChange);
  const ed = makeCurveEditor({
    curve, selected, lockEndpointsT: true, text: CURVE_TEXT, ariaLabel: label, selectClass: SELECT_CLASS, ...(accent ? { accent } : {}),
    fmt: (t, y) => `${Math.round(t * 255)} → ${Math.round(y * 255)}`,
    onInput: out.soon, onCommit: out.flush, onSelect: (i) => { selected = i; out.soon(); },
  });
  return ed.el;
}

/** 一格色带：色带条、色标、插值和色彩空间。点着的色标的颜色在下面另一行的色块里改（field-control.ts 画）。 */
export function rampControl(label: string, value: string, onChange: (v: string) => void): HTMLElement {
  const v = readRamp(value);
  if (!v) throw new Error(`rampControl: not a ramp: ${value}`);
  const ramp: ColorRamp = { stops: v.stops.map((s) => ({ t: s.t, rgba: hexToRgba8(s.color)! })), interp: v.interp as RampInterp, space: v.space as RampSpace };
  const hex = (c: readonly number[]): string => `#${[0, 1, 2].map((i) => c[i]!.toString(16).padStart(2, "0")).join("")}`;
  let selected = v.selected;
  const out = sender(value, () => writeRamp({ stops: ramp.stops.map((s) => ({ t: s.t, color: hex(s.rgba) })), interp: ramp.interp, space: ramp.space, selected }), onChange);
  const ed = makeRampEditor({
    ramp, selected, text: RAMP_TEXT, ariaLabel: label, selectClass: SELECT_CLASS,
    onInput: out.soon, onCommit: out.flush, onSelect: (i) => { selected = i; out.soon(); },
  });
  return ed.el;
}
