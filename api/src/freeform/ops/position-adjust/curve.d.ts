import type { EditMesh } from "../../kernel/edit-mesh.ts";
import { type AdjustResult } from "./shared.ts";
export interface CurveOptions {
    readonly interpolation: "cubic" | "linear";
    readonly regular: boolean;
    readonly boundaries: boolean;
    /** none = 都挪；extrude = 只许往点法向那一侧挪（只鼓出来）；indent = 只许往里挪。 */
    readonly restriction: "none" | "extrude" | "indent";
    readonly influence: number;
}
export declare function curve(m: EditMesh, points: readonly number[], o: CurveOptions): AdjustResult;
