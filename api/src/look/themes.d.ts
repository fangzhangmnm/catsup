import { type LookMarks } from "./render-engine.ts";
export interface Theme {
    readonly id: string;
    readonly name: string;
    readonly note: string;
    readonly marks: LookMarks;
}
export declare const THEMES: readonly Theme[];
/** 这个名字的主题色填什么；不认识 = null。 */
export declare const themeMarks: (id: string) => LookMarks | null;
export declare const themeName: (id: string) => string;
/** 一套选中色是表里哪一套（给「跟环境（…）」那一档起名字用）；都不是 = null。 */
export declare const themeOf: (m: LookMarks) => Theme | null;
