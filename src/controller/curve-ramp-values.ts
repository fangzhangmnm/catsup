// src/controller/curve-ramp-values.ts —— 曲线、色带两种字段的值怎么写（tool-options.ts 的 kind "curve"、"ramp"）。
// created 2026-12-15 by Claude Opus 5.5（绘制工单第 76 刀）。
// 一格字段的值在接口上只有字符串、数、真假三种，所以这两种和颜色（"#rrggbb"）一样是一串字：JSON。
//   曲线 = { keys: [ { t, v, inTan, outTan, inMode, outMode, broken, inWeight?, outWeight? } … ], selected }（t、v 都在 0–1，两头的 t 是 0 和 1；前后不延伸）
//   色带 = { stops: [ { t, color: "#rrggbb" } … ], interp, space, selected }（色标没有透明度）
// keys 的样子、interp、space 的词 = 界面零件库的 anim-curve、color-ramp（和画画内核是同一种）。
// selected = 人点着的那一个点、那一个色标（−1 = 没有）：窗格每换一次值就整个重画，点着谁记在值里才带得过去；取色面板改的也是点着的那个色标。算颜色的命令不看它。
// 纯函数，不碰 DOM，不 import 零件库：交互那一侧（弹窗的声明、交互内核）也读。

export interface CurveKeyValue { readonly t: number; readonly v: number; readonly inTan: number; readonly outTan: number; readonly inMode: string; readonly outMode: string; readonly broken: boolean; readonly inWeight?: number; readonly outWeight?: number }
export interface CurveValue { readonly keys: readonly CurveKeyValue[]; readonly selected: number }
export interface RampStopValue { readonly t: number; readonly color: string }
export interface RampValue { readonly stops: readonly RampStopValue[]; readonly interp: string; readonly space: string; readonly selected: number }

const TANGENT_MODES: readonly string[] = ["clampedAuto", "auto", "free", "flat", "linear", "constant"], INTERPS: readonly string[] = ["linear", "constant", "ease"], SPACES: readonly string[] = ["srgb", "oklab"];
const isDict = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const unit = (v: unknown): v is number => num(v) && v >= 0 && v <= 1;
const COLOR_RE = /^#[0-9a-f]{6}$/;
const parse = (text: unknown): unknown => { if (typeof text !== "string") return null; try { return JSON.parse(text); } catch { return null; } };
const selectedIn = (v: unknown, n: number): v is number => Number.isInteger(v) && (v as number) >= -1 && (v as number) < n;

/** 一串字 → 曲线；样子不对 = null。 */
export function readCurve(text: unknown): CurveValue | null {
  const o = parse(text);
  if (!isDict(o) || !Array.isArray(o.keys) || o.keys.length === 0 || !selectedIn(o.selected, o.keys.length)) return null;
  const ok = (k: unknown): boolean => isDict(k) && unit(k.t) && unit(k.v) && num(k.inTan) && num(k.outTan) && TANGENT_MODES.includes(k.inMode as string) && TANGENT_MODES.includes(k.outMode as string)
    && typeof k.broken === "boolean" && (k.inWeight === undefined || unit(k.inWeight)) && (k.outWeight === undefined || unit(k.outWeight));
  return o.keys.every(ok) ? (o as unknown as CurveValue) : null;
}
/** 一串字 → 色带；样子不对 = null。 */
export function readRamp(text: unknown): RampValue | null {
  const o = parse(text);
  if (!isDict(o) || !Array.isArray(o.stops) || o.stops.length === 0 || !selectedIn(o.selected, o.stops.length) || !INTERPS.includes(o.interp as string) || !SPACES.includes(o.space as string)) return null;
  return o.stops.every((s) => isDict(s) && unit(s.t) && typeof s.color === "string" && COLOR_RE.test(s.color)) ? (o as unknown as RampValue) : null;
}
export const writeCurve = (c: CurveValue): string => JSON.stringify({ keys: c.keys, selected: c.selected });
export const writeRamp = (r: RampValue): string => JSON.stringify({ stops: r.stops, interp: r.interp, space: r.space, selected: r.selected });

const END = { inTan: 1, outTan: 1, inMode: "clampedAuto", outMode: "clampedAuto", broken: false } as const;
/** 不变的曲线：(0,0) 到 (1,1) 一条直线。 */
export const IDENTITY_CURVE: string = writeCurve({ keys: [{ t: 0, v: 0, ...END }, { t: 1, v: 1, ...END }], selected: -1 });
/** 黑到白；点着黑的那一头。 */
export const GRAY_RAMP: string = writeRamp({ stops: [{ t: 0, color: "#000000" }, { t: 1, color: "#ffffff" }], interp: "linear", space: "srgb", selected: 0 });

// ---- 点着的那个色标的颜色 = 取色面板指得到的一格 ----
/** 色带那一格的键 + 这个后缀 = 点着的那个色标的颜色（交互内核认它：读 = 那个色标的颜色，写 = 换掉那个色标的颜色、别的不动）。 */
const STOP_COLOR = "@color";
export const stopColorKey = (rampKey: string): string => rampKey + STOP_COLOR;
/** 是这样一个键 = 交回色带那一格的键；不是 = null。 */
export const rampKeyOfStopColor = (key: string): string | null => (key.endsWith(STOP_COLOR) ? key.slice(0, -STOP_COLOR.length) : null);
/** 点着的那个色标的颜色；一个都没点着 = null。 */
export const stopColorOf = (text: unknown): string | null => { const r = readRamp(text); return r && r.selected >= 0 ? r.stops[r.selected]!.color : null; };
/** 换掉点着的那个色标的颜色；没点着、颜色不合法 = null。 */
export function withStopColor(text: unknown, color: unknown): string | null {
  const r = readRamp(text), c = typeof color === "string" ? color.toLowerCase() : "";
  if (!r || r.selected < 0 || !COLOR_RE.test(c)) return null;
  return writeRamp({ ...r, stops: r.stops.map((s, i) => (i === r.selected ? { t: s.t, color: c } : s)) });
}
