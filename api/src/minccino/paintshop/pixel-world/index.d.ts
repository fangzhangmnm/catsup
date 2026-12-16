import "./backdrop2d.js";
import "./soft-sky.js";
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
/** 柔的天烘一张要的东西：key 一样的 shader 只编译一次；fs 带着「#version 300 es」那一行。 */
export interface SoftSkyBake {
    readonly key: string;
    readonly fs: string;
    readonly uniforms: Readonly<Record<string, number | readonly number[]>>;
    readonly ints: Readonly<Record<string, number>>;
    /** 一张只读的 RGBA32F 小贴图（圆的清单）；没有 = 这个天不用。 */
    readonly texture?: {
        readonly name: string;
        readonly w: number;
        readonly h: number;
        readonly data: Float32Array;
    };
}
export interface SoftSky {
    accepts(spec: object): boolean;
    /** w × h = 全景图多大（只管清晰度）；fovY = 屏里看到的竖直视场角（弧度，图案大小照它定）。 */
    prepare(spec: object, size: {
        readonly w: number;
        readonly h: number;
        readonly fovY: number;
    }): SoftSkyBake;
}
export declare const SOFT_SKY: SoftSky;
