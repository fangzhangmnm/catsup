import { type FaderRange } from "./fader-scale.ts";
export interface HSliderOpts extends FaderRange {
    readonly ariaLabel: string;
    readonly value: number;
    readonly colors?: readonly string[];
    readout(v: number): string;
    /** 每动一下都叫（改旁边的数字用）。 */
    onMove(v: number): void;
    /** 交值：一帧最多一次。 */
    onInput(v: number): void;
}
/** 拖着的滑条带这个类：宿主重画前看它（field-control.ts 的 fieldEditing），拖着时把它换掉 = 指针捕获断掉。 */
export declare const DRAGGING_CLASS = "is-dragging";
export declare function createHSlider(o: HSliderOpts): HTMLElement;
