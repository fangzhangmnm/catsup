export interface BreakItem {
    /** 这一样的宽（像素）。 */
    readonly width: number;
    /** 连着的、同名的几样是一组，组里面不断。 */
    readonly group?: string;
    /** 和前一样黏在一起（不在它前面断）。 */
    readonly glue?: "prev";
}
/** 每一行 = [从第几样, 到第几样)（左闭右开）。gap = 同一行里两样之间的空。 */
export declare function breakLines(items: readonly BreakItem[], maxWidth: number, gap: number): readonly (readonly [number, number])[];
/** 一块东西最多能有多宽（像素）：临时把它拉满（宽 = 100vw，照样受它自己的 max-width 管）、量完还原。
 *  一块跟着内容缩的东西（右下角的工具仪表盘）此刻的宽不是「一行最多多宽」——拿此刻的宽来断，会越断越窄（user 2026-12-03「小窗不应该那么高，还是尽量宽而不是高」）。 */
export declare function maxWidthOf(el: HTMLElement): number;
export interface LineItem {
    readonly el: HTMLElement;
    readonly group?: string;
    readonly glue?: "prev";
}
/**
 * 把 items 摆进 host：一行一个 div.line（样子归调用的人的样式：对齐、行距）。maxWidth = 一行最多多宽（像素）；gap = 同一行里两样之间的空（和样式里的 gap 写成同一个数）。
 * host 要已经在页面上（要量宽度）。
 */
export declare function layoutLines(host: HTMLElement, items: readonly LineItem[], maxWidth: number, gap: number): void;
/** 已经用 layoutLines 摆好的 items 现在还断在原来的地方吗（里面的字变了、宽度变了之后问）。原地量，不挪任何元素；断的地方变了才要再叫 layoutLines（它会挪元素）。 */
export declare function linesStillFit(host: HTMLElement, items: readonly LineItem[], maxWidth: number, gap: number): boolean;
