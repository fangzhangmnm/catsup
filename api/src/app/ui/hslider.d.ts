import type { BlockKeys } from "../../user-space/input-abstraction/index.ts";
import { type FaderRange } from "./fader-scale.ts";
export interface HSliderOpts extends FaderRange {
    readonly ariaLabel: string;
    readonly value: number;
    readonly colors?: readonly string[];
    readout(v: number): string;
    /** 交值。changing = 手还没松（拖着、按着方向键）。 */
    onInput(v: number, changing: boolean): void;
}
export interface HSlider {
    readonly el: HTMLElement;
    readonly keyboard: BlockKeys; /** 外面来的值（没在拖的时候叫）。 */
    set(v: number): void;
    dragging(): boolean;
}
/** 拖着的滑条带这个类（样式用）。 */
export declare const DRAGGING_CLASS = "is-dragging";
export declare function createHSlider(o: HSliderOpts): HSlider;
