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
/** 拍一张：正方形视口的边长（CSS 像素）、按几倍的设备像素比拍。 */
export interface ThumbShot {
    readonly side: number;
    readonly dpr: number;
}
/** 怎么拍：shot = 视口；out = 缩略图边长（拍出来的 side × dpr 大于它就区域平均缩下去）；cell = 拍的那一下把画风的像素那一格临时换成「铺满、一格 cell 个像素」（null = 照画风原样拍）。 */
export interface ThumbPlan {
    readonly shot: ThumbShot;
    readonly out: number;
    readonly cell: number | null;
}
/** 缩略图里格子至少几个（太少认不出东西；屏的短边更少的照短边，比如方块机 10）。 */
export declare const THUMB_MIN_CELLS = 16;
/**
 * 试用（2026-12-10 Opus，user「你前面打的那个表算出来的像素大小，我觉得是蛮合理的，可以试一下」）：一个真机像素看上去多大（CSS 像素）= 2687 × 点距 ÷ 观看距离、取整，
 * 表照讨论日记 ai-docs/talks/20261210-screens-and-presets.md 第二、七轮。现在按屏幕轴的种类对上设备；设备表进程序之后搬过去（第十一轮：设备是预设、填像素那一格）。
 */
export declare const SCREEN_PIXEL_CSS: Readonly<Record<string, number>>;
/**
 * 缩略图怎么拍（第十轮第 3 节的原则：缩略图里一个画面像素看上去和屏幕上一样大；卡片永远正方形，user 12-10「卡片的话还是正方形的比例，不用真机的屏幕比例比较舒服」）：
 * · 一格 s 个缩略图像素：铺满 N = N；固定屏 = 屏幕轴那种屏的 SCREEN_PIXEL_CSS（没有屏效果的固定屏 = 让短边整个放得下）。
 * · 格数 n = round(192 / s)，夹在 [min(16, 短边), 短边] 里（铺满没有短边），不超过 192；每格 c = floor(192 / n)，缩略图边长 n × c（整数个像素一格，不糊）。
 * · 拍屏幕正中的正方形视野，像素那一格临时换成「铺满 c」：画 n × n 格、屏效果按放大 c 倍画；没有塑料壳（铺满没有壳）、没有残影。
 * · 原生、没有屏效果（不走屏幕那条路）的画风照旧：192 见方、拍两倍大四格平均（会话 20260601-pwaprojects-31 做的）。
 * 固定屏的画面范围和屏幕上不一样（屏幕上是真机分辨率的整块屏，缩略图是正方形视野按 n 格画）。
 */
export declare function thumbnailPlan(pixel: {
    readonly mode: "fill";
    readonly sizePx: number;
} | {
    readonly mode: "fixed";
    readonly width: number;
    readonly height: number;
}, screenKind: string): ThumbPlan;
/** shoot(plan) = 照 plan.shot 的正方形视口、设备像素比拍一张（plan.cell 不是 null = 拍的那一下像素那一格换成铺满 cell）：RGBA、行序自上而下、边长 side × dpr。plan = thumbnailPlan 算的。 */
export declare function packageThumbnail(shoot: (plan: ThumbPlan) => Uint8Array, plan?: ThumbPlan): PackageThumbnail;
export {};
