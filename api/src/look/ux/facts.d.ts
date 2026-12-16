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
}
/** 一份画风（轴的值）的几样事实。同一份值只算一次。 */
export declare function lookFacts(look: Look): LookFacts;
/** 交给渲染引擎的画风（第 5 刀引擎的选中色的口拿掉时一起拿掉）：选中的那一套「不换」的记号关掉，引擎的标记槽一律照画风的函数合成好的那一套画
 *  （./to-engine.ts 的 engineAccent）——谁盖谁只在画风的函数里定，引擎里那一条判断不再起作用。别的格一个不动。 */
export declare function engineLook(look: Look): Look;
