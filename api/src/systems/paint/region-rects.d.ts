/** [x, x + w) × [y, y + h)。 */
export interface Rect {
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
}
/** 一块的外框里的格（裁到 width × height 里）。 */
export declare function cellsOf(b: readonly [number, number, number, number], width: number, height: number): Rect;
/** 盖住这些块的一个或者两个矩形。空的块不算；一块都没有 = 空的一串。 */
export declare function coverRects(blocks: readonly Rect[]): Rect[];
