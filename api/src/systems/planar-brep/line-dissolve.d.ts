import type { PlanarBrepRead, PlanarBrepWrite } from "./base.ts";
import { type LineTrace } from "./line-trace.ts";
import type { Pending } from "./line-events.ts";
export declare function dissolution(r: PlanarBrepRead, points: ReadonlySet<number>, trace: LineTrace, todo: Pending): (w: PlanarBrepWrite) => void;
