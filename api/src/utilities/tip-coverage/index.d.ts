/** 吃满 = 这个整数。 */
export declare const COVERAGE_ONE = 32768;
/** 一颗笔尖在单子里占几个数：球心 x、y、z，半径，浓度（0–1）。 */
export declare const TIP_STRIDE = 5;
export interface CoverageCells {
    readonly count: number;
    /** 一格两个数：列、行。 */
    readonly cell: Int32Array;
    /** 一格三个数：这一格的空间位置。一格有几个主人 = 这一格出现几次。 */
    readonly position: Float64Array;
}
export interface TipShape {
    /** 硬度 0–1：硬芯占半径的多少。 */
    readonly hardness: number;
    /** 一笔之内怎么攒。 */
    readonly accumulate: "max" | "over";
    /** 像素笔：球里面的格吃满（乘浓度），没有边缘的过渡。 */
    readonly pixel: boolean;
}
/** 每颗笔尖自己的那几个数（标准答案和显卡版用同一份）。count = 算数的笔尖有几颗（不算的已经拿掉，先后不变）。 */
export interface PreparedTips {
    readonly count: number;
    /** 一颗一个数：它是进来的单子里的第几颗。 */
    readonly source: Int32Array;
    /** 一颗三个数：球心，32 位小数。 */
    readonly center: Float32Array;
    /** 一颗一个数：倍数 2^e。 */
    readonly scale: Float32Array;
    /** 一颗一个数：半径的两倍（32 位小数）。位置和球心在一个方向上差得比它多 = 不吃。 */
    readonly reach: Float32Array;
    readonly radius: Int32Array;
    readonly core: Int32Array;
    readonly alpha: Int32Array;
}
/** 格并好之后的样子：第 i 格的位置 = position 里从 start[i] 起的 start[i + 1] − start[i] 个（一个三个数，32 位小数）。先后 = 每一格第一次出现的先后。 */
export interface GroupedCells {
    readonly count: number;
    /** 一格两个数：列、行。 */
    readonly cell: Int32Array;
    /** count + 1 个。 */
    readonly start: Int32Array;
    readonly position: Float32Array;
}
export declare function prepareTips(tips: Float64Array, shape: TipShape): PreparedTips;
export declare function groupCells(cells: CoverageCells): GroupedCells;
/** 整数的那一份（0–32768），一格一个，照 grouped 的先后。显卡版对拍的就是这个。
 *  from = 接着攒：这些格已经吃了多少（同一批格、同一个先后；前面的笔尖攒出来的）。给了它 = 只算新来的笔尖，结果和把前后的笔尖放在一串里从头算一位不差。
 *  sits = 进来的单子里第 i 颗笔尖一定吃到第几格（grouped 的先后；−1 = 没有点名）：那一格吃这颗的 alpha，不看位置。 */
export declare function coverageUnits(grouped: GroupedCells, tips: PreparedTips, shape: TipShape, from?: Uint16Array, sits?: Int32Array): Uint16Array;
/** 每一格吃多少（0–1），照 cells 的先后；同一格出现几次的取大的、只交一次（先后 = 第一次出现的先后）。tips = 一颗 TIP_STRIDE 个数。
 *  from = 接着攒（同 coverageUnits）：上一次对同一批 cells 交出来的那一份。 */
export declare function tipCoverage(cells: CoverageCells, tips: Float64Array, shape: TipShape, from?: Float32Array): Float32Array;
