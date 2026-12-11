import type { EditMesh } from "../../kernel/edit-mesh.ts";
import { type AdjustResult, type V3 } from "./shared.ts";
export type FlattenPlane = "best_fit" | "normal" | V3;
export interface FlattenOptions {
    readonly plane: FlattenPlane;
    readonly origin?: V3;
    readonly groups: "connected" | "together";
    readonly influence: number;
}
export declare function flatten(m: EditMesh, points: readonly number[], edges: readonly number[], o: FlattenOptions): AdjustResult;
