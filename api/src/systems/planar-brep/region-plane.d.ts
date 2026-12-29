import { type GridVector } from "../../utilities/exact-math/plane-basis.ts";
import type { Grid, Plane, PlanarBrepRead } from "./base.ts";
export type Flat = readonly [bigint, bigint];
export declare const wedge: (a: Flat, b: Flat) => bigint;
export type Surface = NonNullable<ReturnType<typeof surface>>;
export declare function surface(plane: Plane): {
    key: string;
    n: GridVector;
    d: bigint;
    den: bigint;
    limit: bigint;
    height: (p: Grid) => bigint;
    on: (p: Grid) => boolean;
    project: (p: Grid) => Flat;
    plane: Plane;
} | null;
export declare const planeOrder: (a: Surface, b: Surface) => number;
export declare function deviation(s: Surface, points: readonly Grid[]): bigint;
export declare function bestPlane(planes: Iterable<Surface>, points: readonly Grid[]): Surface | undefined;
/** 若单位法向 n 可行，0、n·u、n·v、n·w 的跨度至多 2τ。用这三个投影
 *  乘三个叉积求和，得到 n 乘三重积。把正负系数分别按高度差拆开，
 *  长度至多为 2τ 乘七个非空子集和的最大长度。共线、共面一律放行。 */
export declare function maySharePlane(a: Grid, b: Grid, c: Grid, d: Grid): boolean;
/** 先取长基线、最大高，再试平移。仍不行就用偏得最远的第四点补方向。
 *  没找到可写的平面不能据此折开旧面。 */
export declare function fit(points: readonly Grid[]): Surface | undefined;
/** 所有圈（含洞）整体等量平移时，平面跟着走。部分挪点仍由第 37 刀接。 */
export declare function translations(r: PlanarBrepRead, moves: ReadonlyMap<number, Grid>, faces: Set<number>): Map<number, Plane>;
