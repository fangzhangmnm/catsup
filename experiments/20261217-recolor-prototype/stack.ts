// experiments/20261217-recolor-prototype/stack.ts —— 一串调色：从上往下依次算，能加、删、开关、换先后；最后整串烘成一张查找表。created 2026-12-17 by Claude Opus 5.5（绘制工单第 77 刀）
// user 12-17：「是有多种调色方案一起调，然后甚至是能排它们的顺序，就相当于是一个迷你的一次性的filter stack」；
//   「除了我设计的东西以外，其他的我们还是尽量和标准的 Photoshop 对齐，就是不要静默的我没有explicit requrested的 if else」
//   → 曲线、色相饱和、渐变映射、老的色彩平衡 = 画画内核的滤镜原样拿来用，这里没有它们的算式；自己的只有：色带、颜色分级（四个色轮）、暗中亮由把手定的色彩平衡。
// 每一种都只看一个颜色自己，所以整串烘得成一张表；要看旁边像素的（模糊、锐化）进不了这一串。每一步吃进、交出 8 位的 RGBA，和画画软件一个一个滤镜做下来一样。
// 加一种 = KINDS、makeStep、active、stage 各一条，页面上加一个编辑器。
import { curveEquals, identityCurve, grayRamp, type AnimCurve, type ColorRamp } from "@internal/workbench-elements";
import { ColorBalanceKernel } from "../../src/paint/kernel/src/backend/filters/color-balance-kernel.ts";
import { CurvesKernel } from "../../src/paint/kernel/src/backend/filters/curves-kernel.ts";
import { GradientMapKernel } from "../../src/paint/kernel/src/backend/filters/gradient-map-kernel.ts";
import { HsbKernel } from "../../src/paint/kernel/src/backend/filters/hsb-kernel.ts";
import type { FilterKernel, FilterParams } from "../../src/paint/kernel/src/backend/filters/kernel.ts";
import { autoAt, balancer, balanceTouched, noBalance, noWheels, wheeler, wheelsTouched, type Balance, type Wheels } from "./balance.ts";
import { enc, toLin } from "./gamut.ts";
import { rampFn, rampTouched, type Group } from "./materials.ts";
import { lab, type V3 } from "./palette.ts";

export type Batch = (px: Uint8ClampedArray) => Uint8ClampedArray;
/** 一堆颜色：px = 一个颜色四个字节，n = 各有多少个。 */
export interface Spots { readonly px: Uint8ClampedArray; readonly n: readonly number[] }
export const CHANNELS = ["comp", "r", "g", "b"] as const;
export type Kind = "ramp" | "grading" | "balance" | "curves" | "hsb" | "map";
export interface Step { readonly id: number; readonly kind: Kind; on: boolean; ramp?: ColorRamp; balance?: Balance; wheels?: Wheels; curves?: Record<(typeof CHANNELS)[number], AnimCurve>; /** 色相、饱和度、亮度、对比度 */ hsb?: number[]; map?: ColorRamp }
export const KINDS: readonly { kind: Kind; name: string }[] = [{ kind: "ramp", name: "色带" }, { kind: "grading", name: "颜色分级" }, { kind: "balance", name: "色彩平衡" }, { kind: "curves", name: "曲线" }, { kind: "hsb", name: "色相/饱和度" }, { kind: "map", name: "渐变映射" }];
let next = 1;
/** 「色带」是「这一组原来从暗到亮的颜色 → 新的颜色」，整张画没有它（g = null）。input = 挂上去那一刻吃进来的颜色，把手照它摆。 */
export function makeStep(kind: Kind, g: Group | null, input: Spots = { px: new Uint8ClampedArray(0), n: [] }): Step {
  const s: Step = { id: next++, kind, on: true };
  if (kind === "ramp") s.ramp = structuredClone(g!.source); if (kind === "grading") s.wheels = noWheels(placeHandles(input)); if (kind === "balance") s.balance = noBalance(placeHandles(input)); if (kind === "curves") s.curves = { comp: identityCurve(), r: identityCurve(), g: identityCurve(), b: identityCurve() }; if (kind === "hsb") s.hsb = [0, 0, 0, 0]; if (kind === "map") s.map = grayRamp(); return s;
}
/** 开着，并且不是「什么都不改」的缺省值（渐变映射一加上就改：黑到白 = 变灰，同 Photoshop）。 */
export const active = (s: Step, g: Group | null): boolean => s.on && (s.kind === "ramp" ? rampTouched(g!, s.ramp!) : s.kind === "grading" ? wheelsTouched(s.wheels!) : s.kind === "balance" ? balanceTouched(s.balance!) : s.kind === "curves" ? CHANNELS.some((c) => !curveEquals(s.curves![c], identityCurve())) : s.kind === "hsb" ? s.hsb!.some((v) => v !== 0) : true);
const kernel = (k: FilterKernel, p: FilterParams): Batch => (px) => { const out = new Uint8ClampedArray(px.length); k.bake(px, out, { ...k.defaults(), ...p }, null, px.length / 4, 1); return out; };
const perColor = (f: (l: V3) => V3): Batch => (px) => { const out = new Uint8ClampedArray(px.length); for (let i = 0; i < px.length; i += 4) { const c = toLin(...f(lab(px[i]!, px[i + 1]!, px[i + 2]!))); for (let k = 0; k < 3; k++) out[i + k] = Math.round(enc(c[k]!) * 255); out[i + 3] = px[i + 3]!; } return out; };
const asCells = (s: Spots) => s.n.map((n, i) => ({ n, lab: lab(s.px[i * 4]!, s.px[i * 4 + 1]!, s.px[i * 4 + 2]!) }));
/** 把手照这堆颜色该摆在哪。 */
export const placeHandles = (s: Spots): V3 => autoAt(asCells(s));
function stage(s: Step, g: Group | null): Batch {
  if (s.kind === "ramp") return perColor(rampFn(g!, s.ramp!));
  if (s.kind === "curves") return kernel(CurvesKernel, { ...s.curves! });
  if (s.kind === "hsb") return kernel(HsbKernel, { hue: s.hsb![0], saturation: s.hsb![1], brightness: s.hsb![2], contrast: s.hsb![3] });
  if (s.kind === "map") return kernel(GradientMapKernel, { ramp: s.map! });
  if (s.kind === "grading") return perColor(wheeler(s.wheels!));
  const b = s.balance!; if (b.old) return kernel(ColorBalanceKernel, Object.fromEntries(["shR", "shG", "shB", "mR", "mG", "mB", "hiR", "hiG", "hiB"].map((k, i) => [k, b.v[i]]))); return perColor(balancer(b));
}
/** 整串走一遍。inputs = 每一步吃进来的颜色（直方图画它）；fns = 真的改颜色的那几步；out = 走完的颜色。 */
export function walk(steps: readonly Step[], g: Group | null, spots: Spots): { inputs: Spots[]; fns: Batch[]; out: Spots } {
  const inputs: Spots[] = [], fns: Batch[] = []; let now = spots;
  for (const s of steps) { inputs.push(now); if (!active(s, g)) continue; const f = stage(s, g); fns.push(f); now = { px: f(now.px), n: now.n }; }
  return { inputs, fns, out: now };
}
