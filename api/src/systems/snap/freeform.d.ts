import { type Pt3 } from "../../utilities/exact-math/vec3.ts";
import type { PointerFrame, Viewport } from "../pointer-frame/index.ts";
import type { ElementRef } from "../../derived-data/snap-target/index.ts";
import type { SnapWorld } from "../../derived-data/snap-world/index.ts";
import type { SnapKind } from "./align/solve.ts";
import type { ScreenIndex } from "../../derived-data/screen-index/index.ts";
/** 吸到的一点：p = 世界坐标；kind = 吸到哪一类；on = 吸到的是这一层的哪个点 / 边 / 面（拾取高亮画它；原点、轴没有）。 */
export interface FreeformSnap {
    readonly p: Pt3;
    readonly kind: SnapKind;
    readonly on?: ElementRef;
}
export declare function freeformSnap(world: SnapWorld, pf: PointerFrame, vp: Viewport, x: number, y: number, radiusPx: number, moving: {
    has(point: ElementRef): boolean;
}, 
/** 屏幕索引（src/systems/snap/cache.ts 给的）：点、线、三角形只看指针附近的格；不给 = 全扫。结果一样。 */
index?: ScreenIndex | null): FreeformSnap | null;
