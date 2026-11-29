import { acos, asin } from "../../utilities/exact-math/index.ts";
// src/freeform/ops/bevel-math.ts —— 倒角用的几何小函数：照 Blender 4.5.0 的 blenlib（math_geom.cc、math_vector）逐个搬，名字后面注着原名。
// created 2026-11-28 by Claude Opus 5.5（上岸表第 51 件：倒角全量照 Blender 的 bmesh_bevel.cc）。
// 数一律 double（Blender 是 float；这里不模仿 float 的舍入）。三维向量 = 长度 3 的普通数组，函数都交回新数组、不改参数（标了 InPlace 的除外）。

export type V3 = [number, number, number];
export type RV3 = readonly number[];
/** 4×4 矩阵，照 Blender 的存法：m[i] 是第 i 列（m[i][0..2] 是这一列的 xyz，m[i][3] 是齐次那一格）。 */
export type M4 = [number[], number[], number[], number[]];

export const v3 = (a: RV3): V3 => [a[0], a[1], a[2]];
export const zero = (): V3 => [0, 0, 0];
export const add = (a: RV3, b: RV3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: RV3, b: RV3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: RV3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
/** madd_v3_v3v3fl：a + b × s。 */
export const madd = (a: RV3, b: RV3, s: number): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const neg = (a: RV3): V3 => [-a[0], -a[1], -a[2]];
export const dot = (a: RV3, b: RV3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: RV3, b: RV3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: RV3): number => Math.sqrt(dot(a, a));
export const lenSq = (a: RV3): number => dot(a, a);
export const dist = (a: RV3, b: RV3): number => len(sub(a, b));
export const distSq = (a: RV3, b: RV3): number => lenSq(sub(a, b));
export const mid = (a: RV3, b: RV3): V3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
/** interp_v3_v3v3：a →（t）→ b。 */
export const lerp = (a: RV3, b: RV3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const isZero = (a: RV3): boolean => a[0] === 0 && a[1] === 0 && a[2] === 0;
/** compare_v3v3：每一维差都不超过 limit。 */
export const nearV3 = (a: RV3, b: RV3, limit: number): boolean => Math.abs(a[0] - b[0]) <= limit && Math.abs(a[1] - b[1]) <= limit && Math.abs(a[2] - b[2]) <= limit;
/** compare_ff。 */
export const nearF = (a: number, b: number, maxDiff: number): boolean => Math.abs(a - b) <= maxDiff;

/** normalize_v3：交回 [单位向量, 原长]；太短（≤ 1e-35）交回零向量、长度 0（同 Blender）。 */
export function normalized(a: RV3): [V3, number] {
  const d = len(a);
  if (d > 1.0e-35) return [[a[0] / d, a[1] / d, a[2] / d], d];
  return [[0, 0, 0], 0];
}
export const unit = (a: RV3): V3 => normalized(a)[0];

/** saasin / saacos：夹到 [-1, 1] 再求。 */
const saasin = (x: number): number => (x <= -1 ? -Math.PI / 2 : x >= 1 ? Math.PI / 2 : asin(x));
export const saacos = (x: number): number => (x <= -1 ? Math.PI : x >= 1 ? 0 : acos(x));
/** angle_normalized_v3v3（两个单位向量的夹角，Blender 那种数值稳的式子）。 */
export function angleNormalized(a: RV3, b: RV3): number {
  if (dot(a, b) >= 0) return 2 * saasin(len(sub(a, b)) / 2);
  return Math.PI - 2 * saasin(len(add(a, b)) / 2);
}
/** angle_v3v3。 */
export const angle = (a: RV3, b: RV3): number => angleNormalized(unit(a), unit(b));
/** angle_v3v3v3：在 b 处、a 和 c 之间的角。 */
export const angle3 = (a: RV3, b: RV3, c: RV3): number => angle(sub(a, b), sub(c, b));

/** closest_to_line_v3：p 在直线 l1 l2 上的垂足和参数。 */
export function closestToLine(p: RV3, l1: RV3, l2: RV3): { co: V3; lambda: number } {
  const u = sub(l2, l1), h = sub(p, l1), uu = dot(u, u);
  const lambda = uu === 0 ? 0 : dot(u, h) / uu;
  return { co: madd(l1, u, lambda), lambda };
}
/** closest_to_line_segment_v3。 */
export function closestToSegment(p: RV3, l1: RV3, l2: RV3): V3 {
  const { co, lambda } = closestToLine(p, l1, l2);
  if (!(lambda > 0)) return v3(l1);
  if (lambda >= 1) return v3(l2);
  return co;
}
/** dist_squared_to_line_segment_v3。 */
export const distSqToSegment = (p: RV3, l1: RV3, l2: RV3): number => distSq(p, closestToSegment(p, l1, l2));

/** 平面 = [nx, ny, nz, d]，点 p 在上面 ⇔ n·p + d = 0（plane_from_point_normal_v3）。 */
export type Plane = [number, number, number, number];
export const planeFromPointNormal = (co: RV3, no: RV3): Plane => [no[0], no[1], no[2], -dot(no, co)];
/** closest_to_plane_v3（法向不必是单位长）。 */
export function closestToPlane(plane: Plane, p: RV3): V3 {
  const lsq = plane[0] * plane[0] + plane[1] * plane[1] + plane[2] * plane[2];
  const side = (plane[0] * p[0] + plane[1] * p[1] + plane[2] * p[2] + plane[3]) / lsq;
  return [p[0] - plane[0] * side, p[1] - plane[1] * side, p[2] - plane[2] * side];
}
/** closest_to_plane_normalized_v3（法向是单位长）。 */
export function closestToPlaneNormalized(plane: Plane, p: RV3): V3 {
  const side = plane[0] * p[0] + plane[1] * p[1] + plane[2] * p[2] + plane[3];
  return [p[0] - plane[0] * side, p[1] - plane[1] * side, p[2] - plane[2] * side];
}
/** dist_squared_to_plane_v3。 */
export function distSqToPlane(p: RV3, plane: Plane): number {
  const lsq = plane[0] * plane[0] + plane[1] * plane[1] + plane[2] * plane[2];
  const side = plane[0] * p[0] + plane[1] * p[1] + plane[2] * p[2] + plane[3];
  return (side * side) / lsq;
}

/** isect_line_plane_v3：直线 l1 l2 和平面（过 planeCo、法向 planeNo）的交点；平行 = null。 */
export function isectLinePlane(l1: RV3, l2: RV3, planeCo: RV3, planeNo: RV3): V3 | null {
  const u = sub(l2, l1), h = sub(l1, planeCo), d = dot(planeNo, u);
  if (Math.abs(d) > 1.1920929e-7) return madd(l1, u, -dot(planeNo, h) / d);   // FLT_EPSILON，同 Blender
  return null;
}

/** project_v3_v3v3：p 投到 v 的方向上。 */
function project(p: RV3, v: RV3): V3 {
  const vv = dot(v, v);
  return vv === 0 ? [0, 0, 0] : mul(v, dot(p, v) / vv);
}
/** isect_line_line_v3（epsilon 1e-6）：两条直线 v1 v2、v3 v4。0 = 平行（或有一条长度为零）；1 = 共面、交于 i1（= i2）；2 = 异面、i1 在第一条上、i2 在第二条上（最近的两点）。 */
export function isectLineLine(v1: RV3, v2: RV3, v3_: RV3, v4: RV3): { kind: 0 | 1 | 2; i1: V3; i2: V3 } {
  const epsilon = 0.000001;
  let c = sub(v3_, v1), a = sub(v2, v1), b = sub(v4, v3_);
  let ab = cross(a, b);
  const d = dot(c, ab), div = dot(ab, ab);
  if (div === 0) return { kind: 0, i1: [0, 0, 0], i2: [0, 0, 0] };
  if (Math.abs(d) <= epsilon) {
    const cb = cross(c, b), i1 = add(v1, mul(a, dot(cb, ab) / div));
    return { kind: 1, i1, i2: v3(i1) };
  }
  let t = sub(v1, v3_);
  const n = cross(a, b);
  t = project(t, n);
  const v3t = add(v3_, t), v4t = add(v4, t);
  c = sub(v3t, v1); a = sub(v2, v1); b = sub(v4t, v3t);
  ab = cross(a, b);
  const cb = cross(c, b);
  const i1 = add(v1, mul(a, dot(cb, ab) / dot(ab, ab)));
  return { kind: 2, i1, i2: sub(i1, t) };
}

/** interp_bilinear_quad_v3：q[0..3] 四角，u 沿 0→1、v 沿 0→3。 */
export function bilinearQuad(q: readonly RV3[], u: number, v: number): V3 {
  const w0 = (1 - u) * (1 - v), w1 = u * (1 - v), w2 = u * v, w3 = (1 - u) * v;
  return [0, 1, 2].map((i) => q[0][i] * w0 + q[1][i] * w1 + q[2][i] * w2 + q[3][i] * w3) as V3;
}

/** mul_v3_m4v3：m × (p, 1)。 */
export function mulM4V3(m: M4, p: RV3): V3 {
  return [0, 1, 2].map((r) => m[0][r] * p[0] + m[1][r] * p[1] + m[2][r] * p[2] + m[3][r]) as V3;
}
/** mul_m4_v4 的前三维（第四维当 1）：同 mulM4V3。 */
export const mulM4V4 = mulM4V3;
/** invert_m4_m4：4×4 求逆（高斯消元，选主元）；奇异 = null。 */
export function invertM4(m: M4): M4 | null {
  // 换成行优先的 4×4 来消元：A[r][c] = m[c][r]
  const A = [0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((c) => m[c][r]));
  const I = [0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((c) => (r === c ? 1 : 0)));
  for (let col = 0; col < 4; col++) {
    let piv = col;
    for (let r = col + 1; r < 4; r++) if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r;
    if (Math.abs(A[piv][col]) < 1e-30) return null;
    [A[col], A[piv]] = [A[piv], A[col]]; [I[col], I[piv]] = [I[piv], I[col]];
    const p = A[col][col];
    for (let c = 0; c < 4; c++) { A[col][c] /= p; I[col][c] /= p; }
    for (let r = 0; r < 4; r++) {
      if (r === col) continue;
      const f = A[r][col];
      if (f === 0) continue;
      for (let c = 0; c < 4; c++) { A[r][c] -= f * A[col][c]; I[r][c] -= f * I[col][c]; }
    }
  }
  return [0, 1, 2, 3].map((c) => [0, 1, 2, 3].map((r) => I[r][c])) as M4;
}

/** ortho_basis_v3v3_v3 + axis_dominant_v3_to_m3：把点投到法向为 n 的平面上的二维坐标（第三行 = 法向）。 */
export function axisDominantProject(n: RV3): (p: RV3) => [number, number] {
  // ortho_basis_v3v3_v3（BLI_math_vector.cc）
  const eps = 1.1920929e-7, f = n[0] * n[0] + n[1] * n[1];
  let r0: V3, r1: V3;
  if (f > eps) {
    const d = 1 / Math.sqrt(f);
    r0 = [n[1] * d, -n[0] * d, 0];
    r1 = [-n[2] * r0[1], n[2] * r0[0], n[0] * r0[1] - n[1] * r0[0]];
  } else {
    r0 = [n[2] < 0 ? -1 : 1, 0, 0];
    r1 = [0, 1, 0];
  }
  return (p) => [dot(r0, p), dot(r1, p)];
}
/** area_poly_v2（有符号面积，逆时针为正）。 */
export function areaPoly2(pts: readonly (readonly [number, number])[]): number {
  let s = 0;
  for (let i = 0, n = pts.length; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; s += a[0] * b[1] - b[0] * a[1]; }
  return s / 2;
}
/** isect_point_poly_v2（交叉数；边上的点归哪边不保证，同 Blender）。 */
export function pointInPoly2(p: readonly [number, number], pts: readonly (readonly [number, number])[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
/** safe_divide。 */
export const safeDivide = (a: number, b: number): number => (b !== 0 ? a / b : 0);
