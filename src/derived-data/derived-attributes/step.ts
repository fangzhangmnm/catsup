// src/derived-data/derived-attributes/step.ts —— 「存着的 attribute → 别人看到的 attribute」这一串里的一步长什么样；一样东西的清单从哪来。
// created 2026-12-07 by Claude Fable 5.2（修改器工单 ai-docs/20261207-modifier-workorder.md 第 2 刀；形状 = 工单第六节的提案）。
// derived attributes 只认识这里的四样。它不认识修改器、不认识任何一个 property 的名字：清单由别家交的 StepSource 读出来
//   （修改器系统 src/systems/modifiers 交一个；以后角色的姿势是另一家交的另一个）。
import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";

/** 这一步给的来历到哪一档。事先声明；交的结果要照这一档（对不上 = derived attributes 抛）。 */
export type OriginGrade =
  | "rows-unchanged"   // 行原样不动（只挪点：姿势）。每种图元的来历都是 null
  | "each-from-one"    // 每一行照着一个（mirror）。活着的每一行的来历都 ≥ 0
  | "has-new-rows"     // 有新造的行（细分）。来历可以是 −1
  | "none";            // 给不出来历（布尔这一类）

/** 一步交的：吐出来的整份表，和每种图元每一行的来历。 */
export interface StepResult {
  readonly tables: AttributeTables;
  /** 吐出来的这种图元每一行照着吃进来的哪一行（凭空 = −1）。null = 这种图元的行原样不动。 */
  origin(domain: string): Int32Array | null;
}

/** 一步。evaluate 是纯函数：只读吃进来的这一份。 */
export interface Step {
  readonly origin: OriginGrade;
  evaluate(input: AttributeTables): StepResult;
}

/** 一样东西的清单从哪来：读哪几个 property、怎么读成一步一步。 */
export interface StepSource {
  /** 读的 property（顶上那一层的键）。哪一个被写过 = 这样东西重算。 */
  readonly keys: ReadonlySet<string>;
  /** 这样东西现在的清单，照先后。没有 = 空。只许读。 */
  stepsOf(reader: AssetReader, asset: Guid): readonly Step[];
}
