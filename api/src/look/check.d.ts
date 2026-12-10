import type { Look } from "../minccino/index.ts";
export type { Look };
/** 一份画风：八条轴都在、程序认识的格都对。 */
export declare function isLook(v: unknown): v is Look;
/** 用户存的一个 preset：名字（不空）+ 一份画风。 */
export interface LookPreset {
    readonly name: string;
    readonly look: Look;
}
export declare const isLookPreset: (v: unknown) => v is LookPreset;
