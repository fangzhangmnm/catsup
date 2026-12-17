// experiments/20261217-recolor-prototype/gamut.ts —— OKLab → 线性 sRGB、在不在 sRGB 里、编码。从 materials.ts 分出来的（balance.ts 也要）。created 2026-12-17 by Claude Opus 5.5
import type { V3 } from "./palette.ts";
export const toLin = (L: number, a: number, b: number): V3 => { const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3; return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]; };
export const inGamut = (c: V3) => c[0] >= -1e-4 && c[1] >= -1e-4 && c[2] >= -1e-4 && c[0] <= 1.0001 && c[1] <= 1.0001 && c[2] <= 1.0001;
export const enc = (c: number) => { c = Math.min(1, Math.max(0, c)); return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055; };
