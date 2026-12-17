// experiments/20261217-recolor-prototype/palette.ts —— 从一张画里取出几个色块、每个 texel 归哪几个色块、改一个色块画怎么变。
// created 2026-12-17 by Claude Opus 5.5（绘制工单第 77 刀）。算法 = experiments/20261215-recolor/recolor.py 照搬（OKLab、明度的权重压到 0.35）；改了一头要改另一头，对拍 = run.mjs。
// 不认识模型、不认识界面：进来的是字节，出去的是色块的中心和一段 GLSL。
export type V3 = [number, number, number];
const WL = 0.35;
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
/** sRGB 的三个字节 → OKLab。 */
export function lab(r: number, g: number, b: number): V3 {
  const R = lin(r / 255), G = lin(g / 255), B = lin(b / 255);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
export const hexLab = (h: string): V3 => lab(parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16));
/** OKLab → "#rrggbb"。色块的中心是画里颜色的中位数，基本都在 sRGB 里，出去的一点点直接夹。 */
export function labHex([L, a, b]: V3): string {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const enc = (c: number) => { c = Math.min(1, Math.max(0, c)); return Math.round((c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055) * 255).toString(16).padStart(2, "0"); };
  return "#" + enc(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s) + enc(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s) + enc(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s);
}

/** 一个色块：feat = 分组用的中心（明度压过），center = 这一组颜色的中位数（给人看的、改颜色时的起点），share = 占多少。 */
export interface Swatch { readonly feat: V3; readonly center: V3; readonly share: number }
const d2 = (a: V3, b: V3) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
const nearest = (c: readonly V3[], f: V3) => { let n = 0, best = Infinity; for (let i = 0; i < c.length; i++) { const d = d2(c[i]!, f); if (d < best) { best = d; n = i; } } return n; };
const farthest = (fs: readonly V3[], score: (f: V3) => number) => { let n = 0, best = -1; fs.forEach((f, i) => { const d = score(f); if (d > best) { best = d; n = i; } }); return fs[n]!; };

/** 取 k 个色块。rgba 里 alpha 是 0 的不算。 */
export function swatchesOf(rgba: Uint8ClampedArray, k: number): Swatch[] {
  const labs: V3[] = [];
  for (let i = 0; i < rgba.length; i += 4) if (rgba[i + 3]! > 0) labs.push(lab(rgba[i]!, rgba[i + 1]!, rgba[i + 2]!));
  const feats = labs.map((l): V3 => [l[0] * WL, l[1], l[2]]);
  const step = Math.max(1, Math.floor(feats.length / 20000)), sample = feats.filter((_, i) => i % step === 0);
  const mean: V3 = [0, 0, 0]; for (const f of sample) for (let j = 0; j < 3; j++) mean[j]! += f[j]! / sample.length;
  let c: V3[] = [farthest(sample, (f) => d2(f, mean))];
  while (c.length < k) { const now = c; c = [...now, farthest(sample, (f) => Math.min(...now.map((x) => d2(f, x))))]; }
  for (let it = 0; it < 40; it++) {
    const sum = c.map(() => [0, 0, 0, 0]);
    for (const f of sample) { const s = sum[nearest(c, f)]!; s[0]! += f[0]; s[1]! += f[1]; s[2]! += f[2]; s[3]!++; }
    c = c.map((x, i) => { const s = sum[i]!; return s[3] ? [s[0]! / s[3]!, s[1]! / s[3]!, s[2]! / s[3]!] : x; });
  }
  const members: V3[][] = c.map(() => []); feats.forEach((f, i) => members[nearest(c, f)]!.push(labs[i]!));
  const median = (v: number[]) => { v.sort((a, b) => a - b); const h = v.length >> 1; return v.length % 2 ? v[h]! : (v[h - 1]! + v[h]!) / 2; };
  return c.map((feat, i) => ({ feat, share: members[i]!.length / labs.length, center: [0, 1, 2].map((j) => median(members[i]!.map((l) => l[j]!))) as V3 }))
    .filter((s) => s.share > 0).sort((a, b) => b.share - a.share);
}
/** 一个颜色主要归哪个色块。 */
export const ownerOf = (s: readonly Swatch[], r: number, g: number, b: number) => { const l = lab(r, g, b); return nearest(s.map((x) => x.feat), [l[0] * WL, l[1], l[2]]); };

