// minccino/recipe/colors.ts —— 纸的深浅。created 2026-10-30 by Claude Opus 5.5（那时叫 preset/colors.ts）
// 选中的那一套标记色原来也在这里（MarkColors）；接口工单第 5 刀（2026-12-16，Claude Opus 5.5）起引擎不拿选中色：边、点的颜色跟着辅助几何来，面的颜色跟着标记来，谁盖谁在 src/look/ux/answer.ts。

/** 纸是深色的吗（相对亮度 < 0.35）：界面用夜间那套（面板底、图标、字一起换）。 */
export function isDarkPaper(paper: number): boolean {
  const ch = (v: number): number => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * ch((paper >> 16) & 255) + 0.7152 * ch((paper >> 8) & 255) + 0.0722 * ch(paper & 255) < 0.35;
}

/** OKLab（0xRRGGBB，sRGB）；和 providers/three/palette-snap.ts 里 shader 的 okLab 同一条算式：色板的这一份在 CPU 上算好。 */
export function okLabOf(hex: number): [number, number, number] {
  const [r, g, b] = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((v) => v / 255).map((s) => (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
