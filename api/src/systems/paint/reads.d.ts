import type { AssetReader, AssetTouched, Guid } from "../../document-model/asset-workpiece/index.ts";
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
export declare const texelOwners: (C: Pick<CommandContext, "derivedData">, asset: Guid, column: string) => TexelOwnersOf | null;
/** 最后那一份的表面；这样东西不是形状、三角形读不懂 = null。 */
export declare function finalSurface(C: Pick<CommandContext, "derivedData">, asset: Guid, column: string): PaintFinalSurface | null;
/** 账上这样东西写过的这些地方，它的表面（点的位置、面的圈、这一列 UV）动没动过。可以多报，不漏。 */
export declare const surfaceTouched: (a: AssetTouched, column: string) => boolean;
/** 最后那一份的这张面在这一列上有没有多边形（有位置、切得出三角形；和「每一格归谁」的定义 ① 同一句，不为它去算那一份）。 */
export declare function hasPolygon({ mesh, uv }: PaintFinalSurface, face: number): boolean;
/** 这一列占着的范围（格）：有位置、切得出三角形的面的 u、v 的最大值往上取整（和「每一格归谁」的定义 ⑤ 同一句，不为它去算那一份）。 */
export declare function uvExtent(surface: PaintFinalSurface): {
    readonly width: number;
    readonly height: number;
};
/** 三角形里的一点（第二、第三个角各占 w1、w2）在一列 UV 上取哪个 texel：三个角的 uv 照权重混，floor 之后夹在这个三角形占着的格里。
 *  和画面上取的是同一格：范围和取法都是小库 src/utilities/texel-range 那一份（交给显示的三角形的范围也是它算的）。有角没有值 = null。 */
export declare function texelInTriangle(uv: ArrayLike<number>, c0: number, c1: number, c2: number, w1: number, w2: number): [number, number] | null;
/** 一个 texel 在这个三角形上实际多长（空间里的长度，定义自己的坐标）：uv → 空间的那个对应里最短的那个方向（2 × 2 的 JᵀJ 的小特征值开方）。
 *  照它定半径的球，盖着的 uv 在哪个方向上都不超过那么多格。P = 点的位置（三个一组），p0 … p2 = 三个点的行号，c0 … c2 = 三个角的行号。
 *  三角形在 uv 上或者空间里没有面积、有角没有值 = null。 */
export declare function texelLengthInTriangle(P: ArrayLike<number>, p0: number, p1: number, p2: number, uv: ArrayLike<number>, c0: number, c1: number, c2: number): number | null;
/** auto uv 说「这个 UV map 不归我铺」的那几句：转述，不算叫它的那一条没做成（三家互相不 import，照代号认）。 */
export declare const LAYOUT_DECLINED: ReadonlySet<string>;
/** 这个定义存着的面里，在这一列上有位置的那几张（在「每一格归谁」的一块里的；回到存着的面）。读不出 = 空。 */
export declare function storedFacesWithPlace(C: CommandContext, asset: Guid, column: string): Set<number>;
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
