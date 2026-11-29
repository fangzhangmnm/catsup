// src/freeform/ops/bevel-profile.ts —— 倒角的截面：超椭圆上均匀取点、自定义截面取样、截面从单位正方形映到三维。
// created 2026-11-28 by Claude Opus 5.5（上岸表第 51 件）。照 Blender 4.5.0 source/blender/bmesh/tools/bmesh_bevel.cc 逐个搬，函数后面注着原名。纯数学，不碰网格。
import { type M4, type RV3, type V3, add, angle, cross, dist, isZero, isectLinePlane, lerp, mulM4V3, normalized, sub, unit, v3, zero } from "./bevel-math.ts";
import { cos, hypot, pow, sin } from "../../utilities/exact-math/index.ts";
const sq = (v: number): number => v * v;   // 平方用乘法：`x ** 2` 和 Math.pow 一样是引擎近似，规范不保证逐位

export const PRO_SQUARE_R = 1e4;
export const PRO_CIRCLE_R = 2.0;
export const PRO_LINE_R = 1.0;
export const PRO_SQUARE_IN_R = 0.0;
export const BEVEL_EPSILON_ANG = (2 * Math.PI) / 180;

/** 截面（struct Profile）。 */
export interface Profile {
  superR: number;
  height: number;
  start: V3; middle: V3; end: V3;
  planeNo: V3; planeCo: V3; projDir: V3;
  /** seg + 1 个点（seg > 1 才有）。 */
  profCo: V3[] | null;
  /** seg_2 + 1 个点（seg_2 = ≥ seg 的 2 的幂、至少 4）；seg_2 == seg 时和 profCo 同一个数组。 */
  profCo2: V3[] | null;
  specialParams: boolean;
}
export const newProfile = (): Profile => ({
  superR: PRO_LINE_R, height: 0, start: zero(), middle: zero(), end: zero(),
  planeNo: zero(), planeCo: zero(), projDir: zero(), profCo: null, profCo2: null, specialParams: false,
});

/** struct ProfileSpacing：截面在单位正方形里的二维点（x、y 各 seg + 1 个），和细分用的 seg_2 那一份。 */
export interface ProfileSpacing {
  xvals: number[]; yvals: number[];
  xvals2: number[]; yvals2: number[];
  seg2: number;
  fullness: number;
}

/** 截面的设置（BevelParams 里和截面有关的那几样）。 */
export interface ProfileParams {
  readonly seg: number;
  readonly profile: number;
  readonly superR: number;
  readonly custom: boolean;
  /** 自定义截面：一串二维控制点（Blender CurveProfile 那张小图的坐标，从 (1, 0) 走到 (0, 1)），按折线均匀取样。 */
  readonly customPoints: readonly (readonly [number, number])[] | null;
  readonly cutoff: boolean;
}

/** superellipse_co。 */
export function superellipseCo(x: number, r: number, rbig: boolean): number {
  if (rbig) return pow(1.0 - pow(x, r), 1.0 / r);
  return 1.0 - pow(1.0 - pow(1.0 - x, r), 1.0 / r);
}

/** find_superellipse_chord_endpoint（Illinois 割线法）。 */
function findSuperellipseChordEndpoint(x0: number, dtarget: number, r: number, rbig: boolean): number {
  const y0 = superellipseCo(x0, r, rbig);
  const tol = 1e-13, maxiter = 10;
  let xmin = Math.min(x0 + (Math.SQRT2 / 2.0) * dtarget, 1.0);
  let xmax = Math.min(x0 + dtarget, 1.0);
  let ymin = superellipseCo(xmin, r, rbig), ymax = superellipseCo(xmax, r, rbig);
  let dmaxerr = Math.sqrt(sq(xmax - x0) + sq(ymax - y0)) - dtarget;
  let dminerr = Math.sqrt(sq(xmin - x0) + sq(ymin - y0)) - dtarget;
  let xnew = xmax - (dmaxerr * (xmax - xmin)) / (dmaxerr - dminerr);
  let lastupdatedUpper = true;
  for (let iter = 0; iter < maxiter; iter++) {
    const ynew = superellipseCo(xnew, r, rbig);
    const dnewerr = Math.sqrt(sq(xnew - x0) + sq(ynew - y0)) - dtarget;
    if (Math.abs(dnewerr) < tol) break;
    if (dnewerr < 0) {
      xmin = xnew; ymin = ynew; dminerr = dnewerr;
      xnew = !lastupdatedUpper ? ((dmaxerr / 2) * xmin - dminerr * xmax) / (dmaxerr / 2 - dminerr) : xmax - (dmaxerr * (xmax - xmin)) / (dmaxerr - dminerr);
      lastupdatedUpper = false;
    } else {
      xmax = xnew; ymax = ynew; dmaxerr = dnewerr;
      xnew = lastupdatedUpper ? (dmaxerr * xmin - (dminerr / 2) * xmax) / (dmaxerr - dminerr / 2) : xmax - (dmaxerr * (xmax - xmin)) / (dmaxerr - dminerr);
      lastupdatedUpper = true;
    }
  }
  void ymin; void ymax;
  return xnew;
}

