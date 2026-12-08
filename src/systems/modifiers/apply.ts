// src/systems/modifiers/apply.ts —— 应用（modifier.apply）时算到哪：从存着的那一份起，照先后跑完给的几步。
// created 2026-12-08 by Claude Opus 5.5（修改器工单 ai-docs/20261207-modifier-workorder.md 第 5 刀）。
// 写回不在这里：结果整份交给管那种几何的那一家（经 APIRegistry 照几何类型找 replaceAll，./commands.ts）——
//   多边形网格的规矩在每一条元婴的命令之后查，角和面只能在同一条命令里一起加，所以写回只能是那一家的一条命令。
import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
import type { Step } from "../../derived-data/derived-attributes/step.ts";

/** 从存着的那一份起，照先后跑完给的几步，交最后那一份表。 */
export function runSteps(stored: AttributeTables, steps: readonly Step[]): AttributeTables {
  let cur = stored;
  for (const s of steps) cur = s.evaluate(cur).tables;
  return cur;
}
