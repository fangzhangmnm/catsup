import { type ColorNames, type ValueControl, type ValueControlOpts } from "@internal/workbench-elements";
/** 色表上的问法（解析、联想、起名）；整页一份。 */
export declare function colorNames(): ColorNames;
/** 给颜色起名的口（按颜色拆图层：新图层的名字 = 色名；绘制工单第 64 刀）：几套色名 = 色表里能起名的词库，一开始用中文界面的那一套（中国传统色）。
 *  第一次真的要起名、要列出来时才建索引。 */
export declare function colorNaming(): {
    readonly sets: {
        id: string;
        label: string;
    }[];
    readonly initial: string;
    name(set: string, color: string): string;
};
/** 挂一个色轮（库的 value-control 那种写法；值 = "#rrggbb"），el 由叫的人放进页面。onPickRequest 给了 = 画吸管钮。 */
export declare function mountColorWheel(d: ValueControlOpts<string> & {
    onPickRequest?(): void;
}): ValueControl<string>;
