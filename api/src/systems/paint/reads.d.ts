import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { TexelOwnersOf } from "../../derived-data/texel-owners/index.ts";
import type { DerivedTriMesh } from "../../derived-data/tri-mesh/index.ts";
import { Painting } from "../../paint-blob/painting.ts";
import type { ApiCommandMap, CallResult, CommandContext } from "../api/registry.ts";
/** 最后那一份的表面。拿到就用，不留着。 */
export interface PaintFinalSurface {
    /** 照最后那一份切的三角形（和显示画的是同一份；位置是定义自己的坐标，米）。 */
    readonly mesh: DerivedTriMesh;
    /** 最后那一份的角上这一列（照角的行号排，两个一组）；这一列不在、不是宽 2 的小数 = null。 */
    readonly uv: ArrayLike<number> | null;
    /** 最后那一份的面 → 存着的哪张面；回不到 = −1。 */
    storedFace(face: number): number;
}
/** 每一格归谁：这个定义的这一列的那一份；不是形状、列不在、算不了 = null。 */
export declare const texelOwners: (C: CommandContext, asset: Guid, column: string) => TexelOwnersOf | null;
/** 最后那一份的表面；这样东西不是形状、三角形读不懂 = null。 */
export declare function finalSurface(C: CommandContext, asset: Guid, column: string): PaintFinalSurface | null;
/** 这一家会画的几何类型。 */
export declare const GEOMETRY = "mesh";
/** 带图的行指着的列的单位：像素（数据契约第一节）。 */
export declare const PIXEL_UNIT = "px";
export declare function cancel(cmd: string, code: string, fields: Readonly<Record<string, string | number>>, what: string): never;
export declare function call<N extends keyof ApiCommandMap>(ctx: CommandContext, name: N, args: ApiCommandMap[N]): unknown;
export declare function outOf(r: CallResult): unknown;
export type Dict = {
    readonly [k: string]: unknown;
};
export declare const isDict: (v: unknown) => v is Dict;
/** 这样东西在、是 mesh。 */
export declare function meshOf(cmd: string, r: AssetReader, guid: Guid): void;
/** 角上的一列是不是「一张图的像素坐标」：在、宽 2 的小数、单位是像素。null = 这一列不在。
 *  单位不是像素的列带不了图（user 2026-12-10：像素的列和长度的列之间转换是一个人点的、看得见的操作；程序不照着猜、不换算）。 */
export declare function pixelColumn(r: AssetReader, guid: Guid, column: string): "ok" | "notPixels" | null;
/** 这张图现在能不能画：在、是图、像素这一版读得出、字节是一张画、摊开着。交回那张画。 */
export declare function paintingOf(cmd: string, r: AssetReader, guid: Guid, semantic: string, image: Guid): Painting;
