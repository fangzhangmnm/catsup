import type { Json } from "../../document-model/undo/index.ts";
import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import { DerivedData, DerivedDataInputParameter, type DerivedDataList, type DerivedDataRead } from "../base.ts";
import { type Prepared } from "../snap-world/live.ts";
import type { SnapWorld, SnapWorlds } from "../snap-world/index.ts";
/** 视口（CSS 像素）。 */
export interface ScreenViewport {
    readonly w: number;
    readonly h: number;
}
/** 屏幕索引要相机的两样（只经这两样；最上面那一层的指针帧天生满足）：过屏幕上一点的射线、世界点投到屏幕（没有 = 建不了索引）。 */
export interface ScreenCamera {
    ray(x: number, y: number, vp: ScreenViewport): {
        readonly origin: Pt3;
        readonly dir: Pt3;
    };
    project?(p: Pt3, vp: ScreenViewport): {
        x: number;
        y: number;
    } | null;
}
/** 壳递进来的相机参数：相机 + 视口 + 递进来那一刻的戳（相机对象可能原地变，所以戳在递的时候算好）。 */
export interface CameraView {
    readonly camera: ScreenCamera;
    readonly viewport: ScreenViewport;
    readonly stamp: string;
}
/** 拍一份相机参数（戳现算）。 */
export declare function cameraView(camera: ScreenCamera, viewport: ScreenViewport): CameraView;
export declare function onRay(pf: ScreenCamera, vp: ScreenViewport, p: Pt3, q: {
    x: number;
    y: number;
}): boolean;
export interface ScreenIndex {
    readonly world: SnapWorld;
    readonly stamp: string;
    /** 这一次问：每份摆放（同世界的先后）备好的世界坐标、屏幕坐标 + 指针 (x, y) 半径 r（像素）以内的候选。 */
    prepare(x: number, y: number, r: number): Prepared[];
}
/** 一个根、一个问的人（一个视图）的屏幕索引：一样派生数据，只有一份。index() = 现在的；没动 = 同一个对象；相机没有 project = null。 */
export declare class ScreenIndexes extends DerivedData<null, ScreenIndex | null> {
    #private;
    /** 现在的相机（壳更新的参数；cameraView 拍的）。null = 还没递过。戳一样 = 不算动。 */
    readonly camera: DerivedDataInputParameter<CameraView | null>;
    /** name = 名单上的名字；worlds = 同一个根、同一个视图的吸附的世界。 */
    constructor(name: string, list: DerivedDataList, worlds: SnapWorlds);
    /** 现在的索引（先把相机放进 camera）。 */
    index(): ScreenIndex | null;
    protected compute(_key: null, read: DerivedDataRead): ScreenIndex | null;
    /** 世界动了、相机没动：没变的那几份照旧拿（和从头建的逐格一样：同一个样子、同一个矩阵、同一台相机）。 */
    protected patch(_key: null, value: ScreenIndex | null, read: DerivedDataRead): boolean;
    protected photo(value: ScreenIndex | null): Json;
    protected keyName(): string;
}
/** 这份索引拍成普通 JSON（名单拍照用，大刀第四十三刀）：相机戳 + 每份摆放的世界坐标、屏幕坐标、每张格子表（按格子号排）、常驻表。查的时候去重用的计数不拍。 */
export declare function indexPhoto(ix: ScreenIndex | null): unknown;
/** 这份索引留着多少字节（粗算：数组的字节 + 每个格子里每一项 8 字节）。 */
export declare function indexBytes(ix: ScreenIndex): number;
