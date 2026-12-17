import type { PaintFinalSurface } from "../reads.ts";
/** 一颗笔尖 × 一个三角形。 */
export interface TipOnTriangle {
    /** 单子里的第几颗（从 0 起）。 */
    readonly tip: number;
    /** 画布上要画的矩形（格，含两头，裁在画布里）。 */
    readonly x0: number;
    readonly y0: number;
    readonly x1: number;
    readonly y1: number;
    /** 三个角的位置减去球心（米，x、y、z 三个一组）。 */
    readonly position: readonly number[];
    /** 三个角的 uv 减去 origin（格，u、v 两个一组）。 */
    readonly uv: readonly number[];
    readonly originX: number;
    readonly originY: number;
    /** 第 i 位 = 角 i → 角 i + 1 那条边是这张面的边。第 3 + 2i、4 + 2i 位 = 隔着第 i 条边的那个三角形的另两条边（角 i → across i、across i → 角 i + 1）是这张面的边。 */
    readonly outline: number;
    /** 第 i 条边隔壁那个三角形剩下的角的 uv 减去 origin（三条边，u、v 两个一组）；是面的边 = 0 0（不用看）。 */
    readonly across: readonly number[];
    readonly radius: number;
    readonly alpha: number;
}
/** 这一段笔尖的每一份，照笔尖的先后（同一颗的挨在一起）。没有位置的面、画布上没有面积的三角形、画布外面的不在里面。width、height = 画布多大。 */
export declare function tipsOnTriangles(surface: PaintFinalSurface, tips: Float64Array, width: number, height: number): TipOnTriangle[];
/** 点了名的存着的面里，有位置、而占着的格里没有一个画上的几张（从小到大）。mirror、细分出来的画上了也算存着的那一张画上了。
 *  占着的格 = 它的每个三角形在小库 texel-range 里的范围：斜边的面旁边挨着别的面的笔迹时会算成画上了（多留，不错删；绘制返工工单 15.3）。 */
export declare function facesNotPainted(surface: PaintFinalSurface, stored: ReadonlySet<number>, painted: (x: number, y: number) => boolean): number[];
