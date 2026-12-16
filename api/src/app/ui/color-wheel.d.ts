import { type ColorNames, type ColorWheelHandle } from "@internal/workbench-elements";
export type { ColorWheelHandle };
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
/** 把色轮挂进 el（el 里多三个直系子节点）。onPickRequest 给了 = 画吸管钮。 */
export declare function mountColorWheel(el: HTMLElement, d: {
    getColor(): string;
    onPick(hex: string, changing: boolean): void;
    onPickRequest?(): void;
}): ColorWheelHandle;
