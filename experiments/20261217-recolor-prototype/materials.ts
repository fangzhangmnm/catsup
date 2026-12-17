// experiments/20261217-recolor-prototype/materials.ts —— 色组：同一样东西的亮色和暗色，一起调。created 2026-12-17 by Claude Opus 5.5（绘制工单第 77 刀）
// user 12-17：「如果说我们每个色块能给全量的调色，我们有曲线、有色彩平衡、有 ramp」「我们能自动识别。高光色和暗色，然后一起调」。
// 这里只管：哪些颜色是一组、色带（一组原来从暗到亮的颜色 → 新的颜色）怎么算、怎么烘成查找表。一组依次过哪几步 = stack.ts。
import { evaluateRamp, type ColorRamp } from "@internal/workbench-elements";
import { enc, inGamut, toLin } from "./gamut.ts";
import type { Cell } from "./balance.ts";
import { lab, hexLab, labHex, WL, type Swatch, type V3 } from "./palette.ts";

export interface Group { tones: number[]; lo: number; hi: number; source: ColorRamp }

const hue = (l: V3) => Math.atan2(l[2], l[1]), chroma = (l: V3) => Math.hypot(l[1], l[2]);
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const rgba = (l: V3): [number, number, number, number] => { const h = labHex(l); return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 255]; };
const ofRgba = (c: readonly number[]): V3 => lab(c[0]!, c[1]!, c[2]!);

/** 分组的四个数（页面上能调）：hue = 色相最多差几度；vivid = 鲜艳程度最多差几倍；touch = 直接相接的至少占百分之几；ink = 明度低于这个的不和别的成组。 */
export interface GroupParams { hue: number; vivid: number; touch: number; ink: number }
export const GROUP_DEFAULTS: GroupParams = { hue: 35, vivid: 2.9, touch: 6, ink: 0.2 };
/** 哪几个色块是同一样东西：色相近、鲜艳程度差得不太多（都没什么颜色的算近），并且直接相接、中间没有线。contact = 两种色块直接相接的 texel 数。 */
export function groupTones(s: readonly Swatch[], contact: Float64Array, q: GroupParams = GROUP_DEFAULTS): number[][] {
  const n = s.length, at = s.map((_, i) => i), root = (i: number): number => (at[i] === i ? i : root(at[i]!)), all = s.map((_, i) => { let v = 0; for (let j = 0; j < n; j++) v += contact[i * n + j]!; return v; });
  for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) {
    const a = s[i]!.center, b = s[j]!.center, ca = chroma(a), cb = chroma(b); if (a[0] < q.ink || b[0] < q.ink) continue;   // 描线的黑不和别的成组
    const grey = ca < 0.015 && cb < 0.015, alike = !grey && Math.min(ca, cb) > 0.004 && Math.max(ca, cb) <= q.vivid * Math.min(ca, cb) && Math.abs(turn(hue(a) - hue(b))) <= q.hue * Math.PI / 180;   // 两个都几乎没颜色 = 不看色相；只有完全没颜色的（色相没有意义）和有颜色的不成组
    if ((grey || alike) && contact[i * n + j]! > 0 && contact[i * n + j]! >= q.touch / 100 * Math.min(all[i]!, all[j]!)) at[root(i)] = root(j);
  }
  const out = new Map<number, number[]>(); s.forEach((_, i) => { const r = root(i); out.set(r, [...(out.get(r) ?? []), i]); });
  return [...out.values()];
}
/** 贴图那一种的相接：挨着的两个 texel 各归一个色块。 */
export function contactOf(px: Uint8ClampedArray, w: number, h: number, s: readonly Swatch[]): Float64Array {
  const n = s.length, own = new Int8Array(w * h).fill(-1), c = new Float64Array(n * n);
  for (let i = 0; i < w * h; i++) if (px[i * 4 + 3]) own[i] = nearestTone(s, lab(px[i * 4]!, px[i * 4 + 1]!, px[i * 4 + 2]!));
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) { const a = own[y * w + x]!; for (const b of [own[y * w + x + 1]!, own[y * w + x + w]!]) if (a >= 0 && b >= 0 && a !== b) { c[a * n + b]!++; c[b * n + a]!++; } }
  return c;
}
export const nearestTone = (s: readonly Swatch[], l: V3, wl = WL) => { let m = 0, best = Infinity; s.forEach((t, i) => { const d = ((l[0] - t.center[0]) * wl) ** 2 + (l[1] - t.center[1]) ** 2 + (l[2] - t.center[2]) ** 2; if (d < best) { best = d; m = i; } }); return m; };

