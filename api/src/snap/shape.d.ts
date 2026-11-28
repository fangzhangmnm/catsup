import type { Guid } from "../../lib/asset-workpiece/index.ts";
export interface ElementRef {
    readonly asset: Guid;
    readonly domain: "point" | "edge" | "face";
    readonly row: number;
}
export interface SnapShape {
    readonly asset: Guid;
    /** 点：position = 米，xyz；row = 点那张表的行号。 */
    readonly points: {
        readonly count: number;
        readonly position: Float64Array;
        readonly row: Int32Array;
    };
    /** 线段：ends = 两头在 points 里的下标；row = 边那张表的行号。 */
    readonly segments: {
        readonly count: number;
        readonly ends: Int32Array;
        readonly row: Int32Array;
    };
    /** 面：第 i 张的环 = loop[loopStart[i] .. loopStart[i + 1])，points 里的下标；plane = nx ny nz d（n·p = d）；planar = 1 / 0；row = 面那张表的行号。 */
    readonly faces: {
        readonly count: number;
        readonly loopStart: Int32Array;
        readonly loop: Int32Array;
        readonly plane: Float64Array;
        readonly planar: Uint8Array;
        readonly row: Int32Array;
    };
    /** 三角形：corners = 三个角在 points 里的下标；face = 在 faces 里的下标（按面的先后排，同一张面的挨着）。 */
    readonly tris: {
        readonly count: number;
        readonly corners: Int32Array;
        readonly face: Int32Array;
    };
    /** 共面容差，米。 */
    readonly coplanarTol: number;
}
