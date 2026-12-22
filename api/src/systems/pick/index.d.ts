import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import { type PointerFrame, type Ray, type Viewport } from "../pointer-frame/index.ts";
import type { SnapWorld } from "../../derived-data/snap-world/index.ts";
import { type ScreenIndex } from "../../derived-data/screen-index/index.ts";
export { onScreen, pointedSample } from "../pointer-frame/aim.ts";
type Vec3 = Ray["origin"];
/** 拾取的三级。 */
export type PickDomain = "point" | "edge" | "face";
/**
 * 几级都拾到了时怎么分地方（2026-12-11；user：「三级都先拾一遍……交给一个只做裁决的函数，按两两一对各用一个比例来分」「对应该这么做」）。
 * 三个比例都没有量纲，只用指针的度量（①），桌面、笔、以后 VR 的射线同一套；容差（点 14、边 6 手感像素，直接用、不乘比例）照旧是上限。
 *   · pointEdge：点对边。光标到点 dp，到那条边两头 da、db；dp ≤ pointEdge × (da + db) = 点赢。光标在边上时 da + db = 边在屏幕上的长度，
 *     所以 0.25 = 两头各占四分之一。
 *   · edgeFace：边对面。面的大小 R = 光标到这张面边界的距离 + 光标到面心的距离（光标在面心、贴着边界两头都正好是面心到边界的距离）；
 *     光标到那条边 de ≤ edgeFace × R = 边赢。大面上 6 px 的容差先到，比例不起作用；小面上边那条带跟着面缩，中间留给面。
 *   · pointFace：点对面。dp ≤ pointFace × R = 点赢（同上，大面上是 14 px 的圈先到）。
 * 裁决：点要赢过在场的边和面才交点；不然边要赢过在场的面才交边；不然交面（没有面就交边，再没有就交点）。
 * 一把工具优先哪一级 = 三个比例取哪一套（src/controller/feel.ts 的 PICK_SHARES，工具类型声明 pickPriority）。
 */
export interface PickShares {
    readonly pointEdge: number;
    readonly edgeFace: number;
    readonly pointFace: number;
}
export interface PickHit {
    readonly path: readonly string[];
    readonly asset: Guid;
    readonly domain: "point" | "edge" | "face";
    readonly row: number;
    readonly at: Vec3;
    readonly locked: boolean;
    readonly selectLocked: boolean;
    /** 位移换算（修改器工单第 4 刀，2026-12-07）：点中的这一次出现 = 存着的那一行（row）照这个矩阵摆过去的样子（吸附对象的 motion 里那一行，12 个数，那份几何自己的坐标）。
     *  没有这一格 = 点中的就是存着的那一行。拾取只原样交，不读它；怎么用只在 src/systems/to-stored。 */
    readonly motion?: Float64Array;
}
export interface PickOptions {
    readonly tolerance: number;
    readonly pointTolerance?: number;
    /** 几级都拾到了怎么分（见 PickShares）。不给 = 不分比例：点 > 边 > 面，拾到了就交（容差之内的先到先得）。 */
    readonly shares?: PickShares;
    readonly kinds?: {
        readonly points?: boolean;
        readonly edges?: boolean;
        readonly faces?: boolean;
    };
    /** kinds 只管哪几份（调的人按路径挑，比如只管正在编辑的这一层）；别的几份点、边、面都参赛。不给 = kinds 管所有的。 */
    readonly kindsOnly?: (path: readonly string[]) => boolean;
    readonly xray?: boolean;
    /** 问某一层的软边这一刻画不画出来；画出来的软边才点得中。定义 = src/user-space/interaction/assembly.ts 的 softEdgesVisible；不递 = 软边都点不中。专用工具可以一律答 true。 */
    readonly softEdgesVisible?: (path: readonly string[]) => boolean;
    /** 调的人带来的吸附对象（2026-12-02；口和名字 user 定的）：和世界里的一起参赛，规矩见 ExtraSnapTargets。 */
    readonly extraSnapTargets?: ExtraSnapTargets;
}
/**
 * 调的人带来的吸附对象（extraSnapTargets；user 2026-12-02 定的名字，「任何snap target都可以」）：这一下拾取之外不存在的点、线段、三角形，世界坐标，米。
 * 拾取不知道它们是什么（现在只有刀：这一刀还没落进网格的刀点）。它们没有「哪份几何、第几行」，点中了交 ExtraSnapTargetHit（哪一种、第几个）。
 * 参赛的规矩和世界里的一样，只有下面写明的几处不同：
 *   · 点和世界里的点同一级：同一个点的半径、同一种度量；一样近 = 世界里的点。线段和世界里的边同一级（同一个容差），一样近 = 世界里的边。三角形和世界里的面同一级（沿射线最近的），一样近 = 世界里的面。
 *   · 不看 kinds 的三个开关（那是「这把工具拾不拾网格的点 / 边 / 面」）；X 光时三角形照旧不拾。
 *   · 挡没挡：被世界里的三角形挡住的点、线段上的那一处不算（贴在面上不算挡）；带来的没有「自己挨着的面」可以免检，带来的三角形也不挡别人。
 */
