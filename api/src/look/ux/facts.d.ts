import { type Look } from "../render-engine.ts";
/** 选中的那一套（sRGB 的数）：面、边、点各自选中、Active 的颜色，悬停的面，警示色；keep = 这一套是画风自己的一部分，本机的选中色不换它。 */
export interface SelectionSet {
    readonly face_selected: number;
    readonly face_active: number;
    readonly face_hover: number;
    readonly edge_selected: number;
    readonly edge_active: number;
    readonly point_selected: number;
    readonly point_active: number;
    readonly warn: number;
    readonly keep: boolean;
}
export interface LookFacts {
    /** 背景色。 */
    readonly background: number;
    /** 线是发光的 = 线色；不是 = null。 */
    readonly glow_line: number | null;
    /** 画面只有这几个颜色时的色板（第一个 = 最暗）；不限 = null。 */
    readonly palette: readonly number[] | null;
    /** 画风推荐的选中的那一套。 */
    readonly selection: SelectionSet;
    /** 画在量化之后的用的那一套：这块屏颜色不够、推荐的那一套是照它的几个颜色挑的（墨、几档灰）= 换成缺省的那一套；别的画风 = 和 selection 一样。 */
    readonly selection_in_color: SelectionSet;
    /** 画面只有深浅、没有颜色（黑白、几档灰）= 选中和没选中只能靠形状分：最深、最浅两端各是什么颜色；有颜色 = null。 */
    readonly shades: {
        readonly dark: number;
        readonly light: number;
    } | null;
    /** 自己发光的单色屏（画面是反的：纸黑、墨亮）：亮的点是什么颜色；别的 = null。画在屏幕之后的不过面板，要自己换成亮的。 */
    readonly lit: number | null;
    /** 固定屏的短边几个画面像素；不是固定屏 = null。 */
    readonly screen_short_side: number | null;
    /** 画面有没有像素化（固定屏，或者一个画面像素比一个 CSS 像素大）；没有 = 编辑辅助的三档是同一个样子。 */
    readonly pixelated: boolean;
    /** 固定屏一共几个画面像素（宽 × 高）；不是固定屏 = null。 */
    readonly screen_pixels: number | null;
}
/** 一份画风（轴的值）的几样事实。同一份值只算一次。 */
export declare function lookFacts(look: Look): LookFacts;
