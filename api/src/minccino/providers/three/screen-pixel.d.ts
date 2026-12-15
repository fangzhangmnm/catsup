import type { PixelOutlinePost, QuantizePost, ScreenRecipe } from "../../recipe/index.ts";
/** 铺满时四边至少让给塑料壳多宽（CSS 像素）：最外 1 像素斜面，余下（至少 3 像素，加上凑不满一格的零头）是下陷框。固定屏的框是 6 + 1。 */
export declare const FILL_SHELL_PX = 4;
/** 小图（颜色 + 深度贴图）+ 描边后的小图 + 两遍全屏。尺寸变了才重建。 */
export declare class PixelScreen {
    private low;
    private post;
    private readonly quadScene;
    private readonly quadCam;
    private readonly quad;
    private readonly outlineMat;
    private readonly upscaleMat;
    private readonly ghostMat;
    /** 残影的两张历史图（小图那么大，轮流写）；fresh = 还没有上一帧（刚建、刚换过大小）。 */
    private hist;
    private hi;
    private fresh;
    /** 小图尺寸（设备像素 ÷ k，向上取整）和放大倍数 k。 */
    w: number;
    h: number;
    k: number;
    /** 竖着一格几个设备像素（像素不是方的时候和 k 不一样；方的 = k）。 */
    ky: number;
    constructor();
    /** 小图左下角在画布上的位置（设备像素，GL 的坐标：左下原点）：铺满 = (0, 0)；固定屏 = 居中。fixed = 这一帧是固定屏（外面有塑料壳）。 */
    ox: number;
    oy: number;
    fixed: boolean;
    /** 铺满、四边让给了塑料壳（小图居中、不盖满画布）。 */
    framed: boolean;
    /** 画布多大（设备像素）：铺满时壳沿着它的边画。 */
    cw: number;
    ch: number;
    /** 按画布（设备像素）和放大倍数（设备像素）准备小图；fixed = 固定屏（小图就这么大，居中摆，放大倍数是给的 k）；
     *  inset = 铺满时四边让给塑料壳的设备像素（> 0 = 小图取放得下的整格数、居中，像素从壳的内沿整格开始）。返回小图的渲染目标（场景画进它）。 */
    prepare(W: number, H: number, k: number, fixed?: {
        readonly width: number;
        readonly height: number;
    } | null, inset?: number, ky?: number): any;
    private normals;
    /** 法线小图的材质（场景的 overrideMaterial；只画面，render3 那边把别的藏起来）。 */
    readonly normalMat: any;
    /** 法线小图（和小图一样大；描边要结构线时才建、才画）。 */
    normalTarget(): any;
    /** 描边后的那张小图（辉光合成也写进它）。 */
    get postTarget(): any;
    get lowTarget(): any;
    /** 小图 → 描边（后处理挂点）→ post。 */
    outline(renderer: any, o: {
        outline: PixelOutlinePost | null;
        background: number;
        near: number;
        far: number;
        ortho: boolean;
        bgInTex?: boolean;
        quantize?: QuantizePost | null;
    }): void;
    /** 残影：post 和上一帧混进历史图，交回放大那一遍要读的贴图。seconds = 衰减到 1/e 的秒数；dt = 离上一帧多少秒；phosphor = 荧光粉（CRT）那一种。
     *  seconds = 0 = 不混、历史放掉。 */
    ghost(renderer: any, seconds: number, dt: number, phosphor: boolean): any;
    private dropHistory;
    /** 放大回 target（屏幕一刀）：tex = 要放大的那张（描边后的小图，或者残影混过的）；sc = 屏幕的旋钮（面板、缝、回字格、壳）；writeDepth = 把小图的深度写回 target（后面还要按原分辨率画东西时才要）。
     *  固定屏：小图居中摆，外面画塑料壳（没有壳 = 黑；宽度按 dpr 换成 CSS 像素）、深度写最远；有壳时屏里四边压暗。
     *  铺满带壳（prepare 给了 inset）：小图整格、居中，外面到画布边是下陷框、最外 1 像素斜面，屏里四边压暗。 */
    upscale(renderer: any, target: any, tex: any, sc: ScreenRecipe, writeDepth: boolean, dpr?: number): void;
    /** 显存估算（血槽位）：小图颜色 + 深度 + 描边后的小图（颜色 + 深度）。 */
    bytes(): number;
    /** 只放显存（两张小图）；材质留着，下次 prepare 重建（常驻表 residency.ts 调）。 */
    release(): void;
    dispose(): void;
}
