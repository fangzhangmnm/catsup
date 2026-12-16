// minccino/providers/three/palette-snap.ts —— 「吸到屏幕的色板」这一步的算式，只有这一份。
// created 2026-12-16 by Claude Opus 5.5（屏幕和画风工单第 85 件；定义 = ai-docs/20261214-screen-and-look-workorder.md 第九节）
//
// 两处用它：平涂的面和地面（paper-shader.ts：底色 → 曲线 → 吸到色板 → 背光的格查影子表，直接输出色板里的颜色）；
// 描边那一遍的末尾（screen-pixel.ts：显示变换的保底，没照色板画的在这里收）。色板里的颜色再吸一次还是它自己。
// 两种色板：
//   · 一段亮度（uQLevels ≥ 2）：暗 → 亮等分成几档，按亮度落档（两色、四档灰）；抖动 = 档与档之间照 4×4 Bayer 过渡。
//   · 一批颜色（uQCount > 0）：吸到最近的那一个，远近在 OKLab 里量（sRGB 的数直接比会把蓝的影子吸成绿）；不抖动（抖动要挪颜色，已经是色板色的会被挪走）。
// 颜色都是 sRGB 的数（0–1）。
import * as THREE from "three";
import { okLabOf } from "../../recipe/colors.ts";
import { PALETTE_MAX, type PaletteShadow, type QuantizePost } from "../../recipe/index.ts";

/** quantIndex(c, curve, p) = 这个颜色落在色板的第几个（0 起；没有色板 = −1）；quantColor(i) = 第几个是什么颜色。bayerAt(p) = 这一格的抖动阈值（不抖动 = 0.5）。 */
export const PALETTE_SNAP_GLSL = /* glsl */`
  uniform int uQLevels, uQCount; uniform bool uQDither;
  uniform vec3 uQDark, uQLight;
  uniform vec3 uQColors[${PALETTE_MAX}], uQLab[${PALETTE_MAX}];
  float bayerAt(ivec2 p) {
    const float B[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
    return uQDither ? (B[(p.y & 3) * 4 + (p.x & 3)] + 0.5) / 16.0 : 0.5;
  }
  vec3 okLab(vec3 s) {
    vec3 c = mix(s / 12.92, pow((max(s, 0.0) + 0.055) / 1.055, vec3(2.4)), step(0.04045, s));
    vec3 m = vec3(dot(c, vec3(0.4122214708, 0.5363325363, 0.0514459929)), dot(c, vec3(0.2119034982, 0.6806995451, 0.1073969566)), dot(c, vec3(0.0883024619, 0.2817188376, 0.6299787005)));
    m = pow(max(m, 0.0), vec3(1.0 / 3.0));
    return vec3(dot(m, vec3(0.2104542553, 0.7936177850, -0.0040720468)), dot(m, vec3(1.9779984951, -2.4285922050, 0.4505937099)), dot(m, vec3(0.0259040371, 0.7827717662, -0.8086757660)));
  }
  int quantIndex(vec3 c, float curve, ivec2 p) {
    if (uQCount > 0) {
      vec3 l = okLab(clamp(c, 0.0, 1.0));
      l *= pow(max(l.x, 1e-3), curve - 1.0);   // 曲线只改明度，a、b 跟着同一个比例走（逐通道做伽马会把绿提成灰）
      int best = 0; float bd = 1e9;
      for (int i = 0; i < ${PALETTE_MAX}; i++) { if (i >= uQCount) break; vec3 d = l - uQLab[i]; float q = dot(d, d); if (q < bd) { bd = q; best = i; } }
      return best;
    }
    if (uQLevels < 2) return -1;
    vec3 L = vec3(0.299, 0.587, 0.114);
    float y = pow(clamp((dot(c, L) - dot(uQDark, L)) / max(dot(uQLight, L) - dot(uQDark, L), 1e-3), 0.0, 1.0), curve);   // 暗色 = 0、亮色 = 1；先过色阶量化曲线
    float n = float(uQLevels - 1);
    return int(min(floor(y * n + bayerAt(p)), n));
  }
  vec3 quantColor(int i) { return uQCount > 0 ? uQColors[i] : mix(uQDark, uQLight, float(i) / float(uQLevels - 1)); }`;

/** 影子表（平涂的面和地面用）：paletteShade(c, curve, steps) = 底色吸到色板、再照影子表往暗里走 steps 步。 */
export const PALETTE_SHADOW_GLSL = /* glsl */`
  ${PALETTE_SNAP_GLSL}
  uniform bool uPalShadow; uniform float uPalCurve; uniform int uPalShadowOf[${PALETTE_MAX}];
  /** 遮蔽多深才算背光（1 = 一点没挡、0 = 全挡；已经乘过遮蔽的强度）。0.75 = Opus 2026-12-16 看 0.45 / 0.6 / 0.75 三张图挑的，等 user 看。 */
  const float AO_IS_SHADOW = 0.75;
  vec3 paletteShade(vec3 c, float curve, int steps) {
    int i = quantIndex(c, curve, ivec2(gl_FragCoord.xy));
    for (int k = 0; k < 8; k++) { if (k >= steps) break; i = uPalShadowOf[i]; }
    return quantColor(i);
  }`;

const ch = (hex: number): [number, number, number] => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
export type PaletteUniforms = Record<"uQLevels" | "uQCount" | "uQDither" | "uQDark" | "uQLight" | "uQColors" | "uQLab", { value: any }>;
const vecs = (): any[] => Array.from({ length: PALETTE_MAX }, () => new THREE.Vector3());
export const paletteUniforms = (): PaletteUniforms => ({
  uQLevels: { value: 0 }, uQCount: { value: 0 }, uQDither: { value: false }, uQDark: { value: new THREE.Vector3() }, uQLight: { value: new THREE.Vector3(1, 1, 1) }, uQColors: { value: vecs() }, uQLab: { value: vecs() },
});
/** 照这一份量化填（null = 没有色板）。 */
export function setPaletteUniforms(u: PaletteUniforms, q: QuantizePost | null): void {
  u.uQLevels.value = q?.levels ?? 0; u.uQCount.value = q?.colors?.length ?? 0; u.uQDither.value = !!q?.dither;
  if (!q) return;
  u.uQDark.value.set(...ch(q.dark)); u.uQLight.value.set(...ch(q.light));
  q.colors?.forEach((c, i) => { u.uQColors.value[i].set(...ch(c)); u.uQLab.value[i].set(...okLabOf(c)); });
}

export type PaletteShadowUniforms = PaletteUniforms & Record<"uPalShadow" | "uPalCurve" | "uPalShadowOf", { value: any }>;
export const paletteShadowUniforms = (): PaletteShadowUniforms => ({ ...paletteUniforms(), uPalShadow: { value: false }, uPalCurve: { value: 1 }, uPalShadowOf: { value: new Int32Array(PALETTE_MAX) } });
export function setPaletteShadowUniforms(u: PaletteShadowUniforms, s: PaletteShadow | null): void {
  u.uPalShadow.value = s !== null;
  setPaletteUniforms(u, s?.palette ?? null);
  if (!s) return;
  u.uPalCurve.value = s.curve;
  s.shadows.forEach((v, i) => { u.uPalShadowOf.value[i] = v; });
}
