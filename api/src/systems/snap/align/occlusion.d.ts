import { type Pt3 } from "../../../utilities/exact-math/vec3.ts";
import type { PointerFrame } from "../../../view/pointer-frame.ts";
import type { Live, LivePart } from "../../../derived-data/snap-world/live.ts";
import type { AlignHand } from "./solve.ts";
/** 自己挨着的面：哪一份摆放、哪几张面（面的下标）。 */
export interface Own {
    readonly lp: LivePart;
    readonly faces: ReadonlySet<number>;
}
/** 一次问里的手：点 / 面在不在手里（每份摆放算一次，这一次问里不再算）。 */
export interface HandView {
    readonly opaque: boolean;
    readonly empty: boolean;
    point(lp: LivePart, i: number): boolean;
    /** 面在手里：hand.faces 表态优先；否则由点推（环上有一个点在手里）。 */
    face(lp: LivePart, f: number): boolean;
}
export declare function handView(hand: AlignHand): HandView;
/** 点挨着哪几张面（面的下标）：每份摆放第一次问时从环现算一次（两趟：先数、再填），这一次问里不再算。 */
export declare function adjacencyOf(): (lp: LivePart) => {
    facesOfPoint(i: number): Int32Array;
};
/** 一次问的遮挡现场。 */
export interface Occ {
    readonly L: Live;
    readonly pf: PointerFrame;
    readonly hand: HandView;
    readonly tol: number;
    /** 光标附近的三角形：两个一组（第几份摆放、第几个三角形）；null = 全部。 */
    readonly near: Int32Array | null;
    /** 和 near 同顺序、每个三角形在屏幕上的框（四个一组：x 最小、x 最大、y 最小、y 最大；有角投不上 = 无穷大的框）；near 是 null 时也是 null。 */
    readonly nearBox: Float64Array | null;
    /** 投到屏幕（同 pf.project）；没有 = VR 帧。点的遮挡先看它落不落在三角形的屏幕框里：落不进的不可能挡住它（从点往眼睛的视线投到屏幕上只是一个点）。 */
    readonly project: ((p: Pt3) => {
        x: number;
        y: number;
    } | null) | null;
    /** 候选的点 / 线起点（对象身份）→ 它自己挨着的面；只在这一次问里有。 */
    readonly own: WeakMap<object, Own>;
}
/** 三角形在屏幕上的包围框离 (x, y) 在 r 之内（有一个角投不上 = 算进来）；帧没有 project = null（全部）。
 *  box = 同顺序每个三角形的屏幕框（这一次问里用，不留）。 */
export declare function nearTris(L: Live, x: number, y: number, r: number): {
    tris: Int32Array;
    box: Float64Array;
} | null;
/** 射线 o + t·d 和世界里的三角形（两面都算）：碰到 = t，没碰到 = NaN。Möller–Trumbore（同拾取）。 */
export declare function hitTri(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, w: Float64Array, a: number, b: number, c: number): number;
/** 点 p 被挡住（own = 它自己挨着的面；不给 = 查候选身份表）。 */
export declare function occludedBy(o: Occ, p: Pt3, own?: Own | undefined): boolean;
/** 直线 a + t·dir 在 [tMin, tMax] 里被挡住的区间（升序、已合并）。own 不给 = 查候选身份表（按 a）。 */
export declare function occludedSpansOnLine(o: Occ, a: Pt3, dir: Pt3, tMin: number, tMax: number, own?: Own | undefined): [number, number][];
