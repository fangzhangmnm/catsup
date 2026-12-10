import type { Look } from "./check.ts";
type Marks = Look["marks"];
/** 一套选中色：marks = 整组换成这些（null = 跟画风）；scrub、warn = 将删、检查让开到的颜色（不给 = 用画风的警示色）。 */
export interface AccentChoice {
    readonly id: string;
    readonly label: string;
    readonly hint?: string;
    readonly marks: Omit<Marks, "warn" | "keep" | "faces"> | null;
    readonly scrub?: string;
    readonly warn?: string;
}
/** 选中色的几套（先后 = 下拉里的先后；第一套是默认）。 */
export declare const ACCENTS: readonly AccentChoice[];
export declare const DEFAULT_ACCENT: string;
export declare const accentOf: (id: string) => AccentChoice;
/** 一档：id 进下拉、不进文件（文件里是轴的值）；group = 下拉里的小标题（同一组挨着放）。 */
interface Choice<T> {
    readonly id: string;
    readonly label: string;
    readonly group: string;
    readonly hint?: string;
    readonly value: T;
}
/** 像素的几档。铺满：一个画面像素 = 几个 CSS 像素。固定屏：画面就这么多像素，放大取整数倍、居中、四周黑边（表照实验室 lab/core.js 的 LOWREZ，那张表照 user 的 Unity 工具 LowRezRendering）。 */
export declare const PIXEL_CHOICES: readonly Choice<Look["pixel"]>[];
/** 屏幕的几档（实验室 lab/app.js SCREENS，按物理画；残影、机框、CRT 的弧面没搬）。辉光 + 暗角那一档是 CRT Tron 那一份（暗角要配辉光才画，引擎的 lookGaps）。 */
export declare const SCREEN_CHOICES: readonly Choice<Look["screen"]>[];
/** 下拉里「文件里的值不是上面哪一档」时的那一档（灰着、选不了）。 */
export declare const OTHER_CHOICE = "other";
/** 两份 JSON 的值一样（对象不看键的先后）。比画风、比轴的值用：文件里读来的那一份键的先后可以和程序里的不一样，也可以带着程序不认识的格。 */
export declare function sameValue(a: unknown, b: unknown): boolean;
/** 这一份画风的像素、屏幕落在哪一档（都不是 = OTHER_CHOICE）。 */
export declare const pixelChoiceOf: (look: Look) => string;
export declare const screenChoiceOf: (look: Look) => string;
export {};
