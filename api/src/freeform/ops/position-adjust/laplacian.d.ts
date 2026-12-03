import type { EditMesh } from "../../kernel/edit-mesh.ts";
import { type AdjustResult } from "./shared.ts";
export interface LaplacianOptions {
    readonly repeat: number;
    readonly lambdaFactor: number;
    readonly lambdaBorder: number;
    readonly axes: readonly [boolean, boolean, boolean];
    readonly preserveVolume: boolean;
}
export declare function smoothLaplacian(m: EditMesh, points: readonly number[], o: LaplacianOptions): AdjustResult & {
    readonly solved: boolean;
};
