import type { StoredLook, StoredPixel } from "./stored.ts";
export type { StoredLook };
/** 摄像机那一格是 2.23.0 存的老名字 fov_y（2026-12-17 改名）：退役，读的时候不理、存的时候不写，整份画风照样合法。 */
export declare const hasRetiredFovY: (camera: unknown) => boolean;
/** 文件里的一份画风（src/look/stored.ts 的 StoredLook）：写了画风模板（preset）= 模板填的几格写了的都对、没写的跟模板；没写模板 = 那几格都得在。屏幕的七块写了的都对。
 *  模板、屏幕模板的名字只要是一个不空的词：这个程序不认识的照样合法（填的时候照「线稿」/「不模拟」、说一句）。 */
/** 画风模板、环境预设填的几格各自的检查（叠上改了的参数之后查；src/look/stored.ts 的 fillTemplate 用）。 */
export declare const CELL_CHECKS: Readonly<Record<"light" | "surface" | "environment" | "shading" | "line" | "marks" | "color", (v: unknown) => boolean>>;
export declare function isStoredLook(v: unknown): v is StoredLook;
/** 用户存的一个 preset：名字（不空）+ 一份画风。 */
export interface LookPreset {
    readonly name: string;
    readonly look: StoredLook;
}
/** 用户存的分辨率（名字 + 像素那一块：宽、高、像素的高宽比一起存；look 子模块 2.18.0，user 12-15「分辨率应该也能自己设置和保存预设」「分辨率和aspect也是一起的」）。 */
export interface PixelPreset {
    readonly name: string;
    readonly pixel: StoredPixel;
}
export declare const isPixelPreset: (v: unknown) => v is PixelPreset;
export declare const isLookPreset: (v: unknown) => v is LookPreset;
