// minccino/recipe/colors.ts —— 选中的那一套标记色的形状、纸的深浅。created 2026-10-30 by Claude Opus 5.5（那时叫 preset/colors.ts）
// edited 2026-12-02 by Claude Opus 5.5（UX 表第 39 件之后；user「选中颜色应该是画风配置的不是推断的」）：选中、Active Selection、悬停的面 / 边 / 点每个画风写明，这里不推任何颜色。
// edited 2026-12-10 by Claude Opus 5.5（画风工单第 2 刀）：画风写明的那一套住颜色轴（contract/look.ts 的 LookSelection）；墨 / 纸 / 警示三个底色的表退了（墨没人读；纸 = 环境的背景色，警示 = 选中那一套里的 warn）。
// 视图「选中色」（MarkAccent）= 整组换掉选中的那一套；颜色轴标了 keep 的（1-bit / Tron）不换。

/** 选中的那一套标记色（sRGB）。 */
export interface MarkColors {
  readonly faceSelected: number;
  /** Active Selection 那一个面（UX 表第 39 件）。 */
  readonly faceActive: number;
  readonly faceHover: number;
  readonly edgeSelected: number;
  readonly edgeActive: number;
  readonly pointSelected: number;
  readonly pointActive: number;
}

/** 有标记色的材质槽（面的淡出、边的淡出 / 隐线不在这：它们跟底色走）。 */
export type MarkColorSlot = keyof MarkColors | "edgeHot" | "edgeWarn";

/** 纸是深色的吗（相对亮度 < 0.35）：界面用夜间那套（面板底、图标、字一起换）。 */
export function isDarkPaper(paper: number): boolean {
  const ch = (v: number): number => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * ch((paper >> 16) & 255) + 0.7152 * ch((paper >> 8) & 255) + 0.0722 * ch(paper & 255) < 0.35;
}
