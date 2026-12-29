import type { Grid, PlanarBrepRead } from "./base.ts";
import type { Candidates } from "./settle-types.ts";
import { type Surface } from "./region-plane.ts";
import type { Boundary } from "./region-boundary.ts";
export declare function affected(r: PlanarBrepRead, candidates: Candidates, group: number, edges: Iterable<number>, into: Set<number>): void;
export interface Patch {
    s: Surface;
    edges: Set<number>;
    faces: Set<number>;
    grow: Set<number>;
}
/** 区域在外圈凸包内，投影两次最多各偏 τ。外圈内的枝要接到外面，必经边界点；
 *  外圈本身不会被剥掉。因此只需这里收全内部和边界，外侧不靠截口猜是否闭合。 */
export declare function patches(r: PlanarBrepRead, candidates: Candidates, group: number): {
    jobs: Map<string, Patch>;
    collect: (s: Surface, points: Grid[]) => Patch;
};
type Collect = ReturnType<typeof patches>["collect"];
export declare function seekGrowth(r: PlanarBrepRead, drawn: Set<number>, collect: Collect, candidates: Candidates, old: Map<number, Boundary>): void;
export {};
