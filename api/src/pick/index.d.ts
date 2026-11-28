import type { Guid } from "../../lib/asset-workpiece/index.ts";
import type { PointerFrame, Ray, Viewport } from "../view/pointer-frame.ts";
import { type SnapWorld } from "../snap/world.ts";
import { type ScreenIndex } from "../snap/screen-index.ts";
type Vec3 = Ray["origin"];
export interface PickHit {
    readonly path: readonly string[];
    readonly asset: Guid;
    readonly domain: "point" | "edge" | "face";
    readonly row: number;
    readonly at: Vec3;
    readonly locked: boolean;
}
export interface PickOptions {
    readonly tolerance: number;
    readonly pointTolerance?: number;
    readonly kinds?: {
        readonly points?: boolean;
        readonly edges?: boolean;
        readonly faces?: boolean;
    };
    readonly xray?: boolean;
}
/** world = 吸附那一份世界（cache.world 或 snapWorldOf；藏着的、指着不在的、读不懂的本来就不在里面）；index = 这台相机下的屏幕索引（cache.index），不给 = 全扫。 */
export declare function pickAt(world: SnapWorld, index: ScreenIndex | null, pf: PointerFrame, vp: Viewport, x: number, y: number, opts: PickOptions): PickHit | null;
export {};
