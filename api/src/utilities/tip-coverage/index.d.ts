/** 吃满 = 这个整数。 */
export declare const COVERAGE_ONE = 32768;
/** 一颗笔尖在单子里占几个数：球心 x、y、z，半径，浓度（0–1）。 */
export declare const TIP_STRIDE = 5;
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
export declare function prepareTips(tips: Float64Array, shape: TipShape): PreparedTips;
/** 一格的一个位置对第 k 颗笔尖吃多少（整数，0–32768；文件头 ①②）。k = prepareTips 交的里面的第几颗；pixel = 像素笔。
 *  一格有几个位置 = 各问一次、取大的。 */
export declare function tipEats(tips: PreparedTips, k: number, pixel: boolean, x: number, y: number, z: number): number;
/** 一笔之内，一格攒到 had 之后又来一颗吃 eaten 的：攒到多少（整数，0–32768）。笔尖照先后一颗一颗来；从哪一颗断开、分几次算，结果一位不差。 */
export declare function accumulate(had: number, eaten: number, how: TipShape["accumulate"]): number;
