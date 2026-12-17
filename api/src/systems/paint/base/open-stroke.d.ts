import type { Guid } from "../../../document-model/asset-workpiece/index.ts";
import type { PaintingRect } from "../../../paint-blob/painting.ts";
import { type PseudoLayer } from "../../../paint-blob/pseudo-layer.ts";
import type { CommandContext, StepParticipant } from "../../api/registry.ts";
export interface StrokeBrush {
    /** sRGB，0–1。 */
    readonly color: readonly [number, number, number];
    readonly hardness: number;
    readonly accumulate: "max" | "over";
    readonly erase: boolean;
    readonly pixel: boolean;
    /** 像素笔几格宽；不是像素笔、没给（照单子里的球）= null。 */
    readonly pixelSize: number | null;
}
/** 画在哪：哪个定义、照哪一列 UV、哪张图的哪个图层、那个图层的伪图层；canvas = 那张图现在多大（随时问，原样递给笔迹缓冲）。 */
export interface StrokePlace {
    readonly asset: Guid;
    readonly column: string;
    readonly image: Guid;
    readonly layer: number;
    readonly pseudoLayer: PseudoLayer;
    canvas(): {
        readonly width: number;
        readonly height: number;
    };
}
/** 参与者报的「看得见的变了」：哪张图的哪个图层、画布上哪一块。 */
export interface StrokeVisibleChange {
    readonly image: Guid;
    readonly layer: number;
    readonly rect: PaintingRect;
}
/** 一串只追加、能截短的数。 */
declare class Growing {
    #private;
    length: number;
    push(more: Float64Array): void;
    from(i: number): Float64Array;
    get bytes(): number;
}
/** 一笔的源头：照笔尖，或者照一批存着的 face（每个 texel 吃满）。key = 续不续得成同一笔只比它。 */
type Source = {
    readonly key: string;
    readonly asset: Guid;
    readonly column: string;
    readonly brush: StrokeBrush;
    readonly tips: Growing;
    readonly faces: ReadonlySet<number> | null; /** 为这一笔铺的存着的面，照铺的先后。 */
    readonly laid: number[];
};
export declare class OpenStroke implements StepParticipant {
    #private;
    readonly name: string;
    readonly records = false;
    constructor(ctx: CommandContext, place: StrokePlace);
    get isOpen(): boolean;
    /** 续得成开着的这一笔吗（同一个定义、同一列、同一支笔）。 */
    continues(key: string): boolean;
    /** 新开一笔（上一笔已经收了）。 */
    start(source: Source): void;
    /** 叫的人替这一笔铺新 face（在 extend 之前）。lay 只许给还没有位置的 face 位置，有位置的一格不挪；交回铺上了哪几张存着的面（null = 没铺，这个 UV map 不归 auto uv 管）。
     *  先看一遍账（别人动过 = 照旧从头算），铺完把自己这一下从账上划掉。没铺上过 = 不划（见 #passedOver）。 */
    laying(lay: () => readonly number[] | null): void;
    /** 单子后面接上定了的笔尖，尾巴换成给的这一串。表面读不出来 = false。 */
    extend(tips: Float64Array, tail: Float64Array): boolean;
    /** 收笔：land = 把伪图层这一格落进图层（落完格是空的）；一个 texel 都没画到 = 不叫它。cells = 画到的 texel 有几个；unpainted = 这一笔铺过、一个看得见的 texel 都没画到的存着的面。表面读不出来 = null（没有收）。
     *  land 抛了 = 这一条命令整条退掉，源头跟着回到记号。 */
    finish(land: () => void): {
        readonly cells: number;
        readonly unpainted: readonly number[];
    } | null;
    /** 手上各占多少字节（量内存用）：单子、笔迹缓冲。 */
    get bytes(): {
        readonly tips: number;
        readonly coverage: number;
    };
    marked(k: number): void;
    rewound(k: number): void;
    unfinished(): string | null;
    left(): void;
    visibleChanges(): StrokeVisibleChange | null;
}
/** 这张图的这个图层上开着的那一笔；没有开着的 = null。 */
export declare function openStrokeOn(ctx: CommandContext, image: Guid, layer: number): OpenStroke | null;
/** 这一步里，这几个图层上除了 (image, layer) 还画过别的笔没有（收了的也算）。 */
export declare function otherStrokesOn(ctx: CommandContext, places: Iterable<{
    readonly image: Guid;
    readonly layer: number;
}>, image: Guid, layer: number): boolean;
/** 发布的第二栏（VisibleChanges.participants）里一笔报的那几份；别家的参与者报的不看。 */
export declare function strokeVisibleChanges(participants: ReadonlyMap<string, object>): StrokeVisibleChange[];
/** 照笔尖的一笔：这支笔在这里开着 = 续它；没有开着的 = 新开；开着的是别的一笔 = 这条命令不做，说 strokeOpen。 */
export declare function openTipsStroke(ctx: CommandContext, cmd: string, place: StrokePlace, brush: StrokeBrush): OpenStroke;
/** 照一批存着的 face 的一笔：归它们的每个 texel 吃满这个颜色。开着的是别的一笔 = 这条命令不做，说 strokeOpen。 */
export declare function openFacesStroke(ctx: CommandContext, cmd: string, place: StrokePlace, color: readonly [number, number, number], faces: ReadonlySet<number>): OpenStroke;
export {};
