// curve-ramp-field.ts —— 曲线编辑器、色带编辑器的接头（预制块「曲线」「色带」field-controls/curve-ramp.ts 用）。created 2026-12-15 by Claude Opus 5.5（绘制工单第 76 刀）
// 两个编辑器住界面零件库（@internal/workbench-elements 0.9.6，画画软件搬来的；手感、画法都在库里）；三维要它们的只经这个文件。这里只做三样：
//   ① 界面上的字，用词照画画软件；② 值的写法（一串字，src/controller/curve-ramp-values.ts）和库的数据之间来回，点着哪一个不在值里（库的编辑器自己拿着；外面换了值，点着的照原来的号留着，没有那个号了 = 不点着）；③ 下拉的皮照窗里别的下拉。
// 交值（UI 预制件工单第 1 刀，2026-12-16 Claude Fable 5.2）：库说「动了」= 手还没松，库说「定了」= 定了；只是换了点着的那一个 = 不交值；「一帧最多交一次」归预制块的宿主。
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

/** 照外面来的值换之后还点着谁：原来的号还在 = 留着。 */
const kept = (selected: number, n: number): number => (selected < n ? selected : -1);

/** 曲线：绘图区、读数、切线那一行。accent = 曲线的颜色（CSS）。横竖的读数都是 0–255。 */
export function curveEditor(o: { readonly label: string; readonly value: string; readonly accent?: string; changed(changing: boolean): void }): EditorCell {
  const parse = (value: string): AnimCurve => {
    const v = readCurve(value);
    if (!v) throw new Error(`curveEditor: not a curve: ${value}`);
    return { keys: v.keys.map((k): Keyframe => ({ ...k }) as Keyframe), preWrap: "clamp", postWrap: "clamp" };
  };
  let curve = parse(o.value);
  const ed = makeCurveEditor({
    curve, selected: -1, lockEndpointsT: true, text: CURVE_TEXT, ariaLabel: o.label, selectClass: SELECT_CLASS, ...(o.accent ? { accent: o.accent } : {}),
    fmt: (t, y) => `${Math.round(t * 255)} → ${Math.round(y * 255)}`,
    onInput: () => o.changed(true), onCommit: () => o.changed(false),
  });
  return { el: ed.el, read: () => writeCurve({ keys: curve.keys }), dragging: () => dragging(ed.el), dispose: () => ed.dispose(),
    write(value) { const was = ed.selected(); curve = parse(value); ed.setCurve(curve); ed.select(kept(was, curve.keys.length)); } };
}

/** 色带：色带条、色标、插值和色彩空间。一开始点着头一个色标；点着的换了（人点的、加了、删了、拖过了邻居、外面换的值里没有那个号了）= 叫 onSelect。 */
export interface RampCell extends EditorCell { /** 点着第几个；没有 = −1。 */ selected(): number }
export function rampEditor(o: { readonly label: string; readonly value: string; changed(changing: boolean): void; onSelect(): void }): RampCell {
  const parse = (value: string): ColorRamp => {
    const v = readRamp(value);
    if (!v) throw new Error(`rampEditor: not a ramp: ${value}`);
    return { stops: v.stops.map((s) => ({ t: s.t, rgba: hexToRgba8(s.color)! })), interp: v.interp as RampInterp, space: v.space as RampSpace };
  };
  const hex = (c: readonly number[]): string => `#${[0, 1, 2].map((i) => c[i]!.toString(16).padStart(2, "0")).join("")}`;
  let ramp = parse(o.value), writing = false;   // writing = 正在照外面来的值换：库先说「都没点着」再点回来，这两下不往外说
  const ed = makeRampEditor({
    ramp, selected: 0, text: RAMP_TEXT, ariaLabel: o.label, selectClass: SELECT_CLASS,
    onInput: () => o.changed(true), onCommit: () => o.changed(false), onSelect: () => { if (!writing) o.onSelect(); },
  });
  return { el: ed.el, read: () => writeRamp({ stops: ramp.stops.map((s) => ({ t: s.t, color: hex(s.rgba) })), interp: ramp.interp, space: ramp.space }), dragging: () => dragging(ed.el), dispose: () => ed.dispose(), selected: () => ed.selected(),
    write(value) {
      const was = ed.selected();
      ramp = parse(value); writing = true;
      try { ed.setRamp(ramp); ed.select(kept(was, ramp.stops.length)); } finally { writing = false; }
      if (ed.selected() !== was) o.onSelect();
    } };
}
