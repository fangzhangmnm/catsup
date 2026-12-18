export interface Bitmap {
    readonly width: number;
    readonly height: number;
    /** 4 × width × height 个字节。 */
    readonly data: Uint8ClampedArray;
}
/** 解码的口：一张图的字节（和可以有的 MIME 类型）→ 位图。解不了 = 抛（或者交回的 Promise 被拒）。 */
export type Decode = (bytes: Uint8Array, mimeType?: string) => Promise<Bitmap>;
/** 位图的样子对不对：宽高是正整数、字节数是 4 × 宽 × 高。对 = null。 */
export declare function bitmapProblem(b: Bitmap): string | null;
/** 有没有不是完全不透明的像素。 */
export declare function hasAlpha(b: Bitmap): boolean;
