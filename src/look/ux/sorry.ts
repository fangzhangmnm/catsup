// src/look/ux/sorry.ts —— 画风明写的取舍：这个词在这片画风里看不清，是有意的。一行一句为什么。
// created 2026-12-16 by Claude Opus 5.5（接口工单第 10 刀）。user 12-15：对比度的检查「不做硬规则，只做建议，而且可以explicit sorry，因为很多极端画风的话是得做一点取舍」。
// 只有建议单的脚本（scripts/ux-contrast.mts）读它，程序不 import。写了的不进单子。现在一条都没有：哪些算取舍由 user 看了单子定。
import type { UxWord } from "./words.ts";

/** look = 入口树那片叶子的 id（src/look/tree.ts）。 */
export interface Sorry { readonly look: string; readonly word: UxWord; readonly why: string }
export const SORRY: readonly Sorry[] = [];
