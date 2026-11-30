import type { PointerFrame, Viewport } from "../../pointer-frame/index.ts";
import type { SnapWorld } from "../../../derived-data/snap-world/index.ts";
import { type AlignQuery, type Snap3, type SnapFeel } from "./solve.ts";
import { type ScreenIndex } from "../../../derived-data/screen-index/index.ts";
export declare function snapPoint(world: SnapWorld, pf: PointerFrame, vp: Viewport, sx: number, sy: number, tolPx: number, 
/** 手感（桌面帧的容差表）：调用方递进来，吸附不认识手感表（上岸表第 101 件）。 */
feel: SnapFeel, q: AlignQuery, 
/** 屏幕索引（src/systems/snap/cache.ts 给的）：候选只从指针附近的格子里长、遮挡只看附近的三角形；不给 = 全扫。结果一样。 */
index?: ScreenIndex | null): Snap3;