export function makeGroup(s: readonly Swatch[], tones: readonly number[]): Group {
  // 位置照取整成 8 位之后的颜色算：和画里真的那个颜色差一点点，色标就压不准它
  const order = [...tones].sort((a, b) => s[a]!.center[0] - s[b]!.center[0]), color = order.map((i) => rgba(s[i]!.center)), L = color.map((c) => ofRgba(c)[0]), lo = Math.max(0, Math.min(...L) - 0.1), hi = Math.min(1, Math.max(...L) + 0.1);
  const source: ColorRamp = { stops: color.map((c, i) => ({ t: (L[i]! - lo) / (hi - lo), rgba: c })), interp: "linear", space: "oklab" };
  return { tones: order, lo, hi, source };
}
export const rampTouched = (g: Group, r: ColorRamp) => JSON.stringify(r.stops) !== JSON.stringify(g.source.stops) || r.interp !== "linear";

/** 一起调：色标 i 从 from 变成 to，别的色标照同一个变法跟着（转同样的色相、饱和度同样的比例、明暗往同一边挪、先后不乱）。before = 开始拖那一刻的色带。 */
export function moveTogether(before: ColorRamp, i: number, to: string): ColorRamp {
  const r = structuredClone(before), f = ofRgba(before.stops[i]!.rgba), g = hexLab(to), cf = chroma(f), cg = chroma(g), da = cf > 0.004 && cg > 0.004 ? turn(hue(g) - hue(f)) : 0, k = Math.min(cg / Math.max(cf, 0.012), 4), s0 = Math.min(0.97, Math.max(0.03, f[0]));
  r.stops.forEach((s, j) => { if (j === i) { s.rgba = rgba(g); return; }
    const l = ofRgba(s.rgba), L = l[0] < s0 ? l[0] * g[0] / s0 : 1 - (1 - l[0]) * (1 - g[0]) / (1 - s0), c = chroma(l) < 0.004 ? 0 : chroma(l) * k, a = chroma(l) < 0.004 ? hue(g) : hue(l) + da; s.rgba = rgba(fit([L, c * Math.cos(a), c * Math.sin(a)])); });
  return r;
}

// ---- 烘成查找表 ----
export const LUT = 32;
/** 出了 sRGB 就收饱和度，明度和色相不动。 */
export function fit(l: V3): V3 { const L = Math.min(1, Math.max(0, l[0])); if (inGamut(toLin(L, l[1], l[2]))) return [L, l[1], l[2]]; let lo = 0, hi = 1; for (let i = 0; i < 10; i++) { const m = (lo + hi) / 2; if (inGamut(toLin(L, l[1] * m, l[2] * m))) lo = m; else hi = m; } return [L, l[1] * lo, l[2] * lo]; }
let grid: Uint8ClampedArray | null = null;

/** 色带那一步：OKLab 进、OKLab 出。 */
export function rampFn(g: Group, ramp: ColorRamp): (l: V3) => V3 {
  const span = g.hi - g.lo, stops = ramp.stops.map((s) => { const from = ofRgba(evaluateRamp(g.source, s.t)), to = ofRgba(s.rgba); from[0] = g.lo + s.t * span;
    const cf = chroma(from), ct = chroma(to), a = cf > 0.004 && ct > 0.004 ? hue(to) - hue(from) : 0, k = Math.min(ct / Math.max(cf, 0.02), 3); return { from, to, m: [Math.cos(a) * k, Math.sin(a) * k] as const }; });
  const n = stops.length, first = stops[0]!, last = stops[n - 1]!, { interp } = ramp;
  const ab = (s: typeof first, a: number, b: number): [number, number] => { const x = a - s.from[1], y = b - s.from[2]; return [s.to[1] + x * s.m[0] - y * s.m[1], s.to[2] + x * s.m[1] + y * s.m[0]]; };
  return ([L, a, b]) => {
    let nL: number, na: number, nb: number;
    if (L <= first.from[0] || n === 1 && L < first.from[0]) { const s = first.from[0], t = first.to[0]; nL = s > 0.05 ? L * t / s : t + L - s; [na, nb] = ab(first, a, b); }
    else if (L >= last.from[0]) { const s = last.from[0], t = last.to[0]; nL = s < 0.95 ? 1 - (1 - L) * (1 - t) / (1 - s) : t + L - s; [na, nb] = ab(last, a, b); }
    else { let i = 0; while (i < n - 2 && L > stops[i + 1]!.from[0]) i++; const p = stops[i]!, q = stops[i + 1]!; let u = (L - p.from[0]) / Math.max(1e-6, q.from[0] - p.from[0]); if (interp === "ease") u = u * u * (3 - 2 * u); if (interp === "constant") u = 0;
      const x = ab(p, a, b), y = ab(q, a, b); nL = p.to[0] + (q.to[0] - p.to[0]) * u; na = x[0] + (y[0] - x[0]) * u; nb = x[1] + (y[1] - x[1]) * u; }
    return fit([nL, na, nb]);
  };
}
/** 依次过 stages，烘成查找表。 */
export function bake(stages: readonly ((px: Uint8ClampedArray) => Uint8ClampedArray)[]): Uint8Array {
  if (!grid) { grid = new Uint8ClampedArray(LUT ** 3 * 4); const v = (i: number) => Math.round(i / (LUT - 1) * 255); let o = 0; for (let b = 0; b < LUT; b++) for (let g = 0; g < LUT; g++) for (let r = 0; r < LUT; r++) { grid.set([v(r), v(g), v(b), 255], o); o += 4; } }
  return new Uint8Array(stages.reduce((px, f) => f(px), grid).buffer);
}
/** 画里的颜色归堆（直方图、把手自动摆哪用）。own = 平涂的归属；边上混出来的不算。 */
export function cellsOf(px: Uint8ClampedArray, s: readonly Swatch[], own: Uint8Array | null): Cell[] {
  const m = new Map<number, number[]>();
  for (let i = 0; i < px.length; i += 4) { if (px[i + 3]! < 250 || own && own[i + 2] !== 255) continue;
    const k = (own ? own[i]! : 0) << 15 | px[i]! >> 3 << 10 | px[i + 1]! >> 3 << 5 | px[i + 2]! >> 3, c = m.get(k); if (c) { c[0]!++; c[1]! += px[i]!; c[2]! += px[i + 1]!; c[3]! += px[i + 2]!; } else m.set(k, [1, px[i]!, px[i + 1]!, px[i + 2]!]); }
  return [...m].map(([k, c]) => { const rgb = [1, 2, 3].map((j) => Math.round(c[j]! / c[0]!)) as V3; return { tone: own ? k >> 15 : nearestTone(s, lab(...rgb)), n: c[0]!, rgb }; });
}

