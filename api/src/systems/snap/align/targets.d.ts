import { type Pt3 } from "../../../utilities/exact-math/vec3.ts";
import type { PointerFrame, Viewport } from "../../../view/pointer-frame.ts";
import type { Live, LivePart } from "../../../derived-data/snap-world/live.ts";
import { type Constraint, type ToolTarget } from "./solve.ts";
import type { HandView, Own } from "./occlusion.ts";
export interface TargetQuery {
    readonly L: Live;
    readonly pf: PointerFrame;
    readonly vp: Viewport;
    readonly x: number;
    readonly y: number;
    readonly radiusPx: number;
    readonly eps: {
        point: number;
        edge: number;
        line: number;
    };
    readonly plane: {
        readonly n: Pt3;
        readonly d: number;
    };
    readonly basis?: {
        u: Pt3;
        v: Pt3;
    } | null;
    readonly anchor?: Pt3 | null;
    readonly alignSources?: readonly Pt3[] | null;
    readonly chargedEdges?: readonly {
        a: Pt3;
        b: Pt3;
    }[] | null;
    readonly toolTargets?: readonly ToolTarget[] | null;
    readonly xrayPoints?: readonly Pt3[] | null;
    readonly lines?: boolean;
    readonly hand: HandView;
    /** 点挨着哪几张面（occlusion.ts adjacencyOf）。 */
    readonly adj: (lp: LivePart) => {
        facesOfPoint(i: number): Int32Array;
    };
    /** 候选的点 / 线起点 → 自己挨着的面（填进来给遮挡用）。 */
    readonly own: WeakMap<object, Own>;
}
export declare function buildTargets(q: TargetQuery): Constraint[];
