import type { PointerFrame, Viewport } from "../../../view/pointer-frame.ts";
import type { SnapWorld } from "../../../derived-data/snap-world/index.ts";
import { type AlignQuery, type Snap3 } from "./solve.ts";
import { type ScreenIndex } from "../../../derived-data/screen-index/index.ts";
export declare function snapPoint(world: SnapWorld, pf: PointerFrame, vp: Viewport, sx: number, sy: number, tolPx: number, q: AlignQuery, 
/** 屏幕索引（src/systems/snap/cache.ts 给的）：候选只从指针附近的格子里长、遮挡只看附近的三角形；不给 = 全扫。结果一样。 */
index?: ScreenIndex | null): Snap3;
