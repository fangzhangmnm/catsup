/** 一颗钮。label = 钮下面的小字；title = 悬停提示（没有 = label）。 */
export interface OnScreenKeyFace {
    readonly id: string;
    readonly label: string;
    readonly icon?: string;
    readonly title?: string;
}
export interface OnScreenKeyRowInput {
    readonly latch?: OnScreenKeyFace;
    readonly tap?: OnScreenKeyFace;
}
export interface OnScreenKeyRow {
    set(input: OnScreenKeyRowInput): void;
    close(): void;
}
export declare function mountOnScreenKeyRow(el: HTMLElement, on: {
    readonly latch: (id: string, on: boolean) => void;
    readonly tap: (id: string) => void;
}): OnScreenKeyRow;
