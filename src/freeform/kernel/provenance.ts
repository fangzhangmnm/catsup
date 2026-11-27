// src/freeform/kernel/provenance.ts —— 列属性继承规则（第六十一刀甲；设计 ai-docs/20261127-freeform-base-provenance-and-inheritance.md 第三节；名字 user 2026-11-27 定）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十刀，原来是「来历 → 新行的值」那一套）；第六十一刀整个换掉（edited 2026-11-27 by Claude Opus 5.5）：
//   来历怎么推归中层（edit-mesh-core.ts）；这里只剩一张表——知道了来历之后，每一列的值怎么从老的带到新的。一列一行，按列名，写在这一处。不进文件。
// 前七行照老的 src/attr/reserved.ts 搬，没改（统筹）；select 是新加的一行。第三栏 differ（第六十一刀乙后，统筹 11-27）= 合并时不一样要不要说，只有 select 不说。表里没有的列（以后用户自己加的）走 DEFAULT_RULE：
//   合并时不一样就空着，凭空时空着；不许空着的列在凭空时照旧抛（抛在中层，一格不写之前）。

export type RuleDomain = "point" | "edge" | "face" | "corner";
/** 合并时取谁：都有才算 / 有一个就算 / 取第一个 / 一样就留、不一样就空着（表外的列）。 */
export type MergeRule = "all" | "any" | "first" | "sameOrEmpty";
/** 凭空长出来时：空着 / 跟旁边（挨着谁建的，照抄那一个）。 */
export type GrownRule = "empty" | "neighbour";
/** 合并时几行的值不一样，要不要记一句抱怨（mergedValuesDiffer）：说 / 不说。 */
export type DifferRule = "say" | "quiet";
export interface InheritanceRule { readonly domains: readonly RuleDomain[]; readonly column: string; readonly merge: MergeRule; readonly grown: GrownRule; readonly differ: DifferRule }

export const INHERITANCE_RULES: readonly InheritanceRule[] = Object.freeze(([
  { domains: ["edge"], column: "sharp_edge", merge: "all", grown: "empty", differ: "say" },              // 棱
  { domains: ["edge"], column: "smooth", merge: "all", grown: "empty", differ: "say" },                  // 平滑
  { domains: ["edge"], column: "soft", merge: "all", grown: "empty", differ: "say" },                    // 不画线
  { domains: ["edge"], column: "hide_edge", merge: "all", grown: "empty", differ: "say" },               // 藏
  { domains: ["edge"], column: "uv_seam", merge: "any", grown: "empty", differ: "say" },                 // 接缝
  { domains: ["face"], column: "hide_poly", merge: "all", grown: "empty", differ: "say" },               // 藏
  { domains: ["face"], column: "material_slot", merge: "first", grown: "neighbour", differ: "say" },     // 材质槽
  { domains: ["point", "edge", "face"], column: "select", merge: "any", grown: "empty", differ: "quiet" }, // 选中：并的时候不一样不抱怨（统筹 11-27）
] as InheritanceRule[]).map((r) => Object.freeze({ ...r, domains: Object.freeze([...r.domains]) })));

export const DEFAULT_RULE: Omit<InheritanceRule, "domains" | "column"> = Object.freeze({ merge: "sameOrEmpty", grown: "empty", differ: "say" });

/** 这种图元的这一列照哪一行规则。表外的 = DEFAULT_RULE。 */
export function ruleOf(domain: RuleDomain, column: string): Omit<InheritanceRule, "domains" | "column"> {
  for (const r of INHERITANCE_RULES) if (r.column === column && r.domains.includes(domain)) return r;
  return DEFAULT_RULE;
}
