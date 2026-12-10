import { type Look } from "../minccino/index.ts";
export type { Look };
/** 一份画风：七条轴都在、程序认识的格都对。 */
export declare function isLook(v: unknown): v is Look;
/** 用户存的一个 preset：名字（不空）+ 一份画风。 */
export interface LookPreset {
    readonly name: string;
    readonly look: Look;
}
export declare const isLookPreset: (v: unknown) => v is LookPreset;
/** 这一份画风里引擎画不出来、照最近的画了的几样（每样一句话；空 = 都照着画）。文件里的值不动。 */
export declare const lookGaps: (look: Look) => readonly string[];
