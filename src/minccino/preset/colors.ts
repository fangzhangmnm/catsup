// minccino/preset/colors.ts —— 画风的颜色：三个底色（墨 / 纸 / 警示）+ 选中的那一套标记色（每个画风写明）。created 2026-10-30 by Claude Opus 5.5
// edited 2026-12-02 by Claude Opus 5.5（UX 表第 39 件之后；user「选中颜色应该是画风配置的不是推断的」，范围 user 选「选中这一套全写明」、视图「选中色」选「换整组」）：
//   以前（2026-10-30）每个画风只写四个颜色，选中的面 / 悬停 = 强调色往白里提（lift / markColors）；现在选中、Active Selection、悬停的面 / 边 / 点
//   每个画风在预设里写明（Preset.marks），这里不推任何颜色。强调色退了。
//   · 刮擦将删、检查 = 警示（不属于选中这一套；视图「选中色」那一组可以连这两个一起让开）；
//   · 背景 = 纸（有环境图的画风背景是那片天，纸只给字的底板 / 界面日夜两档用）。
// 视图 ☰「选中色」（MarkAccent）= 整组换掉选中的那一套；画风标了 ownMarks 的（1-bit / Tron）不换。
export interface StyleColors {
  /** 墨：线稿线、结构线、描边、字、顶点小点（sRGB）。 */
  readonly ink: number;
  /** 纸：背景、字的底板；深浅决定界面用日间还是夜间那套（sRGB）。 */
  readonly paper: number;
  /** 警示：刮擦将删、检查（sRGB）。 */
  readonly warn: number;
}

/** 选中的那一套标记色（sRGB），每个画风写明（Preset.marks），视图「选中色」的每个选项也写明一整组。 */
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