/** find_even_superellipse_chords_general。 */
function findEvenSuperellipseChordsGeneral(seg: number, r: number, xvals: number[], yvals: number[]): void {
  const smoothitermax = 10, errorTol = 1e-7;
  const imax = Math.floor((seg + 1) / 2) - 1;
  const segOdd = seg % 2 === 1;
  let rbig: boolean, mx: number;
  if (r > 1.0) { rbig = true; mx = pow(0.5, 1.0 / r); } else { rbig = false; mx = 1 - pow(0.5, 1.0 / r); }
  for (let i = 0; i <= imax; i++) { xvals[i] = ((i * mx) / seg) * 2; yvals[i] = superellipseCo(xvals[i], r, rbig); }
  yvals[0] = 1;
  for (let iter = 0; iter < smoothitermax; iter++) {
    let sum = 0.0, dmin = 2.0, dmax = 0.0;
    for (let i = 0; i < imax; i++) {
      const d = Math.sqrt(sq(xvals[i + 1] - xvals[i]) + sq(yvals[i + 1] - yvals[i]));
      sum += d; dmax = Math.max(d, dmax); dmin = Math.min(d, dmin);
    }
    let davg: number;
    if (segOdd) { sum += (Math.SQRT2 / 2) * (yvals[imax] - xvals[imax]); davg = sum / (imax + 0.5); }
    else { sum += Math.sqrt(sq(xvals[imax] - mx) + sq(yvals[imax] - mx)); davg = sum / (imax + 1.0); }
    let precisionReached = true;
    if (dmax - davg > errorTol) precisionReached = false;
    if (dmin - davg < errorTol) precisionReached = false;   // 照抄 Blender（这一句让它几乎总要跑满 10 轮）
    if (precisionReached) break;
    for (let i = 1; i <= imax; i++) { xvals[i] = findSuperellipseChordEndpoint(xvals[i - 1], davg, r, rbig); yvals[i] = superellipseCo(xvals[i], r, rbig); }
  }
  if (!segOdd) { xvals[imax + 1] = mx; yvals[imax + 1] = mx; }
  for (let i = imax + 1; i <= seg; i++) { yvals[i] = xvals[seg - i]; xvals[i] = yvals[seg - i]; }
  if (!rbig) for (let i = 0; i <= seg; i++) { const t = xvals[i]; xvals[i] = 1.0 - yvals[i]; yvals[i] = 1.0 - t; }
}

/** find_even_superellipse_chords：超椭圆第一象限上 n 段等长弦的端点（x 从 0 到 1、y 从 1 到 0）。 */
export function findEvenSuperellipseChords(n: number, r: number, xvals: number[], yvals: number[]): void {
  const segOdd = n % 2 === 1, n2 = Math.floor(n / 2);
  if (r === PRO_LINE_R) { for (let i = 0; i <= n; i++) { xvals[i] = i / n; yvals[i] = 1.0 - i / n; } return; }
  if (r === PRO_CIRCLE_R) { const t = Math.PI / 2 / n; for (let i = 0; i <= n; i++) { xvals[i] = sin(i * t); yvals[i] = cos(i * t); } return; }
  if (r === PRO_SQUARE_IN_R) {
    const step = segOdd ? 1.0 / (n2 + Math.SQRT2 / 2.0) : 1.0 / n2;
    for (let i = 0; i <= n2; i++) { xvals[i] = 0.0; yvals[i] = 1.0 - i * step; xvals[n - i] = yvals[i]; yvals[n - i] = xvals[i]; }
    return;
  }
  if (r === PRO_SQUARE_R) {
    const step = segOdd ? 1.0 / (n2 + Math.SQRT2 / 2) : 1.0 / n2;
    for (let i = 0; i <= n2; i++) { xvals[i] = i * step; yvals[i] = 1.0; xvals[n - i] = yvals[i]; yvals[n - i] = xvals[i]; }
    return;
  }
  findEvenSuperellipseChordsGeneral(n, r, xvals, yvals);
}

