import type { AssetReader, AssetTouched, DocumentChangeSubscription, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { type AttributeTables } from "../../utilities/attribute-tables/index.ts";
import { DerivedData, type DerivedDataInput, type DerivedDataList, type DerivedDataSubscription } from "../base.ts";
import type { StepSource } from "./step.ts";
export type { OriginGrade, Step, StepResult, StepSource } from "./step.ts";
/** 一个定义的那一份。 */
export interface DerivedAttributesOf {
    /** 回得到存着的那一份：从头数，每一步给的来历都是「行原样不动」或者「每一行照着一个」的最长那一段的结果。 */
    readonly traceable: AttributeTables;
    /** 最后那一份：清单走完的结果。和 traceable 是同一个对象 = 没有「有新造的行」的步骤。 */
    readonly final: AttributeTables;
    /** 这一份表的这种图元每一行的来历：存着的哪一行（回不到 = −1）。null = 行原样不动（行号就是存着的行号）。 */
    origin(which: "traceable" | "final", domain: string): Int32Array | null;
    /** 位移换算（修改器工单第 4 刀）：这一份表的这种图元的每一行 = 存着的那一行照这个矩阵摆过去的样子（整串的乘起来的）。一行 12 个数，3 × 4、一行一行排。
     *  回不到存着的行（来历 −1）那 12 格是 0。null = 每一行都在存着的那一行原来的地方。 */
    motion(which: "traceable" | "final", domain: string): Float64Array | null;
}
type Src = {
    readonly reader: AssetReader;
    subscribeChanges(want: {
        readonly json?: boolean;
        readonly tables?: boolean;
        readonly rows?: boolean;
    }): DocumentChangeSubscription;
    readonly derived: DerivedDataList;
};
/** 一份文档上的 derived attributes = 一样派生数据（名单上叫 DerivedAttributes）。一个定义一份。
 *  听谁 = 文档模型的表、清单从哪来的那几个 property；怎么派生 = 没有步骤原样递过去，有步骤照清单一步一步算。 */
export declare class DerivedAttributes extends DerivedData<Guid, DerivedAttributesOf> {
    #private;
    /** 账：交出去的表哪里写过（见文件头）。别的派生数据 listen(它, …)，拿到的是一样东西一个 AssetTouched。
     *  subscribe({ rows: true }) = 这一本账还要行号（TableTouched.rowsTouched）；下游各有一本，各说各的。 */
    readonly tablesTouched: DerivedDataInput<ReadonlyMap<Guid, AssetTouched>> & {
        subscribe(want?: {
            readonly rows?: boolean;
        }): DerivedDataSubscription<ReadonlyMap<Guid, AssetTouched>>;
    };
    constructor(src: Src, sources?: readonly StepSource[]);
    protected compute(g: Guid): DerivedAttributesOf;
    protected photo(v: DerivedAttributesOf): Json;
}
