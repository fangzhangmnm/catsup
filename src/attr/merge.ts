// attr/merge.ts —— 并成时取哪一个（两个内核共用；全仓按并成规则取值的代码只此一份）。created 2026-11-14 by Claude Opus 5.5（筑基第一步刀 1：从 mesh/columns.ts 原样搬来）。
import type { MergeRule } from "./column-def.ts";

/**
 * 并成时一列在几个来源上的值怎么取（一个数一组，或者一个角的 arity 个数一组）。返回取哪一个来源（−1 = 回缺省值）和来源之间是不是不一样（逐位比）。
 * first = 第 0 个；defaultIfMixed = 不一样就 −1；firstNonDefault = 第一个不全是 fill 的（全是 fill = 第 0 个）。
 */
export function pickMerged(rule: MergeRule, groups: readonly ArrayLike<number>[], fill: number): { at: number; mixed: boolean } {
  const same = (a: ArrayLike<number>, b: ArrayLike<number>): boolean => { for (let c = 0; c < a.length; c++) if (!Object.is(a[c], b[c])) return false; return true; };   // 逐位比
  const mixed = groups.some((g) => !same(g, groups[0]));
  if (rule === "first") return { at: 0, mixed };
  if (rule === "defaultIfMixed") return { at: mixed ? -1 : 0, mixed };
  const isFill = (g: ArrayLike<number>): boolean => { for (let c = 0; c < g.length; c++) if (!Object.is(g[c], fill)) return false; return true; };
  const i = groups.findIndex((g) => !isFill(g));
  return { at: i < 0 ? 0 : i, mixed };
}

/** 一个数的并成：几个来源上的值按规则名取一个（回缺省值 = fill）。和列走的是同一个 pickMerged。 */
export function mergeScalar(rule: MergeRule, values: readonly number[], fill: number): number {
  const { at } = pickMerged(rule, values.map((v) => [v]), fill);
  return at < 0 ? fill : values[at];
}
