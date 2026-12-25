/** 盒子在数组里的排法：下界 x y z、上界 x y z；存两个盒子时后面再接终点的六个数。 */
export interface RowBoxes {
    /** true = 一行有起点和终点两个盒子（12 个数）；false = 一个（6 个数）。 */
    readonly moving: boolean;
    /** 把这一行现在的盒子写进 out。只会问活着的行。 */
    box(row: number, out: Float64Array): void;
}
/** 要问的东西：同样的排法；moving = 从头一个盒子走到第二个。已经往外扩好距离。 */
export interface BoxQuery {
    readonly moving: boolean;
    readonly box: Float64Array;
}
/** 不大于 x 的最大的 float32。 */
export declare function below(x: number): number;
/** 不小于 x 的最小的 float32。 */
export declare const above: (x: number) => number;
/** 两样各自走动的盒子有没有可能碰到：每根轴上「甲的下界 ≤ 乙的上界」「乙的下界 ≤ 甲的上界」，都要在同一对参数 (t, u) 上成立。宁可多报。 */
export declare function boxesMayMeet(a: ArrayLike<number>, at: number, aMoving: boolean, q: ArrayLike<number>, qMoving: boolean): boolean;
export declare class TwoBoxTree {
    #private;
    /** 上一次 query 看了几个节点、现问了几行的盒子（对照实验和测试读）。 */
    readonly visited: {
        nodes: number;
        rows: number;
    };
    constructor(rows: RowBoxes);
    get size(): number;
    /** 树有几层（空的 = 0）。 */
    get levels(): number;
    /** 数组一共占多少字节。 */
    get bytes(): number;
    has(row: number): boolean;
    /** 整份重建：树里就是这几行（不重）。会改动 rows 里的先后。end = 行号都小于它。 */
    build(rows: Int32Array, end: number): void;
    /** 这几行可能变过（活没活、在哪）：先从树里拿掉，活着的照现在的盒子再放进去。别的行没变。rows 不重。 */
    update(rows: ArrayLike<number>, alive: (row: number) => boolean): void;
    /** 可能碰到 q 的行，一行叫一次 each。先后没有意思；each 里不许改树。 */
    query(q: BoxQuery, each: (row: number) => void): void;
    /** 树里的行号，升序。 */
    rows(): number[];
    /** 整棵查一遍（测试和名单的照片用）：盒子正好是下面的行现在的盒子的并、高度差不超过 1、行号对得上。没毛病 = null。 */
    problem(): string | null;
}
