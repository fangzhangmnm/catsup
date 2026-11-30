import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
export interface Viewport {
    w: number;
    h: number;
}
export interface Ray {
    origin: Pt3;
    dir: Pt3;
}
export interface ScreenPt {
    x: number;
    y: number;
}
/** 容差集（本帧自己的量纲）：point/edge/line/combo = 求解器候选 ε；hit = 实体拾取；snap = 取点基准；planeNear = 近擦膜；tap/drag = 手势判定。 */
export interface EpsSet {
    point: number;
    edge: number;
    line: number;
    combo: number;
    hit: number;
    snap: number;
    planeNear: number;
    tap: number;
    drag: number;
}
export interface PointerFrame {
    ray(x: number, y: number, vp: Viewport): Ray;
    distTo(x: number, y: number, p: Pt3, vp: Viewport): number;
    distToSeg(x: number, y: number, a: Pt3, b: Pt3, vp: Viewport, infinite?: boolean): {
        d: number;
        t: number;
    };
    distBetween(p: Pt3, q: Pt3, vp: Viewport): number;
    distToRing(x: number, y: number, ring: readonly Pt3[], vp: Viewport): number;
    dirCos(x: number, y: number, anchor: Pt3, dirs: readonly Pt3[], vp: Viewport): (number | null)[];
    viewDir(p: Pt3): Pt3;
    /** 从 p 沿 viewDir(p) 到射线原点（眼睛 / 手）的距离，米；正交 = Infinity。遮挡判定只算 p 和它之间的面。 */
    viewDistance(p: Pt3): number;
    forward(): Pt3;
    eps?(vp: Viewport): EpsSet;
    /** 世界点 → 屏幕点（有则可建屏幕索引 screen-index.ts；XR 帧没有）。 */
    project?(p: Pt3, vp: Viewport): {
        x: number;
        y: number;
    } | null;
}
