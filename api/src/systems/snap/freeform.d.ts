import { type Pt3 } from "../../utilities/exact-math/vec3.ts";
import type { PointerFrame, Viewport } from "../pointer-frame/index.ts";
import { type ElementRef } from "../../derived-data/snap-target/index.ts";
import type { SnapWorld } from "../../derived-data/snap-world/index.ts";
import type { SnapKind } from "./align/solve.ts";
import type { ScreenIndex } from "../../derived-data/screen-index/index.ts";
export interface FreeformSnap {
    readonly p: Pt3;
    readonly kind: SnapKind;
    readonly on?: ElementRef;
}
export declare function freeformSnap(world: SnapWorld, pf: PointerFrame, vp: Viewport, cx: number, cy: number, radiusPx: number, moving: {
    has(point: ElementRef): boolean;
}, 
/** 屏幕索引（src/systems/snap/cache.ts 给的）：点、线、三角形只看指针附近的格；不给 = 全扫。结果一样。 */
index?: ScreenIndex | null, 
/** 拿着的部件（从根下来的路径；UX 表第 70 件 / 上岸表第 153 件，2026-12-06）：给了（可以是空的：复制时新的那几份还没有）= 吸附的世界里不在它们下面的每一份都参赛（别的部件、外面的、兄弟），拿着的那几份不吸自己；
 *  不给 = 只看现在在的这一层自己的几何（层级档 0）。 */
held?: readonly (readonly string[])[], 
/** 镜像面（世界坐标的一点和法向；2026-12-09，修改器收尾，试行）：给了 = 光标射线打到镜像面、落点在这一层看得见的几何（两半）的外框里，算一个目标「在镜像面上」，
 *  和面同一档（点、线都没吸到时，和光标射线打到的面比谁近）。不给 = 没有。拿着部件挪的时候（held）不看。 */
planes?: readonly {
    readonly origin: Pt3;
    readonly normal: Pt3;
}[]): FreeformSnap | null;
