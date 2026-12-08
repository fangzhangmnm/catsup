import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
/** 这一步给的来历到哪一档。事先声明；交的结果要照这一档（对不上 = derived attributes 抛）。 */
export type OriginGrade = "rows-unchanged" | "each-from-one" | "has-new-rows" | "none";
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
