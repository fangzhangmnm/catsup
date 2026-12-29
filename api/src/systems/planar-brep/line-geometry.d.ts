import type { Grid, Plane, Segment } from "./base.ts";
import type { Fraction, RationalPoint } from "./settle-types.ts";
export declare const R: 20, T: 10, L: 4503599627370496;
export declare const RR: bigint;
export declare const squared: (a: Grid, b: Grid) => bigint;
export declare const compare: (a: Grid, b: Grid) => number;
export declare const near: (p: Grid, [a, b]: Segment) => boolean;
export declare function fraction(n: bigint, d: bigint): Fraction;
export declare const ZERO: Fraction, ONE: Fraction;
export declare const order: (a: Fraction, b: Fraction) => number;
export declare const reverse: (t: Fraction) => Fraction;
/** a + (b−a)t，反向片段也一样。 */
export declare const between: (a: Fraction, b: Fraction, t: Fraction) => Fraction;
export declare function project(p: Grid, [a, b]: Segment): Fraction;
/** 格点加三个 [0,1) 余数。同一点用不同的锚和分母算出来也有相同的键。 */
export interface Goal {
    readonly floor: Grid;
    readonly offset: RationalPoint;
}
export declare function goal(anchor: Grid, offset: RationalPoint): Goal;
export declare const goalKey: (g: Goal) => string;
/** 端点对闭段的四种情形由点边事件处理，剩下只有公垂线两足都在开段里。 */
export declare function crossing([a, b]: Segment, [c, d]: Segment): {
    at: Goal;
    s: Fraction;
    t: Fraction;
} | null;
export declare function constraint([a, b, c]: Plane): {
    den: bigint;
    height2: (p: Grid) => bigint;
    limit: bigint;
    previous: bigint;
};
export type Constraint = ReturnType<typeof constraint>;
/** 先试可共用的旧点，再试所在格的角，最后穷举目标 r 内。三个方向共用一个分母比距离。
 *  格点优先不增加任何一面的最大偏差，再比偏离目标多少、最大面偏差和格序。 */
export declare function chooseGrid(g: Goal, lines: readonly Segment[], planes: readonly Constraint[], existing: Iterable<Grid>): Grid;
