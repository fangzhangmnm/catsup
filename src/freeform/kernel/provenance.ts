// src/freeform/kernel/provenance.ts —— 来历（大刀第四十刀；属性规程 ai-docs/20261112-attribute-protocol.md 第四、五节）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
// 原子造出东西时申报它是怎么来的；六列（点的位置、角的点 / 面 / 下一个、面的第一个角、边的两个点）之外的每一列填什么，只在这一个文件里照第五节算。
// 原子和操作不认识任何一列的名字：它们只交来历，拿回「新行该给哪些列什么数」。
// 这一刀做了的：新长（不指旁边）、删除、原样。翻面的「角按位置对应照抄」在原子里做到了——翻面不换角的行，角上每一列原样留着，这里不用算。
// 没做的（一块、一份、之间、并成、给定、新长指旁边）明着抛「还没做」，不悄悄当成新长。
// 表里没有默认数（user 定的）：空着 = 「没有」（没选、没有这个标记、没指定）。内核认得名字的那几列（选区、边上五个标记、hide_poly、material_slot）一律可以空着，
//   新长的行在这些列上空着；「关」只有空着这一种写法，不存 0 或 −1（统筹 11-26 审地基 A）。
//   不可以空着的列（不管认不认得名字）：新长的行拿不到值 = 抛（一格不写），和转接一样。
import type { ArrayTable } from "../../../lib/undo/index.ts";

export type Domain = "point" | "edge" | "face" | "corner";
/** 规程第四节的七种，加删除。of / near 都是这一类东西在表里的行号。kind 是英文的标识符，规程里的中文叫法在每行后面（统筹 11-26 审地基 E）。 */
export type Provenance =
  | { readonly kind: "unchanged" }                                                                           // 原样
  | { readonly kind: "piece"; readonly of: number }                                                          // 一块（原来的 X）
  | { readonly kind: "copy"; readonly of: number }                                                           // 一份（原来的 X）
  | { readonly kind: "between"; readonly of: readonly number[]; readonly weights: readonly number[] }         // 之间（X₁ 占 w₁…）
  | { readonly kind: "merged"; readonly of: readonly number[] }                                              // 并成（X₁、X₂…，有先后）
  | { readonly kind: "grown"; readonly near?: number }                                                       // 新长（可以指一个「旁边」）
  | { readonly kind: "given"; readonly values: Readonly<Record<string, readonly number[]>> }                 // 给定（值由调用方交）
  | { readonly kind: "deleted" };                                                                            // 删除
export const NEW_GROWN: Provenance = Object.freeze({ kind: "grown" });

/** 六列：原子自己写，来历不管。 */
export const STRUCTURE: Readonly<Record<Domain, readonly string[]>> = Object.freeze({
  point: Object.freeze(["position"]), corner: Object.freeze(["point", "face", "next"]), face: Object.freeze(["corner"]), edge: Object.freeze(["point"]),
});

function notYet(kind: string): never { throw new Error(`provenance: ${kind} is not done yet (big knife 40 does grown without a neighbour, deleted, unchanged)`); }

/**
 * 给一张表加 provs.length 行时，六列之外每一列给什么（交给 addRows 的 values，不含六列）。
 * 新长（不指旁边）= 空着：可以空着的列不给；不可以空着的列 = 抛（`<domain>.<列> cannot be empty …`，表一格没动）。
 * 别的来历 = 抛「还没做」。
 */
export function newRowValues(t: ArrayTable, domain: Domain, provs: readonly Provenance[]): Record<string, number[]> {
  for (const p of provs) {
    if (p.kind !== "grown") notYet(p.kind === "deleted" || p.kind === "unchanged" ? `${p.kind} for a new row` : p.kind);
    if (p.near !== undefined) notYet("grown with a neighbour");
  }
  const out: Record<string, number[]> = {};
  if (!provs.length) return out;
  for (const c of t.columns()) {
    if (STRUCTURE[domain].includes(c.name) || c.optional) continue;
    throw new Error(`provenance: ${domain}.${c.name} cannot be empty, so a new ${domain} (grown) has nothing to take`);
  }
  return out;
}
