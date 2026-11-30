import type { MeshView } from "../kernel/edit-mesh.ts";
export declare const SIMILAR_TYPES: readonly ["pointNormal", "pointFaces", "pointEdges", "edgeLength", "edgeDirection", "edgeFaces", "edgeFaceAngle", "edgeSeam", "edgeSharp", "faceMaterial", "faceArea", "faceSides", "facePerimeter", "faceNormal", "faceCoplanar"];
export type SimilarType = typeof SIMILAR_TYPES[number];
export type SimilarCompare = "equal" | "greater" | "less";
export declare const kindOfSimilar: (t: SimilarType) => "point" | "edge" | "face";
/** 网格之外要读的几列（胶水递进来）：边是不是接缝、是不是棱，面的材质槽（没写 = null）。 */
export interface SimilarColumns {
    readonly seam: (e: number) => boolean;
    readonly sharp: (e: number) => boolean;
    readonly material: (f: number) => number | null;
}
/** 交回这一种里没选着、和样本相似的行（升序）。selected = 这一种现在选着的（至少一个）；candidates = 这一种所有活着的。 */
export declare function selectSimilar(m: MeshView, type: SimilarType, compare: SimilarCompare, threshold: number, selected: readonly number[], candidates: readonly number[], cols: SimilarColumns): number[];
