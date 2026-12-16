// src/controller/curve-ramp-values.ts —— 曲线、色带两种字段的值怎么写（tool-options.ts 的 kind "curve"、"ramp"）。
// created 2026-12-15 by Claude Opus 5.5（绘制工单第 76 刀）。
// 一格字段的值在接口上只有字符串、数、真假三种，所以这两种和颜色（"#rrggbb"）一样是一串字：JSON。
//   曲线 = { keys: [ { t, v, inTan, outTan, inMode, outMode, broken, inWeight?, outWeight? } … ] }（t、v 都在 0–1，两头的 t 是 0 和 1；前后不延伸）
//   色带 = { stops: [ { t, color: "#rrggbb" } … ], interp, space }（色标没有透明度）
// keys 的样子、interp、space 的词 = 界面零件库的 anim-curve、color-ramp（和画画内核是同一种）。
// 值里只有参数：人点着哪个点、哪个色标是界面的事，住在预制块里（src/app/ui/field-controls/curve-ramp.ts；UI 预制件工单第 3 刀，2026-12-16）。值里的一部分（一个色标的颜色）怎么读写 = ./field-parts.ts。
// 纯函数，不碰 DOM，不 import 零件库：交互那一侧（弹窗的声明、交互内核）也读。

export interface CurveKeyValue { readonly t: number; readonly v: number; readonly inTan: number; readonly outTan: number; readonly inMode: string; readonly outMode: string; readonly broken: boolean; readonly inWeight?: number; readonly outWeight?: number }
export interface CurveValue { readonly keys: readonly CurveKeyValue[] }
export interface RampStopValue { readonly t: number; readonly color: string }
export interface RampValue { readonly stops: readonly RampStopValue[]; readonly interp: string; readonly space: string }

const TANGENT_MODES: readonly string[] = ["clampedAuto", "auto", "free", "flat", "linear", "constant"], INTERPS: readonly string[] = ["linear", "constant", "ease"], SPACES: readonly string[] = ["srgb", "oklab"];
const isDict = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const unit = (v: unknown): v is number => num(v) && v >= 0 && v <= 1;
const COLOR_RE = /^#[0-9a-f]{6}$/;
const parse = (text: unknown): unknown => { if (typeof text !== "string") return null; try { return JSON.parse(text); } catch { return null; } };

/** 一串字 → 曲线；样子不对 = null。 */
export function readCurve(text: unknown): CurveValue | null {
  const o = parse(text);
  if (!isDict(o) || !Array.isArray(o.keys) || o.keys.length === 0) return null;
  const ok = (k: unknown): boolean => isDict(k) && unit(k.t) && unit(k.v) && num(k.inTan) && num(k.outTan) && TANGENT_MODES.includes(k.inMode as string) && TANGENT_MODES.includes(k.outMode as string)
    && typeof k.broken === "boolean" && (k.inWeight === undefined || unit(k.inWeight)) && (k.outWeight === undefined || unit(k.outWeight));
  return o.keys.every(ok) ? (o as unknown as CurveValue) : null;
}
/** 一串字 → 色带；样子不对 = null。 */
export function readRamp(text: unknown): RampValue | null {
  const o = parse(text);
  if (!isDict(o) || !Array.isArray(o.stops) || o.stops.length === 0 || !INTERPS.includes(o.interp as string) || !SPACES.includes(o.space as string)) return null;
  return o.stops.every((s) => isDict(s) && unit(s.t) && typeof s.color === "string" && COLOR_RE.test(s.color)) ? (o as unknown as RampValue) : null;
}
export const writeCurve = (c: CurveValue): string => JSON.stringify({ keys: c.keys });
export const writeRamp = (r: RampValue): string => JSON.stringify({ stops: r.stops, interp: r.interp, space: r.space });

const END = { inTan: 1, outTan: 1, inMode: "clampedAuto", outMode: "clampedAuto", broken: false } as const;
/** 不变的曲线：(0,0) 到 (1,1) 一条直线。 */
export const IDENTITY_CURVE: string = writeCurve({ keys: [{ t: 0, v: 0, ...END }, { t: 1, v: 1, ...END }] });
/** 黑到白。 */
export const GRAY_RAMP: string = writeRamp({ stops: [{ t: 0, color: "#000000" }, { t: 1, color: "#ffffff" }], interp: "linear", space: "srgb" });
