import type { EditMesh } from "../../kernel/edit-mesh.ts";
import { type AdjustResult, type V3 } from "./shared.ts";
export type StraightenLine = "best_fit" | "ends" | V3;
export interface StraightenOptions {
    readonly line: StraightenLine;
    readonly origin?: V3;
    readonly groups: "connected" | "together";
    readonly influence: number;
}
export declare function straighten(m: EditMesh, points: readonly number[], edges: readonly number[], o: StraightenOptions): AdjustResult;
