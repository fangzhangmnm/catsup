import type { Look } from "./render-engine.ts";
import type { DeviceBlock } from "./stored.ts";
type Marks = Look["marks"];
/** 一套选中色：marks = 整组换成这些（null = 跟画风）；scrub、warn = 将删、检查让开到的颜色（不给 = 用画风的警示色）。 */
export interface AccentChoice {
    readonly id: string;
    readonly label: string;
    readonly hint?: string;
    readonly marks: Omit<Marks, "warn" | "keep"> | null;
    readonly scrub?: string;
    readonly warn?: string;
}
/** 选中色的几套（先后 = 下拉里的先后；第一套是默认）。 */
export declare const ACCENTS: readonly AccentChoice[];
export declare const DEFAULT_ACCENT: string;
export declare const accentOf: (id: string) => AccentChoice;
/** 一档：id 进下拉、不进文件（文件里是那一块的值）；group = 下拉里的小标题（同一组挨着放）。 */
export interface BlockChoice {
    readonly id: string;
    readonly label: string;
    readonly group?: string;
    readonly hint?: string;
    readonly value: unknown;
}
/** 设备填的一块在面板上的一格：名字、几档。下拉里第一档永远是「跟设备」（界面加，不在这张表里）。 */
export interface BlockField {
    readonly block: DeviceBlock;
    readonly label: string;
    readonly choices: readonly BlockChoice[];
}
/** 设备填的七块各有哪几档（值都是文件里那一块的样子）。两色、壳、辉光的数不在这里另抄一份：取设备表里现成的。
 *  像素：「铺满（设备的像素大小）」「固定屏」不写 sizePx = 一个画面像素看上去多大照设备的（src/look/stored.ts 的 StoredPixel）。 */
export declare const BLOCK_FIELDS: readonly BlockField[];
/** 抖动的两档（颜色轴里画风自己的那一半，不归设备）。 */
export declare const DITHER_CHOICES: readonly {
    readonly id: string;
    readonly label: string;
    readonly hint: string;
}[];
/** 下拉里「文件里的值不是上面哪一档」时的那一档（灰着、选不了）。 */
export declare const OTHER_CHOICE = "other";
/** 两份 JSON 的值一样（对象不看键的先后）。比画风、比轴的值用：文件里读来的那一份键的先后可以和程序里的不一样，也可以带着程序不认识的格。 */
export declare function sameValue(a: unknown, b: unknown): boolean;
/** 这一块的值落在哪一档（都不是 = OTHER_CHOICE）。像素那一块：设备给的值带着 sizePx，固定屏只比宽高。 */
export declare function blockChoiceOf(f: BlockField, value: unknown): string;
/** 设备给这一块填的是什么，说成几个字（「跟设备」那一档后面的括号里）。 */
export declare function describeBlock(f: BlockField, value: unknown): string;
/** 一份分辨率说成几个字：固定屏 = 宽×高（像素不是方的再写高宽比），铺满 = 像素 ×n，只定比例 = 比例。 */
export declare function describePixel(value: unknown): string;
/** 视场角的几档预设（竖直，度；画风的「摄像机」那一节，2026-12-16）。毫米 = 全画幅相机（感光面高 24 mm）的等效焦距：12 ÷ tan(视场角 ÷ 2)。 */
export declare const FOV_PRESETS: readonly {
    readonly id: string;
    readonly deg: number;
    readonly name: string;
    readonly note: string;
}[];
export {};
