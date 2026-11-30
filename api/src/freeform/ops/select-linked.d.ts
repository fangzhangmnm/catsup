import type { MeshView } from "../kernel/edit-mesh.ts";
export type LinkedFrom = {
    readonly point: number;
} | {
    readonly edge: number;
} | {
    readonly face: number;
};
export declare function selectLinked(m: MeshView, from: LinkedFrom): {
    domain: "point" | "edge" | "face";
    rows: number[];
};
