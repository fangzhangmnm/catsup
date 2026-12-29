import type { SpatialIndex } from "../../derived-data/spatial-index/index.ts";
import type { Grid, PlanarBrepRead, Segment } from "./base.ts";
import type { Fraction } from "./settle-types.ts";
import { type Constraint } from "./line-geometry.ts";
import type { LineTrace } from "./line-trace.ts";
export interface Pair {
    from: number;
    into: number;
}
interface Cut {
    at: Grid;
    t: Fraction;
    point?: number;
}
export interface Cuts {
    edge: number;
    cuts: Cut[];
}
export interface Round {
    pairs: Pair[];
    splits: Cuts[];
    kind: string;
}
export declare class Pending {
    readonly points: Set<number>;
    readonly edges: Set<number>;
    readonly before: Map<number, Grid>;
    readonly touched: Set<number>;
    readonly planes: Map<number, readonly {
        den: bigint;
        height2: (p: Grid) => bigint;
        limit: bigint;
        previous: bigint;
    }[]>;
    readonly arrivals: Map<number, {
        at: Grid;
        limit: bigint;
    }[]>;
    touch(p: number): void;
}
export declare function segment(r: PlanarBrepRead, e: number): Segment;
/** 一张面在本轮只算一次。沿圈标主人，边的多个使用者（含桥的两次）都参与。 */
export declare function faceLimits(r: PlanarBrepRead): (c: number) => Constraint;
/** 当前还没有折面。碰到挪出原平面的点整条拒绝，绝不把原有面拍平。 */
export declare function checkPlanes(r: PlanarBrepRead, todo: Pending): void;
export declare function events(r: PlanarBrepRead, index: SpatialIndex, trace: LineTrace, todo: Pending): Round;
export {};
