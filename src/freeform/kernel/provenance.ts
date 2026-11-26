// src/freeform/kernel/provenance.ts —— 来历（大刀第四十刀；属性规程 ai-docs/20261112-attribute-protocol.md 第四、五节）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
// 原子造出东西时申报它是怎么来的；六列（点的位置、角的点 / 面 / 下一个、面的第一个角、边的两个点）之外的每一列填什么，只在这一个文件里照第五节算。
// 原子和操作不认识任何一列的名字：它们只交来历，拿回「新行该给哪些列什么数」。
// 这一刀做了的：新长（不指旁边）、删除、原样。翻面的「角按位置对应照抄」在原子里做到了——翻面不换角的行，角上每一列原样留着，这里不用算。
// 没做的（一块、一份、之间、并成、给定、新长指旁边）明着抛「还没做」，不悄悄当成新长。
// 声明（规程第二节：缺省值、跟不跟旁边、并成怎么取）新的表上没有地方放：表只记名字 / 类型 / 宽 / 能不能空着（lib/undo ColumnSpec）。
//   这一刀用得到的只有「缺省值」，而且只在「不可以空着的列」上用得到（可以空着的列，空着 = 缺省值，新行不给）。
//   下面 DECLARED_FILL 记的是转接（kernel-bridge.ts）原来认的那几列的缺省值，数照抄：选区 0（大刀第三十五刀）；边上五个标记 0、面上 hide_poly 0、material_slot −1
//   （src/attr/reserved.ts 的 fill；这里不 import 它，抄数）。别的不可以空着、又没有声明的列：要加行 = 抛（一格不写），和转接一样。声明以后放哪，报统筹定。
import type { ArrayTable } from "../../../lib/undo/index.ts";

export type Domain = "point" | "edge" | "face" | "corner";
/** 规程第四节的七种，加删除。of / near 都是这一类东西在表里的行号。 */
export type Provenance =
  | { readonly kind: "原样" }
  | { readonly kind: "一块"; readonly of: number }
  | { readonly kind: "一份"; readonly of: number }
  | { readonly kind: "之间"; readonly of: readonly number[]; readonly weights: readonly number[] }
  | { readonly kind: "并成"; readonly of: readonly number[] }
  | { readonly kind: "新长"; readonly near?: number }
  | { readonly kind: "给定"; readonly values: Readonly<Record<string, readonly number[]>> }
  | { readonly kind: "删除" };
export const NEW_GROWN: Provenance = Object.freeze({ kind: "新长" });

/** 六列：原子自己写，来历不管。 */
export const STRUCTURE: Readonly<Record<Domain, readonly string[]>> = Object.freeze({
  point: Object.freeze(["position"]), corner: Object.freeze(["point", "face", "next"]), face: Object.freeze(["corner"]), edge: Object.freeze(["point"]),
});
/** 声明了缺省值的列（见文件头）。键 = 挂在哪；值 = 列名 → 缺省值。 */
const DECLARED_FILL: Readonly<Record<Domain, Readonly<Record<string, number>>>> = Object.freeze({
  point: Object.freeze({ select: 0 }),
  edge: Object.freeze({ select: 0, sharp_edge: 0, smooth: 0, soft: 0, hide_edge: 0, uv_seam: 0 }),
  face: Object.freeze({ select: 0, hide_poly: 0, material_slot: -1 }),
  corner: Object.freeze({}),
});

function notYet(kind: string): never { throw new Error(`provenance: ${kind} is not done yet (big knife 40 does 新长 without a neighbour, 删除, 原样)`); }

/** 声明的缺省值；没声明 = undefined。写值（不走来历）拿它判「写的是不是缺省值、空着的格现在是什么」。 */
export function declaredFill(domain: Domain, name: string): number | undefined {
  return Object.prototype.hasOwnProperty.call(DECLARED_FILL[domain], name) ? DECLARED_FILL[domain][name] : undefined;
}
/** 新行的这一列给什么：可以空着的列空着就是缺省值（交回 null = 「空着」）；不可以空着的列照声明；没声明 = undefined。 */
function fillOf(domain: Domain, name: string, optional: boolean): number | null | undefined {
  return optional ? null : declaredFill(domain, name);
}

/**
 * 给一张表加 provs.length 行时，六列之外每一列给什么（交给 addRows 的 values，不含六列）。
 * 新长（不指旁边）= 缺省值：可以空着的列不给（空着）；不可以空着的列照声明给；没声明 = 抛（`<domain>.<列> cannot be empty …`，表一格没动）。
 * 别的来历 = 抛「还没做」。
 */
export function newRowValues(t: ArrayTable, domain: Domain, provs: readonly Provenance[]): Record<string, number[]> {
  for (const p of provs) {
    if (p.kind !== "新长") notYet(p.kind === "删除" || p.kind === "原样" ? `${p.kind} for a new row` : p.kind);
    if (p.near !== undefined) notYet("新长 with a neighbour");
  }
  const out: Record<string, number[]> = {};
  if (!provs.length) return out;
  for (const c of t.columns()) {
    if (STRUCTURE[domain].includes(c.name) || c.optional) continue;
    const fill = fillOf(domain, c.name, false);
    if (fill === undefined || fill === null) throw new Error(`provenance: ${domain}.${c.name} cannot be empty and has no declared default, so a new ${domain} (新长) has nothing to take`);
    out[c.name] = new Array<number>(provs.length * (c.width ?? 1)).fill(fill);
  }
  return out;
}
