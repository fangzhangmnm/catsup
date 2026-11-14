// attr/report.ts —— 报告的形状：哪些图元的哪几列，值不是干干净净照来历得来的（两个内核共用）。created 2026-11-14 by Claude Opus 5.5（筑基第一步刀 1：从 mesh/columns.ts 原样搬来）。
// 内核只如实报告；这列数是什么意思、对不上算不算坏了，归用它的那一层（规程 ai-docs/20261112-attribute-protocol.md 第六节）。

/** 角上的列这一次对不上的样子：mixed = 并成时来源之间不一样；missing = 取不到（哪张来源都没有这个点 / 旧面切不出三角形）。两样都有记 missing。 */
export type CornerOdd = "mixed" | "missing";
/** 一张面在一次来历里「对不上」的列：面上的列 → 各个来源的值（来源的先后 = 来历里的先后）；角上的列 → 对不上 / 取不到。 */
export interface OddFace {
  readonly face: ReadonlyMap<string, readonly number[]>;
  readonly corner: ReadonlyMap<string, CornerOdd>;
}
/** 一条边在一次来历里「对不上」的列（并成时来源之间不一样）：列 → 各个来源的值（来源的先后 = 来历里的先后）。和面上的列同形。 */
export interface OddEdge { readonly edge: ReadonlyMap<string, readonly number[]> }
