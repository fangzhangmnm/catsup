import "./backdrop2d.js";
export { LAB_SKIES } from "./skies.ts";
export interface PixelBackdrop {
    /** 这份天的数据是不是 2D 背景板。 */
    accepts(spec: object): boolean;
    /** 烘一张全景（w × h 的 RGBA，第 0 行 = 正上方）；radPerPx 不给 = 参考屏（NDS 竖直 45°、192 行）。 */
    bake(spec: object, size: {
        readonly w: number;
        readonly h: number;
        readonly radPerPx?: number;
    }): Uint8ClampedArray;
}
export declare const PIXEL_BACKDROP: PixelBackdrop;
