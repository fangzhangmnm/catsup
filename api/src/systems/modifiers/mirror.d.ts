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
    /** 镜像面：存着的点不穿过它，面上的点不离开它（考古 ai-docs/talks/20261207-mirror-cut-weld-archaeology.md 第三节，user 10-28 的 R1、R3）。 */
    clipPlanes(params: MirrorParams): readonly {
        readonly axis: 0 | 1 | 2;
    }[];
    evaluate(input: AttributeTables, params: MirrorParams): ModifierResult;
}
