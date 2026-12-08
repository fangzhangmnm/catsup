import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
import { Modifier, type ModifierParams, type ModifierResult } from "./modifier.ts";
export type SubdivisionParams = {
    readonly levels: number;
};
export declare class SubdivisionModifier extends Modifier<SubdivisionParams> {
    readonly type = "subdivision";
    readonly scope: "attributes";
    readonly geometryTypes: readonly string[];
    readonly origin: "has-new-rows";
    readonly params: ModifierParams<SubdivisionParams>;
    /** 分一级 = 每个角一个四边形，之后每一级四倍（照表的行数估，含死的行）。 */
    outputRows(input: AttributeTables, params: SubdivisionParams): {
        readonly [domain: string]: number;
    };
    evaluate(input: AttributeTables, params: SubdivisionParams): ModifierResult;
}
