export interface Pt {
    readonly x: number;
    readonly y: number;
}
export interface Pt3 {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}
/** 共面容差 τ 出厂值 = 10 µm（老内核同名常数照抄；user 2026-10-24「10um够就10um」）。 */
export declare const COPLANAR_TOL_DEFAULT: number;
export declare function ptKey3(p: Pt3): string;
export declare function dist3(a: Pt3, b: Pt3): number;
export declare const sub3: (a: Pt3, b: Pt3) => Pt3;
export declare const add3: (a: Pt3, b: Pt3) => Pt3;
export declare const scale3: (a: Pt3, s: number) => Pt3;
export declare const dot3: (a: Pt3, b: Pt3) => number;
export declare const cross3: (a: Pt3, b: Pt3) => Pt3;
export declare const len3: (a: Pt3) => number;
export declare function normalize3(a: Pt3): Pt3;
/** 平面：单位法向 n + 距离 d（n·p = d）。canonical：n 首个非微小分量为正。 */
export interface PlaneParams {
    readonly n: Pt3;
    readonly d: number;
}
export declare function canonicalPlane(nRaw: Pt3, d: number): PlaneParams;
export declare function distToPlane(p: Pt3, pl: PlaneParams): number;
/** 确定性正交基：同一 canonical 平面每次算出同一 (u,v)。 */
export declare function planeBasis(pl: PlaneParams): {
    u: Pt3;
    v: Pt3;
};
/** 点在环内（奇偶规则；跨越判定用精确 orient2dD——边界上未定义，调用方自己保证离边界有距离）。 */
export declare function pointInRing(p: Pt, ring: readonly Pt[]): boolean;
/** 2D 定向（任意 double 输入）：c 在有向线 a→b 的左边 +1、右边 −1、共线 0。 */
export declare function orient2dD(a: Pt, b: Pt, c: Pt): -1 | 0 | 1;
export type Xform = readonly [number, number, number, number, number, number, number, number, number, number, number, number];
export declare const applyPt: (m: Xform, p: Pt3) => Pt3;
export declare const applyDir: (m: Xform, d: Pt3) => Pt3;
/** 3×4 仿射变换的逆；不可逆（线性那一块的行列式是 0）= null。（2026-12-11 Claude Opus 5.5：transform.ts、hierarchy-items.ts、create.ts、selection-marks 各抄过一份，新写的用这一份。） */
export declare function invertXform(m: ArrayLike<number>): Xform | null;
/** 线性那一块是不是「旋转 × 等比缩放」（可以带镜像）：交回 { s = 缩放倍数, det 的正负 }；不是（不等比、带切变）= null。 */
export declare function conformalOf(m: ArrayLike<number>): {
    readonly s: number;
    readonly sign: 1 | -1;
} | null;
/** 射线∩平面（n·p=d）；近平行 → null。 */
export declare function rayPlane(origin: Pt3, dir: Pt3, n: Pt3, d: number): Pt3 | null;
/** 过 anchor 沿 axisDir 的直线上，最接近射线 (r0,rd) 的点（两线公垂）；近平行 → null。 */
export declare function closestOnAxis(anchor: Pt3, axisDir: Pt3, r0: Pt3, rd: Pt3): Pt3 | null;
