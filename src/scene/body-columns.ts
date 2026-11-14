// scene/body-columns.ts —— 一个硬表面身体里有好几个池（根 + 组）时，同名的列各池的声明必须一样（施工单 ai-docs/20261113-foundation-1-brep-attributes-workorder.md 3.10）。
// created 2026-11-14 by Claude Opus 5.5（筑基第一步刀 2a）。
// 为什么查：一个池看不见别的池，内核自己的 declare 只拦得住同一个池里的冲突；组拆开 / 炸开 / 并回去的时候各池的列要合到一处，同一个名字在两个池里意思不一样就合不成（登记册：同一个名字的意思永不变）。
// 谁查：打开文件（format/scene-doc.ts sceneFromDocument，不一样 = 整份拒开、不修不猜）+ 测试。以后给硬表面加用户列的动作要加到这个身体的所有池（3.10 后半句；现在还没有这样的动作）。
import { sameColumnDef, type ColumnDef } from "../attr/column-def.ts";
import type { BrepBody } from "./scene.ts";

/** 这个身体里各池声明对不上的列（空 = 都一样）。只看声明，不看数据。 */
export function bodyColumnClashes(body: BrepBody): string[] {
  const seen = new Map<string, { def: ColumnDef; where: string }>(), out: string[] = [];
  const pools = [{ where: "the root pool", cols: body.kernel.columnDefs() }, ...[...body.groups.values()].map((g) => ({ where: `group ${g.id}`, cols: g.kernel.columnDefs() }))];
  for (const { where, cols } of pools) for (const d of cols) {
    const s = seen.get(d.id);
    if (!s) seen.set(d.id, { def: d, where });
    else if (!sameColumnDef(s.def, d)) out.push(`column ${d.id} is declared differently in ${s.where} and ${where}`);
  }
  return out;
}