/** 自定义截面取样（代替 BKE_curveprofile_init）：控制点连成折线，按长度均匀取 n + 1 个点；交回 Blender 那种「x = 小图的 y、y = 小图的 x」。
 *  和 Blender 不一样：Blender 的 CurveProfile 是带手柄的曲线、可以选「直边多取样」；这里只有折线、只按长度均匀。 */
function sampleCustom(points: readonly (readonly [number, number])[], n: number, xvals: number[], yvals: number[]): void {
  const pts = points.length >= 2 ? points : [[1, 0], [0, 1]] as const;
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = cum[cum.length - 1];
  for (let k = 0; k <= n; k++) {
    const s = total > 0 ? (total * k) / n : 0;
    let i = 1;
    while (i < pts.length - 1 && cum[i] < s) i++;
    const seg = cum[i] - cum[i - 1], t = seg > 0 ? (s - cum[i - 1]) / seg : 0;
    const px = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, py = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t;
    xvals[k] = py; yvals[k] = px;
  }
}

const pow2AtLeast = (n: number): number => { let p = 1; while (p < n) p *= 2; return p; };

/** set_profile_spacing。custom = 用自定义截面（miter 那一份永远是 false）。 */
export function setProfileSpacing(pp: ProfileParams, custom: boolean): ProfileSpacing {
  const seg = pp.seg;
  if (seg <= 1) return { xvals: [], yvals: [], xvals2: [], yvals2: [], seg2: 0, fullness: 0 };
  const seg2 = Math.max(pow2AtLeast(seg), 4);
  const xvals = new Array<number>(seg + 1), yvals = new Array<number>(seg + 1);
  let xvals2 = xvals, yvals2 = yvals;
  if (seg2 !== seg) {
    xvals2 = new Array<number>(seg2 + 1); yvals2 = new Array<number>(seg2 + 1);
    if (custom) sampleCustom(pp.customPoints ?? [], seg2, xvals2, yvals2);
    else findEvenSuperellipseChords(seg2, pp.superR, xvals2, yvals2);
  }
  if (custom) sampleCustom(pp.customPoints ?? [], seg, xvals, yvals);
  else findEvenSuperellipseChords(seg, pp.superR, xvals, yvals);
  return { xvals, yvals, xvals2, yvals2, seg2, fullness: 0 };
}

/** find_profile_fullness：角上网格起头时中心点放多「鼓」。 */
export function findProfileFullness(pp: ProfileParams, sp: ProfileSpacing): number {
  const nseg = pp.seg;
  const circleFullness = [0.0, 0.559, 0.642, 0.551, 0.646, 0.624, 0.646, 0.619, 0.647, 0.639, 0.647];
  if (pp.custom) {
    let f = 0;
    for (let i = 0; i < nseg; i++) f += (sp.xvals[i] + sp.yvals[i]) / (2.0 * nseg);
    return f;
  }
  if (pp.superR === PRO_LINE_R) return 0.0;
  if (pp.superR === PRO_CIRCLE_R && nseg > 0 && nseg <= circleFullness.length) return circleFullness[nseg - 1];
  if (nseg % 2 === 0) return 2.4506 * pp.profile - 0.000003 * nseg - 0.6266;
  return 2.3635 * pp.profile + 0.000152 * nseg - 0.606;
}

/** make_unit_square_map：单位正方形 (0,1,0) → va、(1,1,0) → vmid、(1,0,0) → vb；做不出（退化）= null。 */
export function makeUnitSquareMap(va: RV3, vmid: RV3, vb: RV3): M4 | null {
  const vaVmid = sub(vmid, va), vbVmid = sub(vmid, vb);
  if (isZero(vaVmid) || isZero(vbVmid)) return null;
  if (Math.abs(angle(vaVmid, vbVmid) - Math.PI) <= BEVEL_EPSILON_ANG) return null;
  const vo = sub(va, vbVmid);
  const vddir = unit(cross(vbVmid, vaVmid));
  const vd = add(vo, vddir);
  const c0 = sub(vmid, va), c1 = sub(vmid, vb), c2 = sub(sub(add(vmid, vd), va), vb), c3 = sub(add(va, vb), vmid);
  return [[c0[0], c0[1], c0[2], 0], [c1[0], c1[1], c1[2], 0], [c2[0], c2[1], c2[2], 0], [c3[0], c3[1], c3[2], 1]];
}

