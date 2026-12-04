import type { SnapWorld } from "../derived-data/snap-world/index.ts";
import type { AuxItem } from "../look/aux.ts";
/** 高亮的是哪一样：从根下来的部件路径 + 那一份几何里的点 / 边 / 面和行号（拾取的 PickHit 就是这个形状）。 */
export interface HighlightTarget {
    readonly path: readonly string[];
    readonly domain: "point" | "edge" | "face";
    readonly row: number;
}
export declare function highlightAux(w: SnapWorld, hit: HighlightTarget, layerPath: readonly string[], role: "preselect" | "pick" | "remove"): AuxItem[];
