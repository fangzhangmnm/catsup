import type { EditMesh } from "../../kernel/edit-mesh.ts";
import { type AdjustResult } from "./shared.ts";
export interface CircleOptions {
    readonly fit: "best" | "inside";
    /** 米；没给 = 拟合出来的半径。 */
    readonly radius?: number;
    readonly regular: boolean;
    /** 弧度，整个圆转多少。 */
    readonly angle: number;
    readonly influence: number;
}
export declare function makeCircle(m: EditMesh, points: readonly number[], edges: readonly number[], faces: readonly number[], o: CircleOptions): AdjustResult;
