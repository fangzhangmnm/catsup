import { type Pt, type PlaneParams, type Pt3 } from "../../../utilities/exact-math/vec3.ts";
import type { EpsSet, PointerFrame, Viewport } from "../../pointer-frame/index.ts";
import type { ElementRef } from "../../../derived-data/snap-target/index.ts";
/** 绘图平面；face 有值 = 这张平面来自一张膜（首点面锁 / 含点膜），裸落其内报「面上」（SU On Face，2026-09-06 user：「还没有落笔的时候也应该显示面上的吸附」）。 */
export interface DrawPlane {
    plane: PlaneParams;
    basis: {
        u: Pt3;
        v: Pt3;
    };
    face?: {
        readonly path: readonly string[];
        readonly face: ElementRef;
    };
}
export interface View {
    pf: PointerFrame;
    vp: Viewport;
}
export type AxName = "x" | "y" | "z" | "u" | "v";
export interface ConTag {
    kind: "endpoint" | "origin" | "midpoint" | "intersection" | "edge" | "cross" | "axis" | "align" | "plane" | "guide" | "guidePoint" | "grid" | "edgeExt" | "tool" | "center" | "poolOrigin" | "axisCross";
    src?: Pt3;
    axis?: AxName;
    /** 工具目标的人话标签（「正方形」「黄金分割」「半圆」…），直接进光标提示。 */
    label?: string;
}
/**
 * 工具自带的推断目标（B22，user 2026-10-24「rect, 2 point arc 这些是不是正方形，半圆，你忘了做 snap？这些工具提供的 snap 点你想一下怎么设计接口」）：
 * SU 的「正方形 / 黄金分割」= 第二点落在从首点出发的对角线上（1-D），「半圆」= 凸度点落在弦中垂线上离弦 |AB|/2 处（0-D），
 * 「平行 / 垂直于边」= 从首点出发的两条线（1-D）。它们和端点、轴线一样是约束，只是由**工具按当前手势状态造**出来——
 * 一个口：AlignQuery.toolTargets；求解器当普通约束一起字典序裁决（能与轴线合成交点），标签进提示。
 */
export interface ToolTarget {
    locus: Locus;
    rank: number;
    label: string;
    src?: Pt3;
    eps?: "point" | "line";
}
export type Locus = {
    dim: 0;
    p: Pt3;
} | {
    dim: 1;
    a: Pt3;
    dir: Pt3;
    len?: number;
} | {
    dim: 2;
    plane: PlaneParams;
};
export interface Constraint {
    locus: Locus;
    rank: number;
    eps: number;
    tag: ConTag; /** 透视（DT15）：被膜挡住也算（选中的组 / 组件的轴原点埋在几何里也吸得到）。 */
    xray?: boolean; /** 层级档（#30）：0 自己 / 1 近亲 / 2 其他；缺省 0。ε 按 TIER_EPS 缩、排序距离按 TIER_DIST 放大 = 近亲优先、远亲照样能吸。 */
    tier?: 0 | 1 | 2;
}
/** #30 捕获半径按层级加权（user 2026-10-24「4听你的」「同组优先就是捕获半径之类的？」）：不是排除——远亲的圈小一点、排序里远一点。 */
export declare const TIER_EPS: readonly [1, 0.85, 0.7], TIER_DIST: readonly [1, 1.25, 1.6];
/** 秩（0.11 尺规纪元加参考几何：参考点在端点与中点之间，参考线与边同秩「线上」；线 × 线交点由合成器涌现、0-D 先于 1-D 胜出）。 */
export declare const RANK: {
    readonly endpoint: 90;
    readonly origin: 80;
    readonly poolOrigin: 80;
    readonly guidePoint: 75;
    readonly midpoint: 70;
    readonly center: 70;
    readonly intersection: 65;
    readonly edge: 60;
    readonly guide: 60;
    readonly cross: 55;
    readonly axisLine: 45;
    readonly grid: 20;
    readonly plane: 10;
};
/**
 * 硬表面对齐的手感：桌面帧的容差表。上岸表第 101 件（2026-11-29 Claude Opus 5.5）：吸附不认识手感表，由调用吸附的一方递进来
 * （数值住 src/controller/feel.ts 的 SNAP_FEEL，一个不改）。VR 帧自带 eps（PointerFrame.eps），桌面的这几样它不用。
 *
 * ε 语义（user 2026-09-06「吸附的语义还是屏幕大小…height+aspect 这个老 gl convention」）：
 * 所有 ε 按 **refVpH（800）px 高的视口**标定，实际使用按 `vp.h / refVpH` 等比缩放——等价于「fovY 的角度分数」
 * （透视：ε_px = θ/fovY·vp.h；正交拿 halfH 当"角度"换算，同一个式子）。屏幕越大圈越大，high-DPI 无关，宽屏/竖屏只看高度。
 */