export const MAX_SWATCHES = 12;
/** 换颜色的那一遍：每个 texel 照离各个色块的远近软归属（和 recolor.py 的 groups / change / rgb 同式）。 */
export const RECOLOR_FS = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uSrc; uniform int uN; uniform vec3 uFeat[${MAX_SWATCHES}], uFrom[${MAX_SWATCHES}], uTo[${MAX_SWATCHES}]; uniform bool uEdited[${MAX_SWATCHES}];
out vec4 o;
vec3 lin(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(vec3(.04045), c)); }
vec3 enc(vec3 c) { c = clamp(c, 0., 1.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(vec3(.0031308), c)); }
vec3 toLab(vec3 s) { vec3 c = lin(s);
  vec3 q = pow(max(vec3(dot(c, vec3(.4122214708, .5363325363, .0514459929)), dot(c, vec3(.2119034982, .6806995451, .1073969566)), dot(c, vec3(.0883024619, .2817188376, .6299787005))), 0.), vec3(1. / 3.));
  return vec3(dot(q, vec3(.2104542553, .7936177850, -.0040720468)), dot(q, vec3(1.9779984951, -2.4285922050, .4505937099)), dot(q, vec3(.0259040371, .7827717662, -.8086757660))); }
vec3 toLin(vec3 l) { vec3 q = vec3(l.x + .3963377774 * l.y + .2158037573 * l.z, l.x - .1055613458 * l.y - .0638541728 * l.z, l.x - .0894841775 * l.y - 1.2914855480 * l.z); q = q * q * q;
  return vec3(dot(q, vec3(4.0767416621, -3.3077115913, .2309699292)), dot(q, vec3(-1.2684380046, 2.6097574011, -.3413193965)), dot(q, vec3(-.0041960863, -.7034186147, 1.7076147010))); }
bool inside(vec3 l) { vec3 r = toLin(l); return all(greaterThanEqual(r, vec3(-1e-4))) && all(lessThanEqual(r, vec3(1.0001))); }
void main() {
  vec4 t = texelFetch(uSrc, ivec2(gl_FragCoord.xy), 0); vec3 l = toLab(t.rgb), f = l * vec3(${WL}, 1., 1.), n = l; float sum = 0.; float w[${MAX_SWATCHES}]; bool any = false;
  for (int i = 0; i < uN; i++) { vec3 d = f - uFeat[i]; float q = dot(d, d) + 1e-6; w[i] = 1. / (q * q); sum += w[i]; }
  for (int i = 0; i < uN; i++) if (uEdited[i]) { any = true;
    vec3 s = uFrom[i], g = uTo[i]; float cs = length(s.yz), ct = length(g.yz), a = (ct > 1e-6 ? atan(g.z, g.y) : 0.) - (cs > 1e-6 ? atan(s.z, s.y) : 0.), k = min(ct / max(cs, .02), 3.);
    float s0 = clamp(s.x, .05, .95), L = l.x < s0 ? l.x * g.x / s0 : 1. - (1. - l.x) * (1. - g.x) / (1. - s0);
    vec2 ab = mat2(cos(a), sin(a), -sin(a), cos(a)) * l.yz * k;
    n += (vec3(L, ab) - l) * w[i] / sum; }
  if (!any) { o = vec4(t.rgb, 1.); return; }
  n.x = clamp(n.x, 0., 1.);
  if (!inside(n)) { float lo = 0., hi = 1.; for (int i = 0; i < 14; i++) { float m = (lo + hi) * .5; if (inside(vec3(n.x, n.yz * m))) lo = m; else hi = m; } n.yz *= lo; }   // 出了 sRGB 就收饱和度
  o = vec4(enc(toLin(n)), 1.);
}`;
