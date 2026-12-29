import type { Grid, PlanarBrepRead } from "./base.ts";
import { type Surface } from "./region-plane.ts";
import { type Cell, type Ring } from "./region-graph.ts";
export interface Boundary {
    face: number;
    s: Surface;
    key: Grid[];
    loops: Cell;
    corners: Map<number, number>;
    holes: Map<number, number>;
}
export interface Result {
    s: Surface;
    key: Grid[];
    loops: Cell;
    from: Boundary[];
    settled: boolean;
    front?: boolean;
}
export declare function sequence(a: Grid[], b: Grid[]): number;
export declare function ringKey(r: PlanarBrepRead, loop: Ring): Grid[];
export declare function identity(r: PlanarBrepRead, loops: Cell): string;
export declare function boundary(r: PlanarBrepRead, f: number): Boundary;
export declare function sourceOrder(a: Boundary, b: Boundary): number;
