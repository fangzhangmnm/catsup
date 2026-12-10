import type { StoredLook } from "./stored.ts";
export type { StoredLook };
export { lookGapsOf } from "../minccino/index.ts";
export type { Look, LookCell, LookColor, LookColorAxis, LookEnvironment, LookGlow, LookLighting, LookLine, LookMarks, LookPanel, LookPixel, LookShell, LookSurface } from "../minccino/index.ts";
/** 文件里的一份画风（src/look/stored.ts 的 StoredLook）：光照、表面、环境、线、选中的那一套、色板和抖动、设备的名字都在；设备填的七块写了的都对。
 *  设备的名字只要是一个不空的词：这个程序不认识的设备照样合法（填的时候照「无」、说一句）。 */
export declare function isStoredLook(v: unknown): v is StoredLook;
/** 用户存的一个 preset：名字（不空）+ 一份画风。 */
export interface LookPreset {
    readonly name: string;
    readonly look: StoredLook;
}
export declare const isLookPreset: (v: unknown) => v is LookPreset;