export interface ExtraSnapTargets {
    readonly points?: readonly Vec3[];
    /** 线段：两头的位置（不是 points 里的下标；两头要不要也当点参赛，由调的人自己放进 points）。 */
    readonly segments?: readonly (readonly [Vec3, Vec3])[];
    readonly tris?: readonly (readonly [Vec3, Vec3, Vec3])[];
}
/** 点中了调的人带来的吸附对象：kind = 哪一种；index = 那一种里第几个；at = 点中的地方（世界坐标，米）；线段另交 t（从第一头量，0 到 1）。 */
export interface ExtraSnapTargetHit {
    readonly domain: "extra";
    readonly kind: "point" | "segment" | "tri";
    readonly index: number;
    readonly at: Vec3;
    readonly t?: number;
}
/** world = 吸附的世界（src/derived-data/snap-world；cache.world 交的；藏着的、指着不在的、读不懂的本来就不在里面）；index = 这台相机下的屏幕索引（cache.index），不给 = 全扫。 */
export declare function pickAt(world: SnapWorld, index: ScreenIndex | null, pf: PointerFrame, vp: Viewport, x: number, y: number, opts: PickOptions & {
    readonly extraSnapTargets: ExtraSnapTargets;
}): PickHit | ExtraSnapTargetHit | null;
export declare function pickAt(world: SnapWorld, index: ScreenIndex | null, pf: PointerFrame, vp: Viewport, x: number, y: number, opts: PickOptions): PickHit | null;
/** 屏幕上的一块区域（画布本地 CSS 像素）：框 = 矩形；套索 = 一圈折线（自动闭合）。 */
export type ScreenArea = {
    readonly minX: number;
    readonly minY: number;
    readonly maxX: number;
    readonly maxY: number;
} | {
    readonly pts: readonly {
        readonly x: number;
        readonly y: number;
    }[];
};
/** 点在不在区域里：框 = 含边界；套索 = 奇偶规则（先用包围盒筛）。 */
export declare function areaTest(a: ScreenArea): (p: {
    x: number;
    y: number;
}) => boolean;
/** 一份几何上框进来的行（那份几何自己表里的行号，升序）。 */
export interface AreaHit {
    readonly path: readonly string[];
    readonly asset: Guid; /** 这一份是不是锁定了选择（选的那一步拒）。 */
    readonly selectLocked: boolean;
    readonly point: readonly number[];
    readonly edge: readonly number[];
    readonly face: readonly number[];
}
/** 区域里怎么算选上（2026-12-11）：window = 整个进区域才算（框选、套索）；crossing = 碰到就算（刷选，Blender 的 Select Circle）。
 *  CAD 通用的叫法（AutoCAD 的 window / crossing selection）；同日输入模块施工单第 9 刀由 "inside" / "touch" 改名。 */
export type AreaRule = "window" | "crossing";
/**
 * 框选 / 套索（rule = window：整个进区域才算）：点 = 投影在区域里且看得见；边 = 两端的点都进来了；面 = 环上的点都进来了且面心看得见（侧着看的薄片不算）。
 * 刷选（rule = crossing，照 Blender 的 Select Circle；输入模块工单第 10 刀 2026-12-11 改，user：「不是刷中心，而是要刷到面上任意看得见的地方」）：
 *   实体显示（不开 X 光）= 刷到看得见的任何一处就算。点同上；边 = 边上任何一处投进区域、又没被挡住（沿边在屏幕上每 CROSSING_SAMPLE_PX 取一点，两头也算）；
 *   面 = 区域里有一个像素上沿视线最前面的是这张面（每 CROSSING_SAMPLE_PX 一格，在 CPU 上逐格打射线，判法和单击拾面同一个：沿射线最近的三角形）。
 *   这就是 Blender 实体模式下读选择缓冲区（backbuffer）的意思，只是在 CPU 上算。别的物体（only 不认的那几份）照样挡，只是它们的面不交。
 *   开 X 光 = 不看遮挡：点同上；边 = 边上任何一处投进区域；面 = 面心进来了（Blender 在 X 光下刷面也是看面心）。
 * 遮挡和单击同一台（occlusionOf）；X 光 = 不看遮挡。kinds 关掉的那一种不交（点关着时边、面照样按点算，只是点不交）。
 * only = 只看哪几份（调的人按路径挑，比如只看这一层）。指针没有投影（不是桌面那种屏）= 什么都框不到。
 */
export declare function pickArea(world: SnapWorld, index: ScreenIndex | null, pf: PointerFrame, vp: Viewport, area: ScreenArea, opts: {
    readonly kinds?: PickOptions["kinds"];
    readonly xray?: boolean;
    readonly only?: (path: readonly string[]) => boolean;
    readonly rule?: AreaRule;
    readonly faceRule?: AreaRule;
    readonly softEdgesVisible?: PickOptions["softEdgesVisible"];
}): AreaHit[];
