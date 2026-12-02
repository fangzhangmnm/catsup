import type { InteractionUiInterface } from "../interaction/ui-interface.ts";
import type { AdapterPart } from "./part.ts";
/** 拖着动相机的三个连续的量往哪送（壳递进来；量的单位 = CSS 像素、倍数）。 */
export interface ViewNavigation {
    /** 环绕：这一下挪了多少像素。 */
    orbit(dxPx: number, dyPx: number): void;
    /** 平移：这一下挪了多少像素。 */
    pan(dxPx: number, dyPx: number): void;
    /** 缩放：视野乘多少。 */
    zoomBy(factor: number): void;
}
export declare function viewColumnPart(d: {
    readonly ui: InteractionUiInterface;
    readonly nav: ViewNavigation;
    readonly root: HTMLElement;
}): AdapterPart;
