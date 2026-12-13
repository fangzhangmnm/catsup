import { type ColorNames, type ColorWheelHandle } from "@internal/workbench-elements";
export type { ColorWheelHandle };
/** 色表上的问法（解析、联想、起名）；整页一份。 */
export declare function colorNames(): ColorNames;
/** 把色轮挂进 el（el 里多三个直系子节点）。onPickRequest 给了 = 画吸管钮。 */
export declare function mountColorWheel(el: HTMLElement, d: {
    getColor(): string;
    onPick(hex: string): void;
    onPickRequest?(): void;
}): ColorWheelHandle;
