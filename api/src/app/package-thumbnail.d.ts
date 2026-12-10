/** 拍的边长 = 缩略图边长 × 这个数，再按它平均回去；叫渲染引擎的截图时当 dpr 递（拍出来的两个像素 = 缩略图一个像素 = 一个 CSS 像素）。 */
export declare const THUMB_SUPERSAMPLE = 2;
export interface PackageThumbnail {
    readonly type: "image/jpeg";
    readonly bytes: Uint8Array;
}
/** 相机的竖直量：透视的竖直视场角、target 深度处的视野半高。相机的横向 = 竖直量 × 视口宽高比（src/view/camera.ts 的约定）。 */
interface Vertical {
    readonly fovY: number;
    readonly halfH: number;
}
/**
 * 屏幕正中间最大的那块正方形在正方形视口里的相机。屏幕横着（宽 ≥ 高）= 竖直量不变，正方形就是正中间那一块；
 * 竖着 = 竖直量按宽高比收窄（眼的位置不变：透视的眼距 = halfH / tan(fovY / 2)，两个一起收，比值不变）。
 * 交回的东西照原来的相机读（原型链），只盖 fovY、halfH 两格。
 */
export declare function centerSquare<C extends Vertical>(camera: C, screen: {
    readonly w: number;
    readonly h: number;
}): C;
/** 包里缩略图边长的上限（文件库的容器：包里最后一个文件、最长边不超过 256）。 */
export declare const THUMB_MAX_EDGE = 256;
/** 长边 ÷ 短边到这个数 = 长条的屏（方块机、卡西欧、GBA、PSP）：缩略图放整块屏，不取正方形（user 12-10「对于方块机这种特别长条的频，我们得稍微护栏一下」；1.5 是 AI 定的）。 */
export declare const THUMB_STRIP_RATIO = 1.5;
/** 拍一张：正方形视口的边长（CSS 像素）、按几倍的设备像素比拍。 */
export interface ThumbShot {
    readonly side: number;
    readonly dpr: number;
}
/** 怎么拍、拍完缩成多大（out = 缩略图的边长，拍出来的 side × dpr 大于它就区域平均缩下去）。 */
export interface ThumbPlan {
    readonly shot: ThumbShot;
    readonly out: number;
}
/**
 * 缩略图怎么拍（user 12-10 定了「固定屏用你的方案」+ 长条的屏要护栏、屏效果进缩略图；讨论日记 ai-docs/talks/20261210-screens-and-presets.md 第七轮）：
 * · 铺满（fixed = null）：192 见方，拍两倍大、四格平均——缩略图的一个像素算一个 CSS 像素，像素 ×n 的块是 n 个缩略图像素（会话 20260601-pwaprojects-31 做的）。
 * · 固定屏、不长：屏正中最大的正方形 = 短边 × 放得下 256 的最大整数倍，一个真机像素 = 整数个缩略图像素（GB 144、NDS 192）；短边超过 256（VGA 480）= 照铺满那样拍 192（1:1 取中间）。
 * · 固定屏、长条：整块屏连塑料壳放进正方形，边长 = 长边 × 放得下 256 的最大整数倍（方块机 10×20 → 240 见方、屏 120×240；卡西欧 256、GBA 240）；
 *   长边超过 256（PSP 480）= 整块屏按 1 倍拍、区域平均缩到 192（会糊一点）。
 * 固定屏的放大倍数、居中、壳都是渲染引擎照「画布 = 拍的这一张」自己算的（styledK：放得下的最大整数倍）。
 */
export declare function thumbnailPlan(fixed: {
    readonly width: number;
    readonly height: number;
} | null): ThumbPlan;
/** shoot(怎么拍) = 照这个边长的正方形视口、这个设备像素比拍一张：RGBA、行序自上而下、边长 side × dpr。fixed = 画风的像素那一格是固定屏时的宽高（铺满 = null）。 */
export declare function packageThumbnail(shoot: (shot: ThumbShot) => Uint8Array, fixed?: {
    readonly width: number;
    readonly height: number;
} | null): PackageThumbnail;
export {};
