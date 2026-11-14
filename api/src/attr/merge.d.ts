import type { MergeRule } from "./column-def.ts";
/**
 * 并成时一列在几个来源上的值怎么取（一个数一组，或者一个角的 arity 个数一组）。返回取哪一个来源（−1 = 回缺省值）和来源之间是不是不一样（逐位比）。
 * first = 第 0 个；defaultIfMixed = 不一样就 −1；firstNonDefault = 第一个不全是 fill 的（全是 fill = 第 0 个）。
 */
export declare function pickMerged(rule: MergeRule, groups: readonly ArrayLike<number>[], fill: number): {
    at: number;
    mixed: boolean;
};
/** 一个数的并成：几个来源上的值按规则名取一个（回缺省值 = fill）。和列走的是同一个 pickMerged。 */
export declare function mergeScalar(rule: MergeRule, values: readonly number[], fill: number): number;
