// minccino/recipe/colors.ts —— 纸的深浅。created 2026-10-30 by Claude Opus 5.5（那时叫 preset/colors.ts）
// 选中的那一套标记色原来也在这里（MarkColors）；接口工单第 5 刀（2026-12-16，Claude Opus 5.5）起引擎不拿选中色：边、点的颜色跟着辅助几何来，面的颜色跟着标记来，谁盖谁在 src/look/ux/answer.ts。

/** 纸是深色的吗（相对亮度 < 0.35）：界面用夜间那套（面板底、图标、字一起换）。 */
export function isDarkPaper(paper: number): boolean {
  const ch = (v: number): number => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * ch((paper >> 16) & 255) + 0.7152 * ch((paper >> 8) & 255) + 0.0722 * ch(paper & 255) < 0.35;
}
