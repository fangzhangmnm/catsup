import type { StepResult } from "../../derived-data/derived-attributes/step.ts";
import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
import type { ModifierResult } from "./modifier.ts";
/** 吃进来的表 + 修改器交的 → 吐出来的整份表和每种图元的来历（derived attributes 的「一步」交的样子）。by = 修改器的名字（只用在抛的那句话里）。 */
export declare function carried(input: AttributeTables, result: ModifierResult, by: string): StepResult;
