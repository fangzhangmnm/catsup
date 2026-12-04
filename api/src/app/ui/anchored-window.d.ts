import { type AnchorRule } from "./anchored-placement.ts";
export declare class AnchoredWindow {
    private readonly anchor;
    private readonly rules;
    private readonly gap;
    private readonly margin;
    readonly el: HTMLDivElement;
    private readonly ro;
    private readonly onChange;
    constructor(anchor: HTMLElement, rules: readonly AnchorRule[], className: string, gap?: number, margin?: number);
    /** 照规则重新摆一次（窗里的东西换了、钉着的元素挪了，ResizeObserver 接不住的时候叫）。 */
    place(): void;
    dispose(): void;
}
