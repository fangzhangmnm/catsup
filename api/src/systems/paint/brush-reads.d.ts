import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { DerivedDataSource } from "../api/registry.ts";
import type { FinalSurfaceHit } from "../../derived-data/final-surface-hit/index.ts";
export type PaintTargetState = 
/** image_mapping 里没有这一项（或者读不懂）：开始画 = paint.add_image 新建这一项和它的图。 */
{
    readonly kind: "noRow";
}
/** 有这一项，但没有自己的图（图由材质带来）：这一期画笔不画这种。 */
 | {
    readonly kind: "noImage";
    readonly uv: string;
}
/** 有图，还收着（重开文件之后显示还没解开它）：等一下。 */
 | {
    readonly kind: "folded";
    readonly uv: string;
    readonly image: Guid;
} | {
    readonly kind: "ready";
    readonly uv: string;
    readonly image: Guid;
};
export declare function paintTargetState(reader: AssetReader, asset: Guid, target: string): PaintTargetState;
/** 照一个 UV map 画的图这一刻多大（绘制工单第 89 刀：改分辨率的弹窗给人看）：几张图 = 最大的那一张。没有图 = "none"；有一张还没解开 = "folded"。 */
export declare function uvMapCanvas(reader: AssetReader, asset: Guid, column: string): {
    readonly width: number;
    readonly height: number;
} | "none" | "folded";
/** 一张图合成好的那一份里 texel (x, y)（整数的格号）的颜色（sRGB 0–255，带 alpha）。图不在、还没解开、出了画布 = null。 */
export declare function sampleImageColor(reader: AssetReader, image: Guid, x: number, y: number): readonly [number, number, number, number] | null;
/** 最后那一份上的一个落点（derived query「最后那一份上的落点」交的）在 column 这一列上取哪个 texel（整数的格号）。列不在、有角没有值 = null。 */
export declare function surfaceTexelAt(src: DerivedDataSource, asset: Guid, column: string, hit: FinalSurfaceHit): readonly [number, number] | null;
/** 同一个落点那里，一个 texel 在空间里实际多长（定义自己的坐标；落点所在的三角形上最短的那个方向）。列不在、这张面在这一列上没有位置 = null。 */
export declare function surfaceTexelLength(src: DerivedDataSource, asset: Guid, column: string, hit: FinalSurfaceHit): number | null;