export interface SnapFeel {
    /** 求解器候选 ε：点 / 边 / 线（无限直线 & 轴线）/ 合成（角点）。 */
    readonly eps: {
        readonly point: number;
        readonly edge: number;
        readonly line: number;
        readonly combo: number;
    };
    /** 取点基准容差（tolPx 按它折成倍数）。 */
    readonly snapPx: number;
    /** 实体拾取容差。 */
    readonly hitPx: number;
    /** 第二点平面「近擦」容差：光标离含锚点膜的剪影这么近 = 仍算在那张膜上（滑出底边不翻面）。 */
    readonly planeNearPx: number;
    /** 点按 / 拖动门槛（tap 不缩放，drag 按 vp.h / refVpH 缩放）。 */
    readonly tapPx: number;
    readonly dragPx: number;
    /** 桌面 ε 标定用的视口高度（px）。 */
    readonly refVpH: number;
    /** 1-D 轨迹与指针射线夹角小于这么多度 = 公垂点病态（射线每动 1° 点飞 1/sin），该轨迹不参赛。单位：度。
     *  2026-09-08 user「小屋子的侧面上画线的时候 z 轴对齐不见了」：朝北看时 Y 轴线与 Z 轴线在视线里重合、并列取 Y、点飞到 18 m 外。 */
    readonly rayParallelDeg: number;
}
/**
 * 本帧的容差集（A17）：帧自带 eps → 用它（VR：度常量，独立）；否则桌面 = feel.eps × (tolPx / feel.snapPx)，单位 = fovY 的 1/800
 * （tolPx = snapPx·vp.h/800 即等比 epsScale——数值与旧「scale = tolPx/8」路径逐字相同）。planeNear/hit/tap/drag 同理。
 */
export declare function frameEps(pf: PointerFrame, vp: Viewport, tolPx: number, feel: SnapFeel): EpsSet;
export interface Solution {
    p: Pt3;
    dim: number;
    rank: number;
    d: number;
    used: Constraint[];
}
/** 两条 1-D 轨迹的真相交（3D 两线一般不交；gap≤δ 才成立；段界须满足）。取段上点（sticky 落边）。 */
export declare function intersect1D(A: {
    a: Pt3;
    dir: Pt3;
    len?: number;
}, B: {
    a: Pt3;
    dir: Pt3;
    len?: number;
}): Pt3 | null;
export declare function solvePoint(view: View, s: {
    x: number;
    y: number;
}, C: readonly Constraint[], opts: {
    comboEps: number;
    /** 1-D 轨迹与指针射线夹角小于这么多度不参赛（SnapFeel.rayParallelDeg）。 */
    rayParallelDeg: number;
    hidden?: (p: Pt3) => boolean;
    /** 1-D 轨迹遮挡裁剪：返回 [tMin,tMax] 内的被挡区间（见 occludedSpansOnLine）；不给=不裁 */
    spans1D?: (a: Pt3, dir: Pt3, tMin: number, tMax: number) => [number, number][];
}): Solution | null;
/** 手中集：拖拽中属于「手」的顶点谓词 + 手中膜的遮挡性（pp=opaque：光标在帽上背后无目标=SU 连续；
 *  move=transparent：落点必须可见）。触手膜/触手边/由它们派生的目标一律不参赛。 */
export interface AlignHand {
    has(point: ElementRef): boolean;
    opaque: boolean;
    /** 膜在手里（透明时豁免遮挡、不产面交线）。不给 = 由顶点推（触手膜）。draw 类工具应只报 BIRTH 出来的膜：
     *  DIVIDE 子膜与母膜同影柱，豁免它=母膜消失=背后几何露出来（2026-09-06 侧面拖矩形吸到背后底边案）。 */
    faces?(face: ElementRef): boolean;
}
/** 「空手」：没有任何手中集（首点查询、无手势的悬停、测试）。**必须显式表态**，不许省略——省略就是 2026-09-06「一 snap 一 snap」自吸事故的根。 */
export declare const NO_HAND: AlignHand;
/** 对齐查询（2026-09-03 整改收敛：exclude/skipFace/hiddenOverride/occluder/axes 五补丁参数退役）。
 *  世界 W 只有一个 = 调用方的现实（壳的 liveWorld()；旧 snapshot 结构性禁入——snap-model SSoT 立法节）。 */
export interface AlignQuery {
    plane: DrawPlane;
    anchor?: Pt3 | null;
    alignSources?: readonly Pt3[] | null;
    chargedEdges?: readonly {
        a: Pt3;
        b: Pt3;
    }[] | null;
    toolTargets?: readonly ToolTarget[] | null;
    xrayPoints?: readonly Pt3[] | null;
    lines?: boolean;
    hand: AlignHand;
}
/** 两载线（无限直线）真相交点；平行/异面 → null。 */
export declare function carrierIntersect(A: {
    a: Pt3;
    dir: Pt3;
}, B: {
    a: Pt3;
    dir: Pt3;
}): Pt3 | null;
/** 直线 p(t)=p0+t·d 与膜区域（外环−洞，even-odd）的相交 t 区间。环 pts 为该面基下 2D。 */
export declare function lineFaceIntervals(p0: Pt, d: Pt, rings: readonly (readonly Pt[])[]): [number, number][];
export type SnapKind = "endpoint" | "midpoint" | "on-edge" | "origin" | "center" | "pool-origin" | "axis-x" | "axis-y" | "axis-z" | "axis-dir" | "align" | "align-combo" | "edge-align" | "on-extension" | "intersection" | "cross-line" | "on-guide" | "guide-point" | "guide-cross" | "grid-point" | "increment" | "tool" | "on-face" | "on-mirror-plane" | "h-stop";
/** 1-DOF 约束的视觉提示：从源点到吸附点的虚线（SU from-point 同款）。 */
export interface SnapHint {
    a: Pt3;
    b: Pt3;
    axis: "x" | "y" | "z" | "u" | "v" | "i" | "d";
}
export interface Snap3 {
    p: Pt3;
    kind: SnapKind | null;
    hints?: SnapHint[]; /** 工具目标的人话标签（kind = "tool" 时）。 */
    label?: string;
}
