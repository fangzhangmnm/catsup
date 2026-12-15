import { type Pt3 } from "../utilities/exact-math/vec3.ts";
import { OrbitCamera } from "./camera.ts";
/** 留边：框比内容大多少倍。 */
export declare const CROP_MARGIN = 1.12;
/** 宽高比超过它就开始切长边（≈ 竖着的角色取上半身）。 */
export declare const CROP_ASPECT = 1.6;
/** s 不超过它 = 全用内容的框。 */
export declare const CROP_FULL_AT = 1.3;
/** s 不小于它 = 照原样（场景）。 */
export declare const CROP_KEEP_AT = 2;
/** 相机的这几格（OrbitCamera 和 centerSquare 交回的都有）。 */
type CameraLike = Pick<OrbitCamera, "target" | "yaw" | "pitch" | "halfH" | "projection" | "fovY" | "nearMin" | "eye" | "forward" | "right" | "up" | "nearClamp" | "eyeDist">;
/** 怎么裁：content = 全用内容的框，blend = 插值，as_is = 照原样。 */
export type CropVerdict = "content" | "blend" | "as_is";
export interface CropResult {
    readonly camera: OrbitCamera;
    readonly verdict: CropVerdict;
    readonly s: number;
}
/** 内容的外框 → 取景框（成像平面坐标，y 朝上）：中心和半边。 */
export declare function contentWindow(box: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
}): {
    cx: number;
    cy: number;
    half: number;
};
/** 照内容的框和原来的框（中心 0、半边 h0）算 s、插值后的框。 */
export declare function blendWindow(win: {
    cx: number;
    cy: number;
    half: number;
}, h0: number): {
    cx: number;
    cy: number;
    half: number;
    s: number;
    a: number;
};
/** 正方形视口的相机 + 画出来的点（世界坐标）→ 裁切后的相机。没有点、有点落到眼睛后面、框太小或太大 = 照原样（拷一份）。 */
export declare function cropForThumbnail(cam: CameraLike, points: readonly Pt3[]): CropResult;
export {};
