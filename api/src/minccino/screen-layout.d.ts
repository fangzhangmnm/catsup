/** 正常的屏高 = 这么多手感像素（手感表 src/controller/feel.ts 的 REF_VP_H 是同一个数）。 */
export declare const FEEL_PIXELS_HIGH = 800;
/** 屏的视口（手感像素）。full = 没裁之前那块正常的屏有多高：相机的竖直视场角、半高说的是它；屏不是裁下来的 = 和 h 一样。 */
export interface ScreenViewport {
    readonly w: number;
    readonly h: number;
    readonly full: number;
}
/** 屏的像素那一格（src/minccino/recipe 的 ScreenRecipe 里的三样）和带不带壳。 */
export interface ScreenSpec {
    readonly pixelate: number;
    readonly fixed: {
        readonly width: number;
        readonly height: number;
        readonly aspect: number;
        readonly fit: boolean;
        readonly cropped_from?: number;
        readonly pointer_subpixels?: number;
    } | null;
    readonly ratio: {
        readonly aspect: number;
    } | null;
    readonly shell: boolean;
}
/** 屏在画布上的样子。x、y、w、h = 设备像素，y 从画布底边往上（GL）；kx、ky = 一个渲染像素横、竖各几个设备像素；cols、rows = 渲染像素。永远 w = cols × kx、h = rows × ky。 */
export interface ScreenLayout {
    readonly cols: number;
    readonly rows: number;
    readonly kx: number;
    readonly ky: number;
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
    /** 一个渲染像素横竖各分成几个鼠标位置的子像素（正整数）。 */
    readonly pointerSubpixels: number;
    /** 外面有壳或者黑边（不是铺满）。 */
    readonly inset: boolean;
    readonly viewport: ScreenViewport;
}
/** 宽高比 → 视口。cropped_from = 这块屏是从这个宽高比的屏上裁下来的一条：宽度对齐，露中间那一段；比它还方 = 没有东西可裁。 */
export declare function viewportOf(aspect: number, cropped_from?: number): ScreenViewport;
/** 屏摆在 W × H 个设备像素的画布上。固定屏的视口只由屏自己的宽高定，不看放大了几倍（横竖取整差的那一点不进视口）。 */
export declare function layoutScreen(sc: ScreenSpec, W: number, H: number, dpr: number): ScreenLayout;
/** 屏在页面上的矩形（CSS 像素，画布左上角起）和它的视口：页面坐标 ↔ 手感像素只在这里换。 */
export interface ScreenOnPage {
    readonly left: number;
    readonly top: number;
    readonly width: number;
    readonly height: number;
    /** 视口，带着屏上两种格的取法（cells）。 */
    readonly viewport: ScreenViewport & {
        readonly cells: ScreenCellLookup;
    };
    /** 画面几格（渲染像素）、一格横竖各分成几个鼠标位置的子像素。 */
    readonly cols: number;
    readonly rows: number;
    readonly pointerSubpixels: number;
    /** 画布上的一点（CSS 像素）→ 屏上的一点（手感像素，屏的左上角起）。 */
    toScreen(x: number, y: number): {
        x: number;
        y: number;
    };
    /** 屏上的一点 → 画布上的一点。 */
    toCanvas(x: number, y: number): {
        x: number;
        y: number;
    };
    /** 一个手感像素有多少个 CSS 像素（长度换算；竖直为准）。 */
    cssPerFeelPixel(): number;
}
/** 屏上的一点（手感像素，可以在屏外面：负的、超出屏的宽高）→ 指着的格，或者没有。形状同 src/systems/pointer-frame 的 ScreenCells。
 *  位置定义在整个平面上，格只在屏里面存在（2026-12-17 user 定；ai-docs/20261216-render-correctness-and-precision.md 第六节）：
 *  null = 这一点在屏外。「在不在屏里」全程序只在这里判，别处问它，不自己和视口的宽高比。
 *  格 = 左闭右开、上闭下开。格线照 toScreen 同一句算，再用比较号比：指针正好压在格线上（鼠标的坐标是整数，常有）也不会因为小数的尾巴落到隔壁一格。不加容差。 */
export interface ScreenCellLookup {
    /** 真相只有一个 = 鼠标位置的子像素；它的格号 ÷ 份数往下取整 = 它所在的渲染像素。两个正中都是手感像素。 */
    cellAt(x: number, y: number): {
        readonly pointerSubpixelCenter: {
            x: number;
            y: number;
        };
        readonly renderPixelCenter: {
            x: number;
            y: number;
        };
    } | null;
}
export declare function onPage(l: ScreenLayout, canvasH: number, dpr: number): ScreenOnPage;
