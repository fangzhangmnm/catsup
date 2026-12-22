import type { Pt } from "../exact-math/vec3.ts";
export type LineInterval = [number, number];
/** p(t) = t * dir。三角形坐标相对于直线原点，减少平移带来的舍入误差。
 *  projectionNoise = 叫的人算这些坐标时带进来的绝对误差（和坐标同单位）：离直线这么近算在直线上。没有默认值，叫的人照自己的坐标给。 */
export declare function lineTriangleIntervals(dir: Pt, triangles: Iterable<readonly [Pt, Pt, Pt]>, projectionNoise: number): LineInterval[];
