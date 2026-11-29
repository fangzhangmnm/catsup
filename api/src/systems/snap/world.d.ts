import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { type InstanceId, type InstancedObjects } from "../../document-model/expansion/index.ts";
import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import type { SnapTarget } from "../../derived-data/snap-target/index.ts";
/** 吸附的世界（第五十五刀「吸附直接读表」，edited 2026-11-27 by Claude Opus 5.5）：这一次摆了哪几份（深度优先、孩子照部件的先后 = walk 的先后；
 *  藏着的一路传下来、没有吸附对象的不在）、每份吸附对象（这一次按东西查的，同一样东西几份共用一个）、每份的层级档、上下文的帧。
 *  路径、矩阵、锁不留：问的时候现问表（活的读法）。所以世界只在两次写之间有效——过了一次写再读，读到的是此刻的值，那一行死了就抛；
 *  要留值，自己拷（user 批的「号只在两次写之间有效」）。从头走的那一份（snapWorldFromScratch）没有表，是走的时候记下的值。 */
export interface SnapWorld {
    readonly count: number;
    /** 第 k 份是表里的哪一行（只在内存里；拾取交出去的是 path）。从头走的那一份没有表 = -1。 */
    instance(k: number): InstanceId;
    shape(k: number): SnapTarget;
    tier(k: number): 0 | 1 | 2;
    /** 从根下来的部件 GUID（新数组）。 */
    path(k: number): string[];
    /** 世界矩阵（3×4 行优先，拷贝）。 */
    matrix(k: number): Float64Array;
    /** 全部 count 份的矩阵照先后写进 out（至少 12 × count 长）：一次问里成批读。 */
    matricesInto(out: Float64Array): void;
    /** 一路传下来是不是锁着（拾取交出去；吸附不看）。 */
    locked(k: number): boolean;
    /** 路径是这一条的那一份在第几个（不在这一份世界里 = -1）。 */
    find(path: readonly string[]): number;
    readonly frame: {
        readonly origin: Pt3;
        readonly x: Pt3;
        readonly y: Pt3;
        readonly z: Pt3;
    };
}
/** 层级档按路径算（从头走的那一份用：它是对照，不改来迁就表那一边）。表那一边按行算，意思一样（snapWorldOf 里）。 */
export declare function tierOf(path: readonly string[], active: readonly string[]): 0 | 1 | 2;
/** shapeOf = 取一样东西的样子（src/systems/snap/cache.ts 给留着的那一份或现切的那一份；大刀第四十七刀：怎么切归登记它的模块，这里不认识，必须给）。
 *  第五十二刀第 3 步：读实例化物体的表（深度优先、孩子照部件的先后，同 walk 的先后）。画不画问 drawn（吸附不看层的眼睛：传「都开着」，行为同以前）。
 *  层级档按行算（第五十五刀）：现在这一层那一行 = 0；它的父母、直接的孩子、兄弟（同一个父母）= 1；别的 = 2。现在这一层在表上没有那一行
 *  （路径指着不在的部件）也照路径的意思：它父母那一行在就是 1、父母的孩子是兄弟 = 1——和 tierOf 按路径算的一样。 */
export declare function snapWorldOf(t: InstancedObjects, activePath: readonly string[], shapeOf: (asset: Guid) => SnapTarget | null): SnapWorld;
/** 从头走一遍的那一份（名单的 scratch 用：从真相从头算，不读别的表）。意思同 snapWorldOf；没有表，路径 / 矩阵 / 锁是走的时候记下的值，instance 一律 -1。 */
export declare function snapWorldFromScratch(reader: AssetReader, root: Guid, activePath: readonly string[], shapeOf: (asset: Guid) => SnapTarget | null): SnapWorld;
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
/** 一份摆放在指针附近的候选（src/systems/snap/screen-index.ts 交出来的超集；调用的人照旧做精确的判定）。 */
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
