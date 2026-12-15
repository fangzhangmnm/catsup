import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
import { Modifier, type ModifierParams, type ModifierResult } from "./modifier.ts";
export type SmoothByAngleParams = {
    readonly angle: number;
};
export declare class SmoothByAngleModifier extends Modifier<SmoothByAngleParams> {
    readonly type = "smooth_by_angle";
    readonly scope: "attributes";
    readonly geometryTypes: readonly string[];
    readonly origin: "rows-unchanged";
    readonly last = true;
    readonly params: ModifierParams<SmoothByAngleParams>;
    evaluate(input: AttributeTables, params: SmoothByAngleParams): ModifierResult;
}
/** 每条边吐出来的 sharp（一格 0 / 1）。死的边 = 0。 */
export declare function sharpByAngle(t: AttributeTables, angle: number): Uint8Array;