export const MAX = 24;
/** 换颜色的那一遍。uFlat：归属是现成的一张图（哪两种颜色、各占多少）；不是 = 照离各个色块的远近软归属（同 experiments/20261215-recolor/recolor.py 的 groups）。没改过的组原样过。 */
export const RECOLOR_FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler3D;
uniform sampler2D uSrc, uOwn; uniform sampler3D uLut; uniform bool uFlat; uniform int uN; uniform float uGroups; uniform vec3 uFeat[${MAX}], uTone[${MAX}]; uniform int uGroup[${MAX}]; uniform bool uTouched[${MAX}], uShow[${MAX}], uPreview;
out vec4 o;
vec3 lin(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(vec3(.04045), c)); }
vec3 toLab(vec3 s) { vec3 c = lin(s);
  vec3 q = pow(max(vec3(dot(c, vec3(.4122214708, .5363325363, .0514459929)), dot(c, vec3(.2119034982, .6806995451, .1073969566)), dot(c, vec3(.0883024619, .2817188376, .6299787005))), 0.), vec3(1. / 3.));
  return vec3(dot(q, vec3(.2104542553, .7936177850, -.0040720468)), dot(q, vec3(1.9779984951, -2.4285922050, .4505937099)), dot(q, vec3(.0259040371, .7827717662, -.8086757660))); }
vec3 graded(vec3 c, int tone) { if (!uTouched[tone]) return c; vec3 p = (clamp(c, 0., 1.) * ${LUT - 1}. + .5) / ${LUT}.; p.z = (p.z + float(uGroup[tone])) / uGroups; return texture(uLut, p).rgb; }
/** 预览选区：m = 这个 texel 有多少归选着的颜色；不归的变成差不多一样的灰，白的、黑的选中了都看得出来。 */
vec3 shown(vec3 c, float m) { return uPreview ? mix(vec3(mix(dot(c, vec3(.2126, .7152, .0722)), .6, .8)), c, m) : c; }
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); vec4 t = texelFetch(uSrc, at, 0); vec3 c = t.rgb;
  if (uFlat) { vec4 w = texelFetch(uOwn, at, 0); int a = int(w.x * 255. + .5), b = int(w.y * 255. + .5);
    if (uTouched[a] || uTouched[b]) { vec3 r = c - mix(uTone[b], uTone[a], w.z); c = mix(graded(uTone[b] + r, b), graded(uTone[a] + r, a), w.z); }
    o = vec4(shown(c, w.z * float(uShow[a]) + (1. - w.z) * float(uShow[b])), t.a); return; }
  vec3 f = toLab(c) * vec3(${WL}, 1., 1.), d = vec3(0.); float sum = 0., m = 0.;
  for (int i = 0; i < uN; i++) { vec3 e = f - uFeat[i]; float q = dot(e, e) + 1e-6; q = 1. / (q * q); sum += q; if (uShow[i]) m += q; if (uTouched[i]) d += (graded(c, i) - c) * q; }
  o = vec4(shown(clamp(c + d / sum, 0., 1.), m / sum), t.a);
}`;
