import { type KernelBrushPreset, type StrokeFeelPlacer, type StrokeFeelSample } from "../../paint-blob/painting.ts";
export type { KernelBrushPreset, StrokeFeelPlacer, StrokeFeelSample };
export type { StrokeFeelPath } from "../../paint-blob/painting.ts";
export interface StrokeFeel {
    /** 又来一个输入点。 */
    add(sample: StrokeFeelSample): void;
    /** 这一次问到的两截（文件头）。都是 paint.stroke 的 tips 的样子（一颗 TIP_STRIDE 个数）。 */
    take(): {
        readonly keep: Float64Array;
        readonly tail: Float64Array;
    };
    /** 抬笔。之后不再 add；再 take 一次拿剩下的。 */
    finish(): void;
}
/** 开一笔的手感。
 *  preset = 画画内核的一支笔的预设（null = 内核的缺省）；size = 这一笔在空间里的直径（米；落笔那一刻屏幕上的大小 × 落点那里一个屏幕像素在空间里多大，一笔之内不变）；
 *  placer = 屏幕上的中心线 → 空间里的一条路（定义自己的坐标，米；它的 unit = 一个 texel 在空间里多大）；first = 落笔的那个点。 */
export declare function openStrokeFeel(o: {
    readonly preset: KernelBrushPreset | null;
    readonly size: number;
    readonly placer: StrokeFeelPlacer;
    readonly first: StrokeFeelSample;
}): StrokeFeel;
