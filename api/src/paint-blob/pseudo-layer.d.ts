import type { PaintingGraphics, PaintingRect, WrappedThinLayer } from "./painting.ts";
/** 盖在一个图层上的一张图：两种交法共有的。 */
interface Covering {
    /** true = 照这张图的 alpha 擦掉图层；false = 盖在图层上面。 */
    readonly erase: boolean;
    /** 占着的矩形（画布坐标，格）：矩形外面是透明的。 */
    readonly box: PaintingRect;
}
/** 交像素的那一种。 */
export interface PseudoLayerPixels extends Covering {
    /** 这个矩形里现在的像素：预乘 RGBA、每通道 8 位、照行排、第 0 行在上。问的矩形可以不在 box 里（那里答透明）。 */
    pixels(rect: PaintingRect): Uint8Array;
}
/** 交贴图的那一种：和画布一样大，预乘 RGBA、每通道 8 位、第 0 行在上；归叫的人，这里不删。 */
export interface PseudoLayerTexture extends Covering {
    texture(): unknown;
}
export type PseudoLayerImage = PseudoLayerPixels | PseudoLayerTexture;
/** 一个图层的那一格。 */
export interface PseudoLayer {
    show(image: PseudoLayerImage, changed: PaintingRect | null): void;
    clear(): void;
}
/** 包好的一格：交给合成、落层的那张图，和它占着的矩形（裁在画布里）。 */
export interface WrappedPseudoLayer {
    readonly layer: number;
    readonly erase: boolean;
    readonly box: PaintingRect;
    readonly wrap: Pick<WrappedThinLayer, "tex">;
}
export declare const unionRect: (a: PaintingRect, b: PaintingRect) => PaintingRect;
/** 裁在画布里的那一块；没有 = null。 */
export declare const onCanvas: (r: PaintingRect, width: number, height: number) => PaintingRect | null;
/** 一张画的全部的格。changed = 盖着的样子变了哪一块（画的底座拿它记「要重新合成」）。 */
export declare class PseudoLayers {
    private readonly _slots;
    private readonly _changed;
    constructor(changed: (rect: PaintingRect) => void);
    /** layer 这个图层的那一格；同一个图层每次交的是同一个把手。 */
    of(layer: number): PseudoLayer;
    /** 有图盖着的图层（照第一次问到的先后）。 */
    shown(): number[];
    /** layer 这一格现在的图，包在这个显卡接口上、像素是新的；格是空的、整张图在画布外面 = null。width、height = 画布现在多大。 */
    wrapped(layer: number, graphics: PaintingGraphics, width: number, height: number): WrappedPseudoLayer | null;
    /** 显卡画面丢了：包着的都没了，下一次要用时重包。 */
    lost(): void;
    /** 全部清空（放掉内核时）。 */
    clear(): void;
}
export {};
