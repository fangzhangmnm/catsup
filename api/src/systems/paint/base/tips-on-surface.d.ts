import { type TipShape } from "../../../utilities/tip-coverage/index.ts";
import type { DerivedTriMesh } from "../../../derived-data/tri-mesh/index.ts";
import type { TexelOwnersOf } from "../../../derived-data/texel-owners/index.ts";
import { type PaintFinalSurface } from "../reads.ts";
/** 一块笔迹缓冲给算的人看的两样：一个 texel 攒到现在多少（0–32768 的整数，小库的 COVERAGE_ONE = 吃满）、换成新的总数。 */
export interface TexelCoverage {
    at(x: number, y: number): number;
    put(x: number, y: number, units: number): void;
}
/** 一支笔在表面上的样子：小库的那几样，加上像素笔几格宽（不是像素笔、没给 = null）。 */
export interface StrokeTipShape extends TipShape {
    readonly pixelSize: number | null;
}
/** 算数的笔尖：球心、半径都是有限的数，半径和浓度是正的（小库的定义里别的笔尖不吃任何格）。 */
export declare function liveTips(tips: Float64Array): number[];
/** 笔尖碰到的面（最后那一份的面的行号 → 碰到它的「笔尖、三角形」一对一对）。碰到 = 笔尖的球心到三角形最近的一点不到半径。 */
export declare function touchedFaces(mesh: DerivedTriMesh, tips: Float64Array, live: readonly number[]): Map<number, number[]>;
type PixelShape = Pick<StrokeTipShape, "pixel" | "pixelSize">;
/** 这一段笔尖会画到哪几张面（最后那一份的行号；没有位置的也算，由叫的人去铺）：球碰到的，加上像素笔落着的。 */
export declare function facesUnderTips(surface: PaintFinalSurface, tips: Float64Array, shape: PixelShape): Set<number>;
/** 这一段笔尖接着 from 攒，攒出来的总数写进 into（from 和 into 可以是同一块）。吃到的每个 texel 写一次，没吃到的不碰。 */
export declare function coverTips(surface: PaintFinalSurface, owners: TexelOwnersOf, given: Float64Array, shape: StrokeTipShape, from: Pick<TexelCoverage, "at">, into: Pick<TexelCoverage, "put">): void;
/** 归这批存着的面的每个 texel 写成 units。一个 texel 归几张最后的面（mirror 的两半共用）= 有一张的来历在名单里就写：两半本来就是同一块画。
 *  写的是整个 texel：盖到 face 边上的 texel 只要归这张 face 也写满，没有软边。 */
export declare function coverFaces(surface: PaintFinalSurface, owners: TexelOwnersOf, faces: ReadonlySet<number>, units: number, into: Pick<TexelCoverage, "put">): void;
export {};
