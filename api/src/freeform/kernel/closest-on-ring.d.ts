export interface ClosestOnRing {
    /** 多边形上最近的那一点（米）。 */
    readonly point: readonly [number, number, number];
    /** 位置沿法向投到平面上之后落在多边形里面（含边界）。 */
    readonly inside: boolean;
    /** 位置到最近的那一点的距离（米）。 */
    readonly distance: number;
}
/** P 里前 m 个点（三个数一个点）围成的多边形上，离 at 最近的那一点。不到三个点、没有面积 = null。 */
export declare function closestOnRing(P: ArrayLike<number>, m: number, at: ArrayLike<number>): ClosestOnRing | null;
