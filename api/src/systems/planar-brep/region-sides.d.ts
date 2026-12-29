import type { Grid, PlanarBrepRead } from "./base.ts";
import { type Boundary, type Result } from "./region-boundary.ts";
import type { LineTrace } from "./line-trace.ts";
export declare function orient(r: PlanarBrepRead, old: Map<number, Boundary>, results: Result[], trace: LineTrace, facing: (x: Result, b: Boundary) => boolean, viewer?: Grid): void;
