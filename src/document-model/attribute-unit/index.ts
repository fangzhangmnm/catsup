// src/document-model/attribute-unit/index.ts —— attribute-unit（列的单位）：元婴里管「每一列是哪一种、带量纲的数是什么单位」的那一层（上岸表第 97 件）。
// created 2026-11-29 by Claude Fable 5.2。
// user 11-29：「一个数据类型要不要带单位，我觉得要……归元婴，而且不是geometry type，而是加一个attribute-unit的规则，在geometry type下面，也许是和引用 命令这些平行」。
// 位置：元婴里，几何类型的下面，和管引用的（src/document-model/dependency）、底层的命令（src/document-model/asset-commands）并排。
// 只 import src/document-model/asset-workpiece、src/document-model/undo 的类型和度量衡小库（src/utilities/units）。
//
// 定了的（user 11-29）：
//   列的种类七种：bool、enum、index、floatWithUnit、intWithUnit、genericFloat、genericInt（以后可能有 string）。
//   只有带量纲的数（floatWithUnit / intWithUnit）要单位；无量纲是明写的一句单位；单位那句话必须是度量衡小库登记过的。
//   几何类型的真相列能要求单位，要求的是一类量（比如长度）；文件里写的是哪一句，读的一方就照那一句读。
//   已经有数的列，单位不能直接改写。
// 分工：
//   一列是哪一种、它的 of / unit / names，写在这一列自己的声明里（ColumnSpec，src/document-model/undo/arrays.ts）；声明的样子（哪种带哪几栏、枚举的数在不在名字表里）由容器当场查。
//   这一层查容器不认的那一件：unit 是不是登记过的（ATTRIBUTE_UNIT_RULE，落定前查这一步新加的列，打开文件时整份查）。
//   列的声明建了就不改，所以「已经有数的列单位不能直接改写」不用另拦；换单位的那个明着的动作现在没有人用，没有做。
import type { AssetChange, AssetChanges, AssetReader, Guid, Rule, RuleProblem } from "../asset-workpiece/index.ts";
import type { ColumnSpec, ColumnType } from "../undo/index.ts";
import { unitEntry, type Quantity } from "../../utilities/units/index.ts";

export type { ColumnType } from "../undo/index.ts";
/** 列的种类，照 user 定的先后。 */
export const COLUMN_TYPES: readonly ColumnType[] = Object.freeze(["bool", "enum", "index", "floatWithUnit", "intWithUnit", "genericFloat", "genericInt"] as const);
/** 这一种带不带单位。 */
export const hasUnit = (type: ColumnType): boolean => type === "floatWithUnit" || type === "intWithUnit";
/** 这一列是哪一类量：带量纲、单位登记过 = 那一类；别的（不带单位的种类、单位没登记）= null。几何类型要求「这一列必须是长度」时问它。 */
export function quantityOf(spec: ColumnSpec): Quantity | null { return hasUnit(spec.type) ? unitEntry(spec.unit)?.quantity ?? null : null; }

export const ATTRIBUTE_UNIT_RULE_NAME = "attribute-unit";
function unitProblem(domain: string, spec: ColumnSpec): string | null {
  if (!hasUnit(spec.type) || unitEntry(spec.unit)) return null;
  return `${domain}.${spec.name}: unit ${JSON.stringify(spec.unit)} is not a registered unit`;
}
/** 一样东西：a = 这一步的差里它那一份（null = 从头查）。第一处毛病，没有 = null。列的声明不改，所以照差查只看这一步新加的表和新加的列。 */
function checkOne(r: AssetReader, guid: Guid, a: AssetChange | null): string | null {
  for (const domain of r.domains(guid)) {
    const t = r.table(guid, domain)!;
    const all = a === null || a.tablesAdded.includes(domain), added = all ? null : a.tables.get(domain)?.columnsAdded;
    if (!all && !added?.length) continue;
    for (const spec of t.columns()) {
      if (!all && !added!.includes(spec.name)) continue;
      const d = unitProblem(domain, spec);
      if (d) return d;
    }
  }
  return null;
}
/** 规矩：带量纲的列写的单位是度量衡小库登记过的。changes = null 从头查全部；不是 = 只查这一步新加的表和列。 */
export const ATTRIBUTE_UNIT_RULE: Rule = Object.freeze({
  name: ATTRIBUTE_UNIT_RULE_NAME,
  check(r: AssetReader, ch: AssetChanges | null): readonly RuleProblem[] {
    const out: RuleProblem[] = [];
    if (ch === null) {
      for (const g of [...r.guids()].sort()) { const d = checkOne(r, g, null); if (d) out.push({ rule: ATTRIBUTE_UNIT_RULE_NAME, guid: g, detail: d }); }
      return out;
    }
    for (const [g, a] of ch.assets) {
      if (!a.tables.size && !a.tablesAdded.length) continue;
      if (!r.has(g)) continue;
      const d = checkOne(r, g, a);
      if (d) out.push({ rule: ATTRIBUTE_UNIT_RULE_NAME, guid: g, detail: d });
    }
    return out;
  },
});
