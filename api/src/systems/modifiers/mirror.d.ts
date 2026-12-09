import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
import { Modifier, type ModifierParams, type ModifierResult } from "./modifier.ts";
/** keep（2026-12-09，参数的号 1.1.0，修改器收尾，试行）：存着的那一半在镜像面的哪一侧（positive = 那个坐标是正的一侧）。这个函数照镜不看它；
 *  夹住、新造的几何落到另一侧、改轴和打开时重切看它。1.0.0 写的条目没有这一格：读成 positive（现在「加对称」不点哪一侧时的默认），物件设置窗口里照这个显示、能改。 */
export type MirrorParams = {
    readonly axis: "x" | "y" | "z";
    readonly keep?: "positive" | "negative";
};
/** 留哪一侧：没写 = positive（见上）。 */
export declare const mirrorKeep: (p: {
    readonly keep?: unknown;
}) => "positive" | "negative";
export declare class MirrorModifier extends Modifier<MirrorParams> {
    readonly type = "mirror";
    readonly scope: "attributes";
    readonly geometryTypes: readonly string[];
    readonly origin: "each-from-one";
    readonly params: ModifierParams<MirrorParams>;
    /** 镜像面：存着的点不穿过它，面上的点不离开它（考古 ai-docs/talks/20261207-mirror-cut-weld-archaeology.md 第三节，user 10-28 的 R1、R3）。 */
    clipPlanes(params: MirrorParams): readonly {
        readonly axis: 0 | 1 | 2;
        readonly keep: 1 | -1;
    }[];
    evaluate(input: AttributeTables, params: MirrorParams): ModifierResult;
}