/** make_unit_cube_map：单位立方体 (1,0,0) → va、(0,1,0) → vb、(0,0,1) → vc、(1,1,1) → vd。 */
export function makeUnitCubeMap(va: RV3, vb: RV3, vc: RV3, vd: RV3): M4 {
  const col = (a: RV3, b: RV3, c: RV3, d: RV3, sa: number, sb: number, sc: number, sd: number): number[] =>
    [0, 1, 2].map((i) => 0.5 * (sa * a[i] + sb * b[i] + sc * c[i] + sd * d[i]));
  return [
    [...col(va, vb, vc, vd, 1, -1, -1, 1), 0],
    [...col(va, vb, vc, vd, -1, 1, -1, 1), 0],
    [...col(va, vb, vc, vd, -1, -1, 1, 1), 0],
    [...col(va, vb, vc, vd, 1, 1, 1, -1), 1],
  ];
}

/** calculate_profile_segments。 */
function calculateProfileSegments(pro: Profile, map: M4 | null, reversed: boolean, ns: number, xvals: readonly number[], yvals: readonly number[]): V3[] {
  const out: V3[] = [];
  for (let k = 0; k <= ns; k++) {
    let co: V3;
    if (k === 0) co = v3(pro.start);
    else if (k === ns) co = v3(pro.end);
    else if (map) co = mulM4V3(map, [reversed ? yvals[ns - k] : xvals[k], reversed ? xvals[ns - k] : yvals[k], 0]);
    else co = lerp(pro.start, pro.end, k / ns);
    if (!isZero(pro.projDir)) {
      const hit = isectLinePlane(co, add(co, pro.projDir), pro.planeCo, pro.planeNo);
      out.push(hit ?? co);
    } else out.push(co);
  }
  return out;
}

/** calculate_profile：算好这个截面的三维点（seg > 1 才算）。miter = 用 miter 那一份取样。 */
export function calculateProfile(pp: ProfileParams, sp: ProfileSpacing, spMiter: ProfileSpacing | null, pro: Profile, reversed: boolean, miter: boolean): void {
  if (pp.seg === 1) return;
  const spacing = miter && spMiter ? spMiter : sp;
  const need2 = pp.seg !== sp.seg2;
  const useMap = !(!pp.custom && pro.superR === PRO_LINE_R);
  const map = useMap ? makeUnitSquareMap(pro.start, pro.middle, pro.end) : null;
  if (pp.cutoff && map) {
    const bottom = mulM4V3(map, [0, 0, 0]), top = mulM4V3(map, [1, 1, 0]);
    pro.height = dist(bottom, top);
  }
  pro.profCo = calculateProfileSegments(pro, map, reversed, pp.seg, spacing.xvals, spacing.yvals);
  pro.profCo2 = need2 ? calculateProfileSegments(pro, map, reversed, sp.seg2, spacing.xvals2, spacing.yvals2) : pro.profCo;
}

/** get_profile_point：截面上第 i 个点（共 nseg 段；nseg = seg，或 ≤ seg_2 的 2 的幂）。 */
export function getProfilePoint(pp: ProfileParams, sp: ProfileSpacing, pro: Profile, i: number, nseg: number): V3 {
  if (pp.seg === 1) return v3(i === 0 ? pro.start : pro.end);
  if (nseg === pp.seg) return v3(pro.profCo![i]);
  const step = sp.seg2 / nseg;
  return v3(pro.profCo2![i * step]);
}

/** snap_to_superellipsoid（只给管子、方块角两种特殊情况用）。 */
export function snapToSuperellipsoid(co: RV3, superR: number, midline: boolean): V3 {
  const r = superR;
  if (r === PRO_CIRCLE_R) return normalized(co)[0];
  const a = Math.max(0, co[0]), b = Math.max(0, co[1]), c = Math.max(0, co[2]);
  let x = a, y = b, z = c;
  if (r === PRO_SQUARE_R || r === PRO_SQUARE_IN_R) {
    z = 0; x = Math.min(1, x); y = Math.min(1, y);
    if (r === PRO_SQUARE_R) {
      if (1 - x < 1 - y) { x = 1; y = midline ? 1 : y; } else { y = 1; x = midline ? 1 : x; }
    } else if (x < y) { x = 0; y = midline ? 0 : y; } else { y = 0; x = midline ? 0 : x; }
  } else {
    const rinv = 1 / r;
    if (a === 0) {
      if (b === 0) { x = 0; y = 0; z = pow(c, rinv); }
      else { x = 0; y = pow(1 / (1 + pow(c / b, r)), rinv); z = (c * y) / b; }
    } else {
      x = pow(1 / (1 + pow(b / a, r) + pow(c / a, r)), rinv);
      y = (b * x) / a; z = (c * x) / a;
    }
  }
  return [x, y, z];
}
