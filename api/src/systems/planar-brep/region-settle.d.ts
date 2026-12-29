import type { PlanarBrepRead } from "./base.ts";
import type { Candidates, Edits } from "./settle-types.ts";
import type { LineTrace } from "./line-trace.ts";
export declare function faceRound(r: PlanarBrepRead, candidates: Candidates, trace: LineTrace, edit: Edits, dirty: Set<number>, erase: boolean, temporary?: ReadonlySet<number>): ((w: import("./base.ts").PlanarBrepWrite) => void) | undefined;
