import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import type { SnapTarget } from "../snap-target/index.ts";
import type { SnapWorld } from "./index.ts";
/** 一份摆放在这一次问里的世界坐标：点一次乘好；面的平面、屏幕上的位置、手里的东西要用时才算，算过的这一次问里不再算。 */
export interface LivePart {
    /** 是这一份世界里的第几份（路径、锁、档问 world 的第 k 份）。 */
    readonly k: number;
    readonly shape: SnapTarget;
    /** 点的世界坐标，米，xyz（和 shape.points 同下标）。 */
    readonly wp: Float64Array;
    /** 第 i 个点（新对象）。 */
    pt(i: number): Pt3;
    /** 第 f 张面在世界里的平面：n 单位、n·p = d（法向照摆放的矩阵变过去，镜像的摆放翻回来）。 */
    plane(f: number): {
        readonly n: Pt3;
        readonly d: number;
        readonly point?: Pt3;
    };
    /** 第 i 个点在屏幕上（pf.project）；投不上（VR 帧没有 project、在眼睛后面）= null。 */
    screen(i: number): {
        x: number;
        y: number;
    } | null;
    /** screen(i) 靠不靠得住（沿那一点的射线回去正好经过这一点、在眼睛前面；判法同屏幕索引 onRay）。liveOf 没给判法 = 一律 true。
     *  帧的 project 不交 null、离眼睛比近平面还近的点会被按近平面的深度投（夹过）：屏幕上的位置不对，按屏幕框筛的地方要把它当成哪都可能（大刀第三十七刀）。 */
    exact(i: number): boolean;
    /** 给了屏幕索引：这一次问指针附近的候选下标（超集，照下标从小到大）；没给 = null（全扫）。 */
    readonly near: NearPart | null;
}
/** 一份摆放在指针附近的候选（src/derived-data/screen-index 交出来的超集；调用的人照旧做精确的判定）。 */
export interface NearPart {
    readonly points: Int32Array;
    readonly segments: Int32Array;
    readonly tris: Int32Array;
    readonly faces: Int32Array;
}
/** 屏幕索引替这一次问备好的：每份摆放的世界坐标、屏幕坐标（和 livePart 现算的同一套算术）+ 指针附近的候选。 */
export interface Prepared {
    readonly wp: Float64Array;
    readonly scr: Float64Array;
    readonly near: NearPart;
}
export interface Live {
    readonly world: SnapWorld;
    readonly parts: readonly LivePart[]; /** 帧有没有 project（VR 帧没有）。 */
    readonly projected: boolean;
}
/** prepared = 屏幕索引备好的那一份（同世界的先后，第 k 份对第 k 个）；不给 = 全部现算、全扫。
 *  only = 只要这几份（世界里的下标，照给的先后）；不给 = 全部。矩阵一次成批读（一次问里只问一次表）。 */
export declare function liveOf(world: SnapWorld, project?: (p: Pt3) => {
    x: number;
    y: number;
} | null, prepared?: readonly Prepared[] | null, exact?: (p: Pt3, q: {
    x: number;
    y: number;
}) => boolean, only?: readonly number[]): Live;
/** 一份摆放的点变到世界（米，xyz）：样子 × 这一份的矩阵（3×4 行优先）。livePart 和屏幕索引都用这一个：两边的数一位不差。 */
export declare function worldPoints(s: SnapTarget, m: ArrayLike<number>): Float64Array;
