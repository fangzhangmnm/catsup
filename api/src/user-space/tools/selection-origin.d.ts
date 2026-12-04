export interface SelectionOrigin {
    /** 工具自己的手势（不是从把手起手的）落定了：落定后的选区 = 直接拖出来的。 */
    madeByDrag(selection: string): void;
    /** 人选了 / 换了工具：照常出。 */
    reset(): void;
    /** 这一份选区要不要安静（不出把手、小页）。选区已经变了 = 不安静，并且忘掉。 */
    quiet(selection: string): boolean;
}
export declare function openSelectionOrigin(): SelectionOrigin;
