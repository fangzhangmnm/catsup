import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { TexelOwnersOf } from "../../derived-data/texel-owners/index.ts";
import type { PaintingFloodPieces } from "../../paint-blob/painting.ts";
import type { CommandContext } from "../api/registry.ts";
import { type PaintFinalSurface } from "./reads.ts";
export interface StopAt {
    readonly sharp: boolean;
    readonly uvSeam: boolean;
}
/** 一条边上的一张面：h = 它在环上的第几格（角 = ringCorner[h]，从这个角到下一个角就是这条边）。 */
interface Side {
    readonly face: number;
    readonly c0: number;
    readonly c1: number;
    readonly p0: number;
}
interface Edge {
    readonly sides: readonly Side[];
    readonly stop: boolean;
}
/** 最后那一份上的边：每条有哪几张面、停不停。 */
export declare function surfaceEdges(ctx: Pick<CommandContext, "derivedData">, asset: Guid, surface: PaintFinalSurface, stopAt: StopAt): readonly Edge[];
/** 画画的漫延要的那一份。owners、surface 用到这一次漫延做完为止，中间不许写文档。 */
export declare function floodPieces(edges: readonly Edge[], surface: PaintFinalSurface, owners: TexelOwnersOf): PaintingFloodPieces;
/** 漫延到了一张面的边上、对面那张还没有位置：从这几张起，没有位置的面隔着不停的边连着的一片，换成存着的面。reached(x, y) = 这一格在漫延的那一片里。 */
export declare function unplacedFrom(edges: readonly Edge[], surface: PaintFinalSurface, owners: TexelOwnersOf | null, start: {
    readonly storedFace: number;
} | {
    readonly reached: (x: number, y: number) => boolean;
}): Set<number>;
export {};
