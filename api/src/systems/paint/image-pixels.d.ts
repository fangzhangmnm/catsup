import type { AssetReader, DocumentChangeSubscription, Guid } from "../../document-model/asset-workpiece/index.ts";
/** 一张图合成好的像素：sRGB、不预乘、行从上到下（pixel_format 1.0.0 写的那三样）。 */
export interface ImagePixels {
    readonly width: number;
    readonly height: number;
    readonly rgba: Uint8Array;
}
export interface PaintImagePixels {
    /** 这张图现在的像素；读不了、还收着 = null（见文件头）。 */
    pixels(image: Guid): ImagePixels | null;
    /** 开一本账：从开账（或者上一次取）到现在，问过的图里哪几张的像素要重拿。不用了 close。 */
    subscribe(): {
        take(): readonly Guid[];
        close(): void;
    };
    /** 不再听文档。 */
    close(): void;
}
type Src = {
    readonly reader: AssetReader;
    subscribeChanges(want: {
        readonly json?: boolean;
        readonly blob?: boolean;
    }): DocumentChangeSubscription;
};
/** 一份文档的图的像素。warn = 摊开失败时往哪说（不许吞）。 */
export declare function openPaintImagePixels(doc: Src, warn: (msg: string) => void): PaintImagePixels;
export {};
