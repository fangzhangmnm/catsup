export interface WindowRect {
    readonly left: number;
    readonly top: number;
    readonly w: number;
    readonly h: number;
}
/** 窗和窗之间留的缝（CSS px）。 */
export declare const WINDOW_GAP = 8;
/** 错开的步长（CSS px）：一个标题栏的高度。 */
export declare const CASCADE_STEP = 32;
export declare function firstOpenSpot(want: WindowRect, others: readonly WindowRect[], viewport: {
    readonly w: number;
    readonly h: number;
}): {
    left: number;
    top: number;
};
