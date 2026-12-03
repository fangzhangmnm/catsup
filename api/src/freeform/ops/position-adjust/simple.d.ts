import type { EditMesh } from "../../kernel/edit-mesh.ts";
import { type AdjustResult, type V3 } from "./shared.ts";
export declare function toSphere(m: EditMesh, points: readonly number[], o: {
    readonly factor: number;
    readonly center?: V3;
}): AdjustResult;
export declare function smoothPoints(m: EditMesh, points: readonly number[], o: {
    readonly factor: number;
    readonly repeat: number;
    readonly axes: readonly [boolean, boolean, boolean];
}): AdjustResult;
export declare function randomize(m: EditMesh, points: readonly number[], o: {
    readonly offset: number;
    readonly uniform: number;
    readonly normal: number;
    readonly seed: number;
}): AdjustResult;
