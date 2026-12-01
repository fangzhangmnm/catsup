import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { PointerFrame, Ray, Viewport } from "../pointer-frame/index.ts";
import type { SnapWorld } from "../../derived-data/snap-world/index.ts";
import { type ScreenIndex } from "../../derived-data/screen-index/index.ts";
type Vec3 = Ray["origin"];
export interface PickHit {
    readonly path: readonly string[];
    readonly asset: Guid;
    readonly domain: "point" | "edge" | "face";
    readonly row: number;
    readonly at: Vec3;
    readonly locked: boolean;
    readonly selectLocked: boolean;
}
export interface PickOptions {
    readonly tolerance: number;
    readonly pointTolerance?: number;
    readonly kinds?: {
        readonly points?: boolean;
        readonly edges?: boolean;
        readonly faces?: boolean;
    };
    /** kinds 只管哪几份（调的人按路径挑，比如只管正在编辑的这一层）；别的几份点、边、面都参赛。不给 = kinds 管所有的。 */
    readonly kindsOnly?: (path: readonly string[]) => boolean;
    readonly xray?: boolean;
}
/** world = 吸附的世界（src/derived-data/snap-world；cache.world 交的；藏着的、指着不在的、读不懂的本来就不在里面）；index = 这台相机下的屏幕索引（cache.index），不给 = 全扫。 */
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
/**
 * 框选 / 套索（window 语义：整个进区域才算）：点 = 投影在区域里且看得见；边 = 两端的点都进来了；面 = 环上的点都进来了且面心看得见（侧着看的薄片不算）。
 * 遮挡和单击同一台（occlusionOf）；X 光 = 不看遮挡。kinds 关掉的那一种不交（点关着时边、面照样按点算，只是点不交）。
 * only = 只看哪几份（调的人按路径挑，比如只看这一层）。指针没有投影（不是桌面那种屏）= 什么都框不到。
 */
export declare function pickArea(world: SnapWorld, index: ScreenIndex | null, pf: PointerFrame, vp: Viewport, area: ScreenArea, opts: {
    readonly kinds?: PickOptions["kinds"];
    readonly xray?: boolean;
    readonly only?: (path: readonly string[]) => boolean;
}): AreaHit[];
export {};
