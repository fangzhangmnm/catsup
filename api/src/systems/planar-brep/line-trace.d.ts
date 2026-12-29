import type { Domain, PlanarBrepRead, Reference, SplitPoint } from "./base.ts";
import type { Merged } from "./merge-points.ts";
import type { FaceChange, FaceImage, Fraction, Origin, Target, Trace } from "./settle-types.ts";
export declare function combined(origins: readonly Origin[]): Origin;
export interface Strand {
    readonly added?: "draw" | "image" | "intersection" | "temporary";
    readonly origin: Origin;
    readonly points: readonly [Origin, Origin];
    readonly lo: Fraction;
    readonly hi: Fraction;
    readonly start: Fraction;
    readonly end: Fraction;
    readonly smooth?: boolean;
}
export declare const strand: (origin: Origin, points: Strand["points"], smooth?: boolean) => Strand;
export declare function flipped(s: Strand): Strand;
export declare class LineTrace {
    readonly target: Target;
    readonly points: Map<number, Origin>;
    readonly edges: Map<number, Strand[]>;
    readonly corners: Map<number, Origin>;
    readonly incoming: Map<number, number>;
    readonly faces: Map<number, FaceChange>;
    readonly holes: Map<number, Origin>;
    readonly images: Map<number, FaceImage>;
    readonly removed: Record<Domain, number[]>;
    readonly cleared: Reference[];
    readonly initial: Record<Domain, number>;
    readonly moved: Set<number>;
    readonly generated: Set<number>;
    mergedPoints: number;
    lostFaces: number;
    constructor(r: PlanarBrepRead, target: Target);
    copy(index: number): Origin;
    priority(p: number): number;
    line(r: PlanarBrepRead, e: number): Strand[];
    remove(d: Domain, rows: Iterable<number>): void;
    /** 切之前取每一侧的两个角。切之后沿 next 找新角，桥的两次经过分开算。 */
    beforeCut(r: PlanarBrepRead, e: number, ts: readonly Fraction[]): (w: PlanarBrepRead, cuts: readonly SplitPoint[]) => void;
    /** 并点这一对做完就接报告。刚删的行还读得到两头，下一对可能又换了行。 */
    merged(w: PlanarBrepRead, from: number, into: number, m: Merged): void;
    finish(rounds: number): Trace;
}
