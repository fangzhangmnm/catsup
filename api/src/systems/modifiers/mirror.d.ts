import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
import { Modifier, type ModifierParams, type ModifierResult } from "./modifier.ts";
export type MirrorParams = {
    readonly axis: "x" | "y" | "z";
};
export declare class MirrorModifier extends Modifier<MirrorParams> {
    readonly type = "mirror";
    readonly scope: "attributes";
    readonly geometryTypes: readonly string[];
    readonly origin: "each-from-one";
    readonly params: ModifierParams<MirrorParams>;
    evaluate(input: AttributeTables, params: MirrorParams): ModifierResult;
}
