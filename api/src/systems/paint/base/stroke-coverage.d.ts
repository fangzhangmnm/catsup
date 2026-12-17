import type { Guid } from "../../../document-model/asset-workpiece/index.ts";
import { type PaintingRect } from "../../../paint-blob/painting.ts";
import type { TexelOwnersOf } from "../../../derived-data/texel-owners/index.ts";
import type { DerivedDataSource } from "../../api/registry.ts";
import { type PaintFinalSurface } from "../reads.ts";
import { type StrokeTipShape } from "./tips-on-surface.ts";
/** 画在哪份表面上。owners 叫了才去算「每一格归谁」；读不出 = null。 */
export interface StrokeSurface {
    readonly surface: PaintFinalSurface;
    owners(): TexelOwnersOf | null;
}
/** 一笔的笔：笔尖的样子、颜色（sRGB，0–1）。 */
export interface StrokeCoverageBrush {
    readonly shape: StrokeTipShape;
    readonly color: readonly [number, number, number];
}
/** 收笔时说的：画到的（落成每通道 8 位看得见的）texel 有几个、写过的 texel 围着的矩形（没写过 = null）、点了名的面里一个看得见的 texel 都没有的几张。 */
export interface StrokeCoverageEnd {
    readonly cells: number;
    readonly box: PaintingRect | null;
    readonly unpainted: readonly number[];
}
/** 上好颜色的图怎么交：要像素时回头问（CPU），或者一张和画布一样大的贴图（显卡）。 */
export type StrokeCoveragePicture = {
    pixels(rect: PaintingRect): Uint8Array;
} | {
    texture(): unknown;
};
export interface StrokeCoverage {
    /** 攒着的不在了：扔掉这一份、另开一份、照源头从头来。 */
    lost(): boolean;
    /** 接着攒定了的这一段，再把尾巴整个换成给的这一串（以定了的为底，从不攒进去）。交回图上变了的矩形（没变 = null）；表面读不出来 = false。 */
    add(on: StrokeSurface, settled: Float64Array, tail: Float64Array): PaintingRect | null | false;
    /** 图占着的矩形（定了的和尾巴一起；外面是透明的）；什么都没有 = null。可以比写到的大。 */
    readonly box: PaintingRect | null;
    readonly picture: StrokeCoveragePicture;
    /** 收笔前问一次（这时没有尾巴）。laid = 点名的存着的面；没有位置的不算在 unpainted 里。 */
    finish(on: StrokeSurface, laid: ReadonlySet<number>): StrokeCoverageEnd;
    /** 手上占多少字节（量内存用）。 */
    readonly bytes: number;
    /** 不用了。 */
    release(): void;
}
export interface StrokeCoverageMaker {
    /** 开一份笔迹缓冲；canvas = 画布现在多大（随时问）。开不了 = null。 */
    open(brush: StrokeCoverageBrush, canvas: () => {
        readonly width: number;
        readonly height: number;
    }): StrokeCoverage | null;
    /** 接下来要在这么大的画布上下笔：要先开的现在开好。叫几遍都一样；没叫过只是第一笔慢一点。 */
    prepare(canvas: {
        readonly width: number;
        readonly height: number;
    }): void;
}
/** 总接线在建文档时递：这份文档上圆笔的笔迹缓冲由谁开（显卡的那一份）。不递 = 都用 CPU 的。一份文档递一次。 */
export declare function configureStrokeCoverage(src: Pick<DerivedDataSource, "derived">, maker: StrokeCoverageMaker): void;
/** 照笔尖的一笔用哪一份。像素笔 = CPU 的（user 12-17：「像素笔 油漆桶可以CPU版，好写」）。 */
export declare function openTipCoverage(src: Pick<DerivedDataSource, "derived">, brush: StrokeCoverageBrush, canvas: () => {
    readonly width: number;
    readonly height: number;
}): StrokeCoverage;
/** 接下来要在这个定义上、照这一列 UV 画这张图（进绘制模式、换 paint target 时用户态说一声；不是命令，什么都不写）：第一笔要用的先开好，开什么、开多大归这里。图不在、还没摊开 = 什么都不做。
 *  先开好的两样：① 笔迹缓冲；② 「每一格归谁」（第 17 刀，2026-12-16）：它是问到才算的派生数据，重开文件之后头一次从头算，4K 上约半秒，不先问就落在头一次碰到没有位置的面的那一笔上。
 *  ② 是替财政部暂放在这里的（user 12-17：「得说好归财政部」）：派生数据什么时候先算好、什么时候放，归财政部；财政部管到「进绘制模式」这个时机之后，这一句收走（上岸表第 183 件）。 */
export declare function prepareToPaint(src: DerivedDataSource, on: {
    readonly asset: Guid;
    readonly uv: string;
    readonly image: Guid;
}): void;
/** 照一批存着的 face 的一笔（归它们的每个 texel 吃满）：只有 CPU 的。 */
export declare const openFaceCoverage: (brush: StrokeCoverageBrush, faces: ReadonlySet<number>) => StrokeCoverage;
