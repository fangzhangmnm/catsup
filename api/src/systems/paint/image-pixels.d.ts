import type { AssetReader, DocumentChangeSubscription, Guid, VisibleChanges } from "../../document-model/asset-workpiece/index.ts";
/** 一张图合成好的像素：sRGB、不预乘、行从上到下（color_settings 1.0.0 写的那三样）。rgba 是画的包装手上留着的那一份：下一次问之前有效，不许改。
 *  serial = 这一份的号（像素每变一次换一个）。changed = 问的时候给了 have（上一次拿到的那一份的号）才有：从那一份到这一份只有这个矩形里的格变了
 *  （w、h 是 0 = 一格没变）；没有这一栏 = 整张都当变了。绘制工单第 11 刀：显示只重传改到的那一块。 */
export interface ImagePixels {
    readonly width: number;
    readonly height: number;
    readonly rgba: Uint8Array;
    readonly serial: number;
    readonly changed?: {
        readonly x: number;
        readonly y: number;
        readonly w: number;
        readonly h: number;
    };
}
/** 一张图合成好的样子，已经在显卡上（画的显卡接口和渲染引擎共用一块显卡画面时）：内容的约定和 ImagePixels 一样（sRGB、不预乘、贴图的第 0 行 = 图最上面一行）。
 *  onGraphics = 那块画面上的贴图对象，归画画内核；下一次问这张图之前有效。serial = 这一份的号。 */
export interface ImageOnGraphics {
    readonly width: number;
    readonly height: number;
    readonly onGraphics: unknown;
    readonly serial: number;
}
export interface PaintImagePixels {
    /** 这张图现在的像素；读不了、还收着 = null（见文件头）。have = 问的人上一次拿到的那一份的号（没有就不给）。
     *  画的显卡接口和渲染引擎共用一块显卡画面 = 交 ImageOnGraphics（不读回）。 */
    pixels(image: Guid, have?: number): ImagePixels | ImageOnGraphics | null;
    /** 开一本账：从开账（或者上一次取）到现在，问过的图里哪几张的像素要重拿。不用了 close。 */
    subscribe(): {
        take(): readonly Guid[];
        close(): void;
    };
    /** 问过的图里现在还没摊开的，等到都有了结果（摊开了，或者摊不开）。没有要等的 = 马上好；不会 rejected。要一张画面齐全的图的人先等它（导出一份副本时拍封面）。 */
    ready(): Promise<void>;
    /** 不再听文档。 */
    close(): void;
}
type Src = {
    readonly reader: AssetReader;
    subscribeChanges(want: {
        readonly json?: boolean;
        readonly blob?: boolean;
    }): DocumentChangeSubscription;
    onVisibleChanges(fn: (c: VisibleChanges) => void): () => void;
};
/** 一份文档的图的像素。warn = 摊开失败时往哪说（不许吞）。 */
export declare function openPaintImagePixels(doc: Src, warn: (msg: string) => void): PaintImagePixels;
/** 把一张图解开（异步）：解开好了这张图才能画（paint.stroke 对还收着的图说 imageNotReady）。已经解开 = 马上好。
 *  这样东西不在、不是一张画 = rejected。解开不是文档里的写，不进撤销。 */
export declare function readyPaintImage(reader: AssetReader, image: Guid): Promise<void>;
/** 交给别的程序用的一张图：整张画写成的 ORA（里面的 mergedimage.png = 合成好的一张），多大，有没有洞（alpha 不到一半的 texel）。
 *  inChart = 这一格在不在 chart 里（每一格归谁，由问的人答）。chart 外面的格连 alpha 一起填成最近的 chart 里的格（edge padding），洞也只数 chart 里面的：
 *  三维自己的画面不会取到 chart 外面，别的程序会。
 *  不是一张画、这一版读不了它的颜色 = null；解不开、现在合成不了（没有显卡接口）= rejected。模型进出工单第 2 刀（2026-12-29，Claude Code）；edge padding 2026-12-30，Claude Code。 */
export declare function paintImageForOthers(reader: AssetReader, image: Guid, inChart: (x: number, y: number) => boolean): Promise<{
    readonly ora: Uint8Array;
    readonly width: number;
    readonly height: number;
    readonly holes: boolean;
} | null>;
export {};
