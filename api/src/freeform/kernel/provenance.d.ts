export type RuleDomain = "point" | "edge" | "face" | "corner";
/** 合并时取谁：都有才算 / 有一个就算 / 取第一个 / 一样就留、不一样就空着（表外的列）。 */
export type MergeRule = "all" | "any" | "first" | "sameOrEmpty";
/** 凭空长出来时：空着 / 跟旁边（挨着谁建的，照抄那一个）。 */
export type GrownRule = "empty" | "neighbour";
/** 合并时几行的值不一样，要不要记一句抱怨（mergedValuesDiffer）：说 / 不说。 */
export type DifferRule = "say" | "quiet";
export interface InheritanceRule {
    readonly domains: readonly RuleDomain[];
    readonly column: string;
    readonly merge: MergeRule;
    readonly grown: GrownRule;
    readonly differ: DifferRule;
}
export declare const INHERITANCE_RULES: readonly InheritanceRule[];
export declare const DEFAULT_RULE: Omit<InheritanceRule, "domains" | "column">;
/** 这种图元的这一列照哪一行规则。表外的 = DEFAULT_RULE。 */
export declare function ruleOf(domain: RuleDomain, column: string): Omit<InheritanceRule, "domains" | "column">;
