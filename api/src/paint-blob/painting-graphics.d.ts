import { type PaintingGraphics } from "./painting.ts";
/** 递进来的一块共用的显卡画面（渲染引擎交的 = src/minccino/contract/render-provider.ts 的 SharedGraphics，同一个形状；这里不认识渲染引擎）。 */
export interface GraphicsSurface {
    readonly gl: WebGL2RenderingContext;
    /** 这块画面是第几次活过来的：丢过一次，数就换一个（在上面建的东西跟着没了）；现在正丢着 = null。 */
    generation(): number | null;
}
/** 整页一份的做法：surface = 要那块共用的显卡画面（没有 = null）。warn = 建不成时往哪说。交回的函数第一次被问才建，之后都是同一个。 */
export declare function sharedPaintingGraphics(surface: () => GraphicsSurface | null, warn: (msg: string) => void): () => PaintingGraphics | null;
