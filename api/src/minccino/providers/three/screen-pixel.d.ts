import type { DitherPost, PixelOutlinePost } from "../../recipe/index.ts";
import type { LookScreenKind } from "../../contract/look.ts";
/** 小图（颜色 + 深度贴图）+ 描边后的小图 + 两遍全屏。尺寸变了才重建。 */
export declare class PixelScreen {
    private low;
    private post;
    private readonly quadScene;
    private readonly quadCam;
    private readonly quad;
    private readonly outlineMat;
    private readonly upscaleMat;
    /** 小图尺寸（设备像素 ÷ k，向上取整）和放大倍数 k。 */
    w: number;
    h: number;
    k: number;
    constructor();
    /** 小图左下角在画布上的位置（设备像素，GL 的坐标：左下原点）：铺满 = (0, 0)；固定屏 = 居中。fixed = 这一帧是固定屏（外面有塑料壳）。 */
    ox: number;
    oy: number;
    fixed: boolean;
    /** 按画布（设备像素）和放大倍数（设备像素）准备小图；fixed = 固定屏（小图就这么大，居中摆，放大倍数是给的 k）。返回小图的渲染目标（场景画进它）。 */
    prepare(W: number, H: number, k: number, fixed?: {
        readonly width: number;
        readonly height: number;
    } | null): any;
    /** 描边后的那张小图（辉光合成也写进它）。 */
    get postTarget(): any;
    get lowTarget(): any;
    /** 小图 → 描边（或只补背景）→ 放大进 `target`（null = 画布），深度一起写回。 */
    finish(renderer: any, target: any, o: {
        outline: PixelOutlinePost | null;
        background: number;
        near: number;
        far: number;
        ortho: boolean;
    }): void;
    /** 小图 → 描边（后处理挂点）→ post。 */
    outline(renderer: any, o: {
        outline: PixelOutlinePost | null;
        background: number;
        near: number;
        far: number;
        ortho: boolean;
        bgInTex?: boolean;
        dither?: DitherPost | null;
    }): void;
    /** 放大回 target（屏幕一刀）：src = 小图本身或 post；kind = 哪一种屏（contract/look.ts）；writeDepth = 把小图的深度写回 target（后面还要按原分辨率画东西时才要）。
     *  固定屏：小图居中摆，外面画塑料壳（shell.dark = 深色塑料；宽度按 shell.dpr 换成 CSS 像素）、深度写最远；屏里四边压暗。 */
    upscale(renderer: any, target: any, src: "low" | "post", kind: LookScreenKind, writeDepth: boolean, shell?: {
        readonly dark: boolean;
        readonly dpr: number;
    }): void;
    /** 显存估算（血槽位）：小图颜色 + 深度 + 描边后的小图（颜色 + 深度）。 */
    bytes(): number;
    /** 只放显存（两张小图）；材质留着，下次 prepare 重建（常驻表 residency.ts 调）。 */
    release(): void;
    dispose(): void;
}
