import type { PlanarBrepRead } from "./base.ts";
import { type Flat, type Surface } from "./region-plane.ts";
export declare const edgeOf: (arc: number) => number;
export declare const directed: (r: PlanarBrepRead, edge: number, p: number) => number;
export declare const start: (r: PlanarBrepRead, arc: number) => number;
export type Ring = number[];
export type Cell = Ring[];
export interface Graph {
    cells: Cell[];
    left: Map<number, number>;
}
export declare function projection(r: PlanarBrepRead, s: Surface): {
    from: (arc: number) => Flat;
    turns: (arcs: Ring, next: Map<number, number>) => void;
    area: (loop: Ring) => bigint;
};
export declare function regions(r: PlanarBrepRead, s: Surface, edges: Iterable<number>, omit?: ReadonlySet<number>): Graph;
/** 段上从右到左穿过时，该来源的绕数加一。沿对偶图深搜，回退时撤掉这条边的变化。
 *  到达一块区域只抄实际覆盖它的来源。桥的两侧在同一区，不跨。 */
export declare function coverage(graph: Graph, boundaries: Map<number, Ring[]>): number[][];
