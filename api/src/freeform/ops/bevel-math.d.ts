export type V3 = [number, number, number];
export type RV3 = readonly number[];
/** 4×4 矩阵，照 Blender 的存法：m[i] 是第 i 列（m[i][0..2] 是这一列的 xyz，m[i][3] 是齐次那一格）。 */
export type M4 = [number[], number[], number[], number[]];
export declare const v3: (a: RV3) => V3;
export declare const zero: () => V3;
export declare const add: (a: RV3, b: RV3) => V3;
export declare const sub: (a: RV3, b: RV3) => V3;
export declare const mul: (a: RV3, s: number) => V3;
/** madd_v3_v3v3fl：a + b × s。 */
export declare const madd: (a: RV3, b: RV3, s: number) => V3;
export declare const neg: (a: RV3) => V3;
export declare const dot: (a: RV3, b: RV3) => number;
export declare const cross: (a: RV3, b: RV3) => V3;
export declare const len: (a: RV3) => number;
export declare const lenSq: (a: RV3) => number;
export declare const dist: (a: RV3, b: RV3) => number;
export declare const distSq: (a: RV3, b: RV3) => number;
export declare const mid: (a: RV3, b: RV3) => V3;
/** interp_v3_v3v3：a →（t）→ b。 */
export declare const lerp: (a: RV3, b: RV3, t: number) => V3;
export declare const isZero: (a: RV3) => boolean;
/** compare_v3v3：每一维差都不超过 limit。 */
export declare const nearV3: (a: RV3, b: RV3, limit: number) => boolean;
/** compare_ff。 */
export declare const nearF: (a: number, b: number, maxDiff: number) => boolean;
/** normalize_v3：交回 [单位向量, 原长]；太短（≤ 1e-35）交回零向量、长度 0（同 Blender）。 */
export declare function normalized(a: RV3): [V3, number];
export declare const unit: (a: RV3) => V3;
export declare const saacos: (x: number) => number;
/** angle_normalized_v3v3（两个单位向量的夹角，Blender 那种数值稳的式子）。 */
export declare function angleNormalized(a: RV3, b: RV3): number;
/** angle_v3v3。 */
export declare const angle: (a: RV3, b: RV3) => number;
/** angle_v3v3v3：在 b 处、a 和 c 之间的角。 */
export declare const angle3: (a: RV3, b: RV3, c: RV3) => number;
/** closest_to_line_v3：p 在直线 l1 l2 上的垂足和参数。 */
export declare function closestToLine(p: RV3, l1: RV3, l2: RV3): {
    co: V3;
    lambda: number;
};
/** closest_to_line_segment_v3。 */
export declare function closestToSegment(p: RV3, l1: RV3, l2: RV3): V3;
/** dist_squared_to_line_segment_v3。 */
export declare const distSqToSegment: (p: RV3, l1: RV3, l2: RV3) => number;
/** 平面 = [nx, ny, nz, d]，点 p 在上面 ⇔ n·p + d = 0（plane_from_point_normal_v3）。 */
export type Plane = [number, number, number, number];
export declare const planeFromPointNormal: (co: RV3, no: RV3) => Plane;
/** closest_to_plane_v3（法向不必是单位长）。 */
export declare function closestToPlane(plane: Plane, p: RV3): V3;
/** closest_to_plane_normalized_v3（法向是单位长）。 */
export declare function closestToPlaneNormalized(plane: Plane, p: RV3): V3;
/** dist_squared_to_plane_v3。 */
export declare function distSqToPlane(p: RV3, plane: Plane): number;
/** isect_line_plane_v3：直线 l1 l2 和平面（过 planeCo、法向 planeNo）的交点；平行 = null。 */
export declare function isectLinePlane(l1: RV3, l2: RV3, planeCo: RV3, planeNo: RV3): V3 | null;
/** isect_line_line_v3（epsilon 1e-6）：两条直线 v1 v2、v3 v4。0 = 平行（或有一条长度为零）；1 = 共面、交于 i1（= i2）；2 = 异面、i1 在第一条上、i2 在第二条上（最近的两点）。 */
export declare function isectLineLine(v1: RV3, v2: RV3, v3_: RV3, v4: RV3): {
    kind: 0 | 1 | 2;
    i1: V3;
    i2: V3;
};
/** interp_bilinear_quad_v3：q[0..3] 四角，u 沿 0→1、v 沿 0→3。 */
export declare function bilinearQuad(q: readonly RV3[], u: number, v: number): V3;
/** mul_v3_m4v3：m × (p, 1)。 */
export declare function mulM4V3(m: M4, p: RV3): V3;
/** mul_m4_v4 的前三维（第四维当 1）：同 mulM4V3。 */
export declare const mulM4V4: typeof mulM4V3;
/** invert_m4_m4：4×4 求逆（高斯消元，选主元）；奇异 = null。 */
export declare function invertM4(m: M4): M4 | null;
/** ortho_basis_v3v3_v3 + axis_dominant_v3_to_m3：把点投到法向为 n 的平面上的二维坐标（第三行 = 法向）。 */
export declare function axisDominantProject(n: RV3): (p: RV3) => [number, number];
/** area_poly_v2（有符号面积，逆时针为正）。 */
export declare function areaPoly2(pts: readonly (readonly [number, number])[]): number;
/** isect_point_poly_v2（交叉数；边上的点归哪边不保证，同 Blender）。 */
export declare function pointInPoly2(p: readonly [number, number], pts: readonly (readonly [number, number])[]): boolean;
/** safe_divide。 */
export declare const safeDivide: (a: number, b: number) => number;
