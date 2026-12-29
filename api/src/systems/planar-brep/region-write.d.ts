import type { Grid, PlanarBrepRead, PlanarBrepWrite } from "./base.ts";
import { type LineTrace } from "./line-trace.ts";
import { type Boundary, type Result } from "./region-boundary.ts";
export declare function writeRegions(r: PlanarBrepRead, old: Map<number, Boundary>, results: Result[], trace: LineTrace, viewer?: Grid): ((w: PlanarBrepWrite) => void) | undefined;
