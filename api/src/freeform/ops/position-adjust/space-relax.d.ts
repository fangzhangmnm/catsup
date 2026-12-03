import type { EditMesh } from "../../kernel/edit-mesh.ts";
import { type AdjustResult } from "./shared.ts";
export type Interpolation = "cubic" | "linear";
/** 等距：每一串照弧长等分（闭合的首尾接上算一圈），点挪到过原来这些点的样条上对应的地方。 */
export declare function spaceEvenly(m: EditMesh, edges: readonly number[], o: {
    readonly interpolation: Interpolation;
    readonly influence: number;
}): AdjustResult;
/** 松弛：每一遍把隔一个的点挪到「过两侧结点的样条上对应的地方」和原来位置的正中，两种分法交替；做 iterations 遍。 */
export declare function relax(m: EditMesh, edges: readonly number[], o: {
    readonly interpolation: Interpolation;
    readonly iterations: number;
    readonly regular: boolean;
}): AdjustResult;
