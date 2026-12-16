import type { SnapWorld } from "../derived-data/snap-world/index.ts";
import type { UxItem } from "../look/ux/words.ts";
/** 高亮的是哪一样：从根下来的部件路径 + 那一份几何里的点 / 边 / 面和行号（拾取的 PickHit 就是这个形状）。
 *  motion（2026-12-09）= 那一行的哪一次出现（PickHit.motion、ElementRef.motion 原样交进来）；没有 = 存着的那一次。同一个行号可以出现两次，画在哪一次上看它。 */
export interface HighlightTarget {
    readonly path: readonly string[];
    readonly domain: "point" | "edge" | "face";
    readonly row: number;
    readonly motion?: Float64Array;
}
export declare function highlightAux(w: SnapWorld, hit: HighlightTarget, layerPath: readonly string[], role: "preselect" | "pick" | "remove"): UxItem[];
