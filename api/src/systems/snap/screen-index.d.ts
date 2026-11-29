import type { PointerFrame, Viewport } from "../../view/pointer-frame.ts";
import { type Prepared } from "../../derived-data/snap-world/live.ts";
import type { SnapWorld } from "../../derived-data/snap-world/index.ts";
type Pt3 = SnapWorld["frame"]["origin"];
export declare function onRay(pf: PointerFrame, vp: Viewport, p: Pt3, q: {
    x: number;
    y: number;
}): boolean;
/** 相机、视口的戳：三个角上的射线 + 视口大小（全精度；相机动了哪怕一点戳就不同）。只经契约。 */
export declare function cameraStamp(pf: PointerFrame, vp: Viewport): string;
export interface ScreenIndex {
    readonly world: SnapWorld;
    readonly stamp: string;
    /** 这一次问：每份摆放（同世界的先后）备好的世界坐标、屏幕坐标 + 指针 (x, y) 半径 r（像素）以内的候选。 */
    prepare(x: number, y: number, r: number): Prepared[];
}
/** 建一份索引。prev = 上一份（同一台相机下没变的摆放直接拿它那一份）。帧没有 project = null。 */
export declare function buildScreenIndex(world: SnapWorld, pf: PointerFrame, vp: Viewport, prev?: ScreenIndex | null): ScreenIndex | null;
/** 这份索引拍成普通 JSON（名单拍照用，大刀第四十三刀）：相机戳 + 每份摆放的世界坐标、屏幕坐标、每张格子表（按格子号排）、常驻表。查的时候去重用的计数不拍。 */
export declare function indexPhoto(ix: ScreenIndex | null): unknown;
/** 这份索引留着多少字节（粗算：数组的字节 + 每个格子里每一项 8 字节）。 */
export declare function indexBytes(ix: ScreenIndex): number;
export {};
