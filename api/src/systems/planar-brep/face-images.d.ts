import type { Grid, PlanarBrepRead, PlanarBrepWrite } from "./base.ts";
import type { FaceImage, Origin, Source } from "./settle-types.ts";
import { type LineTrace } from "./line-trace.ts";
export declare function sources(origin: Origin): Source[];
export declare function imagePlan(r: PlanarBrepRead, image: FaceImage, check: (p: Grid) => void): (w: PlanarBrepWrite, points: Map<string, number>, trace: LineTrace) => void;
