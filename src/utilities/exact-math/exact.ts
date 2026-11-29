// src/utilities/exact-math/exact.ts —— 弥补刀第三段：处处一样的数学小库的实现（施工单 ai-docs/20261121-knife6b-fixup-workorder.md 第四节）。不 import 任何东西。
// 第六刀之五起这里只是实现；别处一律从口 src/utilities/exact-math/index.ts 拿（守卫 test/exact-math.test.ts 第 24 条）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，弥补刀）。
// 只用加减乘除、Math.sqrt / abs / floor / trunc、比较、位运算、Float64Array / Uint32Array 拆位、写死的常数（守卫 test/exact-math.test.ts 第 19 条）。
// 弥补刀做到 sin、cos、atan2、asin、acos、atan；第六刀之四接着补（tan 起，见下面各段）。没做的不导出。
//
// sin / cos / atan2 的算法和常数照 Sun 的 fdlibm 5.3（k_sin.c、k_cos.c、s_sin.c、s_cos.c、e_rem_pio2.c 的中等大小那一支、s_atan.c、e_atan2.c、e_asin.c、e_acos.c），改写成 TypeScript。原版权声明：
//
// ====================================================
// Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
//
// Developed at SunPro, a Sun Microsystems, Inc. business.
// Permission to use, copy, modify, and distribute this
// software is freely granted, provided that this notice
// is preserved.
// ====================================================
//
// 和 fdlibm 不一样的地方：① 约角的中等那一支用到 |x| < 2^20·π/2（约 164 万；fdlibm 是 2^19·π/2）——fn < 2^20 时 fn × pio2_1 照样是精确的（pio2_1 只有 33 位有效）；
// ② 再大的角不用 fdlibm 的大表（Payne–Hanek），先对「最接近 2π 的双精度数」精确取模（每一步减法都精确，Sterbenz），再走中等那一支：处处一样、结果在 [-1, 1]，但不准（施工单第四节第 2 条允许）。

const F = new Float64Array(1);
const U = new Uint32Array(F.buffer);
function littleEndian(): boolean { F[0] = 1; return U[1] === 0x3ff00000; }
const LITTLE = littleEndian();   // 加载时判一次大小端
const HI = LITTLE ? 1 : 0, LO = LITTLE ? 0 : 1;
/** 高 32 位（带符号）。 */
function hi(x: number): number { F[0] = x; return U[HI] | 0; }
function fromHiLo(h: number, l: number): number { U[HI] = h >>> 0; U[LO] = l >>> 0; return F[0]; }

// k_sin.c
const S1 = -1.66666666666666324348e-01, S2 = 8.33333333332248946124e-03, S3 = -1.98412698298579493134e-04,
  S4 = 2.75573137070700676789e-06, S5 = -2.50507602534068634195e-08, S6 = 1.58969099521155010221e-10;
// k_cos.c
const C1 = 4.16666666666666019037e-02, C2 = -1.38888888888741095749e-03, C3 = 2.48015872894767294178e-05,
  C4 = -2.75573143513906633035e-07, C5 = 2.08757232129817482790e-09, C6 = -1.13596475577881948265e-11;
// e_rem_pio2.c
const invpio2 = 6.36619772367581382433e-01,
  pio2_1 = 1.57079632673412561417e+00, pio2_1t = 6.07710050650619224932e-11,
  pio2_2 = 6.07710050630396597660e-11, pio2_2t = 2.02226624879595063154e-21,
  pio2_3 = 2.02226624871116645580e-21, pio2_3t = 8.47842766036889956997e-32;
/** 最接近 2π 的双精度数（0x401921FB54442D18）。 */
const TWO_PI_D = 6.283185307179586;

/** |x| ≤ ~π/4；y = x 的尾巴；iy = 0 表示没有尾巴。 */
function kSin(x: number, y: number, iy: number): number {
  const ix = hi(x) & 0x7fffffff;
  if (ix < 0x3e400000 && (x | 0) === 0) return x;   // |x| < 2^-27：保住 −0
  const z = x * x, v = z * x, r = S2 + z * (S3 + z * (S4 + z * (S5 + z * S6)));
  if (iy === 0) return x + v * (S1 + z * r);
  return x - ((z * (0.5 * y - v * r) - y) - v * S1);
}
function kCos(x: number, y: number): number {
  const ix = hi(x) & 0x7fffffff;
  if (ix < 0x3e400000 && (x | 0) === 0) return 1;
  const z = x * x, r = z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6)))));
  if (ix < 0x3fd33333) return 1 - (0.5 * z - (z * r - x * y));   // |x| < 0.3
  const qx = ix > 0x3fe90000 ? 0.28125 : fromHiLo(ix - 0x00200000, 0);   // x/4
  const hz = 0.5 * z - qx, a = 1 - qx;
  return a - (hz - (z * r - x * y));
}

/** t ≥ 0 有限；精确地对 m 取模（m·2^k ≤ t 时 t − m·2^k 精确）。 */
function fmodPos(t: number, m: number): number {
  let d = m;
  while (d * 2 <= t) d *= 2;
  while (d >= m) { if (t >= d) t -= d; d *= 0.5; }
  return t;
}

const Y = new Float64Array(2);   // 约角交回的两段：Y[0] + Y[1] = x − n·π/2（加载时开一次；不用顶层的 let，第六刀之四一之四）
/** x 有限、|x| > π/4。交回 n（只看 n & 3），Y[0] + Y[1] = x − n·π/2。 */
function remPio2(x: number): number {
  const hx = hi(x);
  let t = Math.abs(x), ix = hx & 0x7fffffff;
  if (ix >= 0x414921fb) { t = fmodPos(t, TWO_PI_D); ix = hi(t) & 0x7fffffff; }
  const fn = Math.floor(t * invpio2 + 0.5), n = fn | 0;
  const r = t - fn * pio2_1, w = fn * pio2_1t, y0 = r - w, j = ix >>> 20;
  if (j - ((hi(y0) >>> 20) & 0x7ff) > 16) remPio2More(r, fn, j);   // 抵消得太多：再算一两轮（很少走到，单放一个函数，平常这条路小，叫它的 sin / cos / tan 才嵌得进去）
  else { Y[0] = y0; Y[1] = (r - y0) - w; }
  if (hx < 0) { Y[0] = -Y[0]; Y[1] = -Y[1]; return -n; }
  return n;
}
/** remPio2 的第二轮（118 位），还不够再第三轮（151 位）；r0 = 第一轮减完的那一段。写 Y[0]、Y[1]。 */
function remPio2More(r0: number, fn: number, j: number): void {
  let u = r0, w = fn * pio2_2, r = u - w;
  w = fn * pio2_2t - ((u - r) - w);
  let y0 = r - w;
  if (j - ((hi(y0) >>> 20) & 0x7ff) > 49) { u = r; w = fn * pio2_3; r = u - w; w = fn * pio2_3t - ((u - r) - w); y0 = r - w; }
  Y[0] = y0; Y[1] = (r - y0) - w;
}

// sin / cos / tan 约角之后每个内核只叫一处，正负号另算（第六刀之五：每多一处调用，引擎就多算一份嵌进去的大小，超了就不嵌，参数和交回的小数都要装盒）。
// 和 fdlibm 的 switch (n & 3) 逐条对过：|x| ≤ π/4 时 n = 0、尾巴 0、kSin 的 iy = 0，和原来那一支一样。
export function sin(x: number): number {
  const ix = hi(x) & 0x7fffffff;
  if (ix >= 0x7ff00000) return x - x;   // NaN、无穷大 → NaN
  let n = 0, a = x, b = 0, iy = 0;
  if (ix > 0x3fe921fb) { n = remPio2(x) & 3; a = Y[0]; b = Y[1]; iy = 1; }
  const r = (n & 1) === 0 ? kSin(a, b, iy) : kCos(a, b);
  return (n & 2) === 0 ? r : -r;   // n = 0 sin、1 cos、2 −sin、3 −cos
}

export function cos(x: number): number {
  const ix = hi(x) & 0x7fffffff;
  if (ix >= 0x7ff00000) return x - x;
  let n = 0, a = x, b = 0;
  if (ix > 0x3fe921fb) { n = remPio2(x) & 3; a = Y[0]; b = Y[1]; }
  const r = (n & 1) === 0 ? kCos(a, b) : kSin(a, b, 1);
  return ((n + 1) & 2) === 0 ? r : -r;   // n = 0 cos、1 −sin、2 −cos、3 sin
}

// s_atan.c
const atanhi = [4.63647609000806093515e-01, 7.85398163397448278999e-01, 9.82793723247329054082e-01, 1.57079632679489655800e+00];
const atanlo = [2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17];
const aT = [3.33333333333329318027e-01, -1.99999999998764832476e-01, 1.42857142725034663711e-01, -1.11111104054623557880e-01,
  9.09088713343650656196e-02, -7.69187620504482999495e-02, 6.66107313738753120669e-02, -5.83357013379057348645e-02,
  4.97687799461593236017e-02, -3.65315727442169155270e-02, 1.62858201153657823623e-02];
/** atan 本体（atan2 也用它）。 */
function atanImpl(x: number): number {
  const hx = hi(x), ix = hx & 0x7fffffff;
  let id: number;
  if (ix >= 0x44100000) {   // |x| ≥ 2^66
    if (x !== x) return x + x;
    return hx > 0 ? atanhi[3] + atanlo[3] : -atanhi[3] - atanlo[3];
  }
  if (ix < 0x3fdc0000) {   // |x| < 0.4375
    if (ix < 0x3e200000) return x;   // |x| < 2^-29（保住 −0）
    id = -1;
  } else {
    x = Math.abs(x);
    if (ix < 0x3ff30000) {
      if (ix < 0x3fe60000) { id = 0; x = (2 * x - 1) / (2 + x); } else { id = 1; x = (x - 1) / (x + 1); }
    } else if (ix < 0x40038000) { id = 2; x = (x - 1.5) / (1 + 1.5 * x); } else { id = 3; x = -1 / x; }
  }
  const z = x * x, w = z * z;
  const s1 = z * (aT[0] + w * (aT[2] + w * (aT[4] + w * (aT[6] + w * (aT[8] + w * aT[10])))));
  const s2 = w * (aT[1] + w * (aT[3] + w * (aT[5] + w * (aT[7] + w * aT[9]))));
  if (id < 0) return x - x * (s1 + s2);
  const r = atanhi[id] - ((x * (s1 + s2) - atanlo[id]) - x);
  return hx < 0 ? -r : r;
}

// e_atan2.c
const tiny = 1.0e-300, pi_o_4 = 7.8539816339744827900e-01, pi_o_2 = 1.5707963267948965580e+00,
  pi = 3.1415926535897931160e+00, pi_lo = 1.2246467991473531772e-16;

export function atan2(y: number, x: number): number {
  if (x !== x || y !== y) return x + y;   // NaN
  const hx = hi(x), ix = hx & 0x7fffffff, hy = hi(y), iy = hy & 0x7fffffff;
  if (x === 1) return atanImpl(y);
  let m = ((hy >>> 31) & 1) | ((hx >>> 30) & 2);   // 2·sign(x) + sign(y)
  if (y === 0) { if (m === 0 || m === 1) return y; return m === 2 ? pi + tiny : -pi - tiny; }
  if (x === 0) return hy < 0 ? -pi_o_2 - tiny : pi_o_2 + tiny;
  if (ix === 0x7ff00000) {   // x 是无穷大
    if (iy === 0x7ff00000) return m === 0 ? pi_o_4 + tiny : m === 1 ? -pi_o_4 - tiny : m === 2 ? 3 * pi_o_4 + tiny : -3 * pi_o_4 - tiny;
    return m === 0 ? 0 : m === 1 ? -0 : m === 2 ? pi + tiny : -pi - tiny;
  }
  if (iy === 0x7ff00000) return hy < 0 ? -pi_o_2 - tiny : pi_o_2 + tiny;
  const k = (iy - ix) >> 20;
  let z: number;
  if (k > 60) { z = pi_o_2 + 0.5 * pi_lo; m &= 1; }   // |y/x| > 2^60：结果就是 ±π/2，不管 x 的正负（FreeBSD msun 对 fdlibm 的修正；原版这里少一步、差一个最小刻度）
  else if (hx < 0 && k < -60) z = 0;   // |y|/x < −2^60
  else z = atanImpl(Math.abs(y / x));
  if (m === 0) return z;
  if (m === 1) return -z;
  if (m === 2) return pi - (z - pi_lo);
  return (z - pi_lo) - pi;
}

// e_asin.c
const pio2_hi = 1.57079632679489655800e+00, pio2_lo = 6.12323399573676603587e-17, pio4_hi = 7.85398163397448278999e-01,
  pS0 = 1.66666666666666657415e-01, pS1 = -3.25565818622400915405e-01, pS2 = 2.01212532134862925881e-01,
  pS3 = -4.00555345006794114027e-02, pS4 = 7.91534994289814532176e-04, pS5 = 3.47933107596021167570e-05,
  qS1 = -2.40339491173441421878e+00, qS2 = 2.02094576023350569471e+00, qS3 = -6.88283971605453293030e-01, qS4 = 7.70381505559019352791e-02;

export function asin(x: number): number {
  const hx = hi(x), ix = hx & 0x7fffffff;
  if (ix >= 0x3ff00000) {   // |x| ≥ 1（含 NaN、无穷大）
    if (x === 1 || x === -1) return x * pio2_hi + x * pio2_lo;
    return (x - x) / (x - x);   // NaN
  }
  if (ix < 0x3fe00000) {   // |x| < 0.5
    if (ix < 0x3e400000) return x;   // |x| < 2^-27（保住 −0）
    const t = x * x;
    const p = t * (pS0 + t * (pS1 + t * (pS2 + t * (pS3 + t * (pS4 + t * pS5)))));
    const q = 1 + t * (qS1 + t * (qS2 + t * (qS3 + t * qS4)));
    return x + x * (p / q);
  }
  const w0 = 1 - Math.abs(x), t = w0 * 0.5;
  const p = t * (pS0 + t * (pS1 + t * (pS2 + t * (pS3 + t * (pS4 + t * pS5)))));
  const q = 1 + t * (qS1 + t * (qS2 + t * (qS3 + t * qS4)));
  const s = Math.sqrt(t);
  let r: number;
  if (ix >= 0x3fef3333) {   // |x| > 0.975
    r = pio2_hi - (2 * (s + s * (p / q)) - pio2_lo);
  } else {
    const w = fromHiLo(hi(s), 0);   // s 的低 32 位清零
    const c = (t - w * w) / (s + w);
    const pp = 2 * s * (p / q) - (pio2_lo - 2 * c), qq = pio4_hi - 2 * w;
    r = pio4_hi - (pp - qq);
  }
  return hx > 0 ? r : -r;
}

// e_acos.c（常数和 asin 共用）
export function acos(x: number): number {
  const hx = hi(x), ix = hx & 0x7fffffff;
  if (ix >= 0x3ff00000) {   // |x| ≥ 1（含 NaN、无穷大）
    if (x === 1) return 0;
    if (x === -1) return pi + 2 * pio2_lo;
    return (x - x) / (x - x);   // NaN
  }
  if (ix < 0x3fe00000) {   // |x| < 0.5
    if (ix <= 0x3c600000) return pio2_hi + pio2_lo;   // |x| < 2^-57
    const z = x * x;
    const p = z * (pS0 + z * (pS1 + z * (pS2 + z * (pS3 + z * (pS4 + z * pS5)))));
    const q = 1 + z * (qS1 + z * (qS2 + z * (qS3 + z * qS4)));
    return pio2_hi - (x - (pio2_lo - x * (p / q)));
  }
  if (hx < 0) {   // x < −0.5
    const z = (1 + x) * 0.5;
    const p = z * (pS0 + z * (pS1 + z * (pS2 + z * (pS3 + z * (pS4 + z * pS5)))));
    const q = 1 + z * (qS1 + z * (qS2 + z * (qS3 + z * qS4)));
    const s = Math.sqrt(z), w = (p / q) * s - pio2_lo;
    return pi - 2 * (s + w);
  }
  const z = (1 - x) * 0.5, s = Math.sqrt(z);   // x > 0.5
  const df = fromHiLo(hi(s), 0);   // s 的低 32 位清零
  const c = (z - df * df) / (s + df);
  const p = z * (pS0 + z * (pS1 + z * (pS2 + z * (pS3 + z * (pS4 + z * pS5)))));
  const q = 1 + z * (qS1 + z * (qS2 + z * (qS3 + z * qS4)));
  return 2 * (df + ((p / q) * s + c));
}

export function atan(x: number): number { return atanImpl(x); }

// —— tan（第六刀之四，2026-11-21 Claude Opus 5.5）：fdlibm 5.3 k_tan.c + s_tan.c 改写；约角用上面的 remPio2（很大的角和 sin、cos 同一个规矩）。
// 误差界：fdlibm 注明 |x| ≤ π/4 时核误差 < 1 ulp（k_tan.c 头注释）；约角之后同。
const T = [3.33333333333334091986e-01, 1.33333333333201242699e-01, 5.39682539762260521377e-02, 2.18694882948595424599e-02,
  8.86323982359930005737e-03, 3.59207910759131235356e-03, 1.45620945432529025516e-03, 5.88041240820264096874e-04,
  2.46463134818469906812e-04, 7.81794442939557092300e-05, 7.14072491382608190305e-05, -1.85586374855275456654e-05,
  2.59073051863633712884e-05];
const pio4 = 7.85398163397448278999e-01, pio4lo = 3.06161699786838301793e-17;
function lo(x: number): number { F[0] = x; return U[LO] | 0; }
/** 低 32 位清零（= fromHiLo(hi(x), 0)：高位原样写回那一步省掉）。不调别的函数，体量小，pow 里六处都嵌得进去（第六刀之五第四段）。 */
function noLow(x: number): number { F[0] = x; U[LO] = 0; return F[0]; }
function kTan(x: number, y: number, iy: number): number {
  const hx = hi(x), ix = hx & 0x7fffffff;
  let z: number, r: number, v: number, w: number, s: number;
  if (ix < 0x3e300000 && (x | 0) === 0) {   // |x| < 2^-28
    if (((ix | lo(x)) | (iy + 1)) === 0) return 1 / Math.abs(x);
    if (iy === 1) return x;
    z = w = x + y; z = noLow(z); v = y - (z - x);
    let t = -1 / w; const a = t; t = noLow(t); s = 1 + t * z;
    return t + a * (s + t * v);
  }
  if (ix >= 0x3fe59428) {   // |x| ≥ 0.6744
    if (hx < 0) { x = -x; y = -y; }
    z = pio4 - x; w = pio4lo - y; x = z + w; y = 0;
  }
  z = x * x; w = z * z;
  r = T[1] + w * (T[3] + w * (T[5] + w * (T[7] + w * (T[9] + w * T[11]))));
  v = z * (T[2] + w * (T[4] + w * (T[6] + w * (T[8] + w * (T[10] + w * T[12])))));
  s = z * x;
  r = y + z * (s * (r + v) + y);
  r += T[0] * s;
  w = x + r;
  if (ix >= 0x3fe59428) { v = iy; return (1 - ((hx >> 30) & 2)) * (v - 2 * (x - (w * w / (w + v) - r))); }
  if (iy === 1) return w;
  z = noLow(w); v = r - (z - x);
  let t = -1 / w; const a = t; t = noLow(t); s = 1 + t * z;
  return t + a * (s + t * v);
}
export function tan(x: number): number {
  const ix = hi(x) & 0x7fffffff;
  if (ix >= 0x7ff00000) return x - x;
  let a = x, b = 0, k = 1;
  if (ix > 0x3fe921fb) { const n = remPio2(x); a = Y[0]; b = Y[1]; k = 1 - ((n & 1) << 1); }
  return kTan(a, b, k);
}

// —— exp（第六刀之四）：fdlibm 5.3 e_exp.c 改写。误差界：fdlibm 注明 < 1 ulp。
const halF = [0.5, -0.5], huge = 1.0e300, twom1000 = 9.33263618503218878990e-302,
  o_threshold = 7.09782712893383973096e+02, u_threshold = -7.45133219101941108420e+02,
  ln2HI = [6.93147180369123816490e-01, -6.93147180369123816490e-01], ln2LO = [1.90821492927058770002e-10, -1.90821492927058770002e-10],
  invln2 = 1.44269504088896338700e+00,
  P1 = 1.66666666666666019037e-01, P2 = -2.77777777770155933842e-03, P3 = 6.61375632143793436117e-05,
  P4 = -1.65339022054652515390e-06, P5 = 4.13813679705723846039e-08;
/** y 的指数字段加 n（结果必须还是正规数）。 */
function addExp(y: number, n: number): number { const l = lo(y), h = hi(y); return fromHiLo(h + (n << 20), l); }
export function exp(x: number): number {
  let hx = hi(x);
  const xsb = (hx >>> 31) & 1;
  hx &= 0x7fffffff;
  let k = 0, h = 0, l = 0;
  if (hx >= 0x40862e42) {   // |x| ≥ 709.78
    if (hx >= 0x7ff00000) {
      if (((hx & 0xfffff) | lo(x)) !== 0) return x + x;   // NaN
      return xsb === 0 ? x : 0;   // exp(±∞) = ∞, 0
    }
    if (x > o_threshold) return huge * huge;
    if (x < u_threshold) return twom1000 * twom1000;
  }
  if (hx > 0x3fd62e42) {   // |x| > ln2/2
    if (hx < 0x3ff0a2b2) {
      // exp(1)：fdlibm 这里算出 2.7182818284590455，最后一位错（真值 2.71828182845904523…，离 2.718281828459045 更近）。
      // V8 的 fdlibm 移植（src/base/ieee754.cc，rtoy 的 TODO）在这里单独交 E；照它。
      if (x === 1) return 2.718281828459045;
      h = x - ln2HI[xsb]; l = ln2LO[xsb]; k = 1 - xsb - xsb;
    }
    else { k = (invln2 * x + halF[xsb]) | 0; const t = k; h = x - t * ln2HI[0]; l = t * ln2LO[0]; }
    x = h - l;
  } else if (hx < 0x3e300000) {   // |x| < 2^-28
    if (huge + x > 1) return 1 + x;
  } else k = 0;
  const t = x * x;
  const c = x - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
  if (k === 0) return 1 - ((x * c) / (c - 2.0) - x);
  const y = 1 - ((l - (x * c) / (2.0 - c)) - h);
  if (k >= -1021) return addExp(y, k);
  return addExp(y, k + 1000) * twom1000;
}

// —— log（第六刀之四）：fdlibm 5.3 e_log.c 改写。误差界：fdlibm 注明 < 1 ulp。
const ln2_hi = 6.93147180369123816490e-01, ln2_lo = 1.90821492927058770002e-10, two54 = 1.80143985094819840000e+16,
  Lg1 = 6.666666666666735130e-01, Lg2 = 3.999999999940941908e-01, Lg3 = 2.857142874366239149e-01, Lg4 = 2.222219843214978396e-01,
  Lg5 = 1.818357216161805012e-01, Lg6 = 1.531383769920937332e-01, Lg7 = 1.479819860511658591e-01;
export function log(x: number): number {
  let hx = hi(x);
  const lx = lo(x);
  let k = 0;
  if (hx < 0x00100000) {   // x < 2^-1022（含负数、负零）
    if (((hx & 0x7fffffff) | lx) === 0) return -two54 / 0;   // log(±0) = -∞
    if (hx < 0) return (x - x) / 0;   // log(负数) = NaN
    k -= 54; x *= two54; hx = hi(x);
  }
  if (hx >= 0x7ff00000) return x + x;
  k += (hx >> 20) - 1023;
  hx &= 0x000fffff;
  const i0 = (hx + 0x95f64) & 0x100000;
  x = fromHiLo(hx | (i0 ^ 0x3ff00000), lo(x));   // x 或 x/2 归到 [sqrt(2)/2, sqrt(2)]
  k += i0 >> 20;
  const f = x - 1.0;
  if ((0x000fffff & (2 + hx)) < 3) {   // -2^-20 ≤ f < 2^-20
    if (f === 0) { if (k === 0) return 0; const dk = k; return dk * ln2_hi + dk * ln2_lo; }
    const R = f * f * (0.5 - 0.33333333333333333 * f);
    if (k === 0) return f - R;
    const dk = k; return dk * ln2_hi - ((R - dk * ln2_lo) - f);
  }
  const s = f / (2.0 + f), dk = k, z = s * s, w = z * z;
  let i = hx - 0x6147a;
  const j = 0x6b851 - hx;
  const t1 = w * (Lg2 + w * (Lg4 + w * Lg6)), t2 = z * (Lg1 + w * (Lg3 + w * (Lg5 + w * Lg7)));
  i |= j;
  const R = t2 + t1;
  if (i > 0) {
    const hfsq = 0.5 * f * f;
    if (k === 0) return f - (hfsq - s * (hfsq + R));
    return dk * ln2_hi - ((hfsq - (s * (hfsq + R) + dk * ln2_lo)) - f);
  }
  if (k === 0) return f - s * (f - R);
  return dk * ln2_hi - ((s * (f - R) - dk * ln2_lo) - f);
}

// —— hypot（第六刀之四）：自己写（没用 fdlibm e_hypot，因为三个参数它没有；两个参数和三个参数走同一条路，z 不给 = 0）。
// 做法：按大小排 a ≥ b ≥ c，把 a 精确缩放到 [2, 4)（乘 2 的整数次幂；次正规先乘 2^54）；平方用 Dekker 拆分（2^27 + 1）精确算成两段，
// 平方和用两段数（double-double）加；r = sqrt(高段)，再用 r² 的精确两段修一次：r + ((H − r²) + L) / (2r)；最后乘 2 的整数次幂放回去。
// 中间不会提前溢出或下溢（hypot(3e200, 4e200) 交 4.9999999999999995e200：两个输入并不正好是 3·10^200、4·10^200，精确算真值在中点下面，这个才是最近的）。误差界：两个、三个参数都是 0.5 ulp 再加 2^-100 量级（修正之前 r 差不到 1 ulp，
// 修正项本身的舍入远小于 0.5 ulp）；结果落进次正规时放回去那一乘再舍入一次，≤ 1 ulp。比它小 2^-1024 倍以上的分量平方下溢丢掉，不影响结果。
const SPLIT = 134217729;   // 2^27 + 1
const SQ = new Float64Array(2);   // square 交回的精确平方：SQ[0] + SQ[1] = v²（加载时开一次；不用顶层的 let，第六刀之四一之四）
/** v² 精确成两段（|v| < 2^996）。 */
function square(v: number): void {
  const p = v * v, t = SPLIT * v, vh = t - (t - v), vl = v - vh;
  SQ[0] = p; SQ[1] = ((vh * vh - p) + 2 * vh * vl) + vl * vl;
}
/** 2^k，k ∈ [-1022, 1023]。 */
function pow2(k: number): number { return fromHiLo((k + 1023) << 20, 0); }
export function hypot(x: number, y: number, z?: number): number {
  let a = Math.abs(x), b = Math.abs(y), c = z === undefined ? 0 : Math.abs(z);
  if (a === Infinity || b === Infinity || c === Infinity) return Infinity;   // 有一个是无穷大 = 无穷大（压过 NaN，和原生的规矩一样）
  if (a !== a || b !== b || c !== c) return NaN;
  if (a < b) { const t = a; a = b; b = t; }
  if (b < c) { const t = b; b = c; c = t; }
  if (a < b) { const t = a; a = b; b = t; }
  if (a === 0) return 0;
  let e = (hi(a) >>> 20) & 0x7ff, shift = 0;
  if (e === 0) { a *= two54; b *= two54; c *= two54; shift = 54; e = (hi(a) >>> 20) & 0x7ff; }
  const k = 1024 - e, sk = pow2(k);
  shift += k;
  a *= sk; b *= sk; c *= sk;
  square(a); const aH = SQ[0], aL = SQ[1];
  square(b); const bH = SQ[0], bL = SQ[1];
  square(c); const cH = SQ[0], cL = SQ[1];
  const s1 = aH + bH, v1 = s1 - aH, e1 = (aH - (s1 - v1)) + (bH - v1);
  const s2 = s1 + cH, v2 = s2 - s1, e2 = (s1 - (s2 - v2)) + (cH - v2);
  const l0 = ((aL + bL) + cL) + (e1 + e2);
  const H = s2 + l0, L = l0 - (H - s2);
  let r = Math.sqrt(H);
  square(r);
  r += ((H - SQ[0]) - SQ[1] + L) / (2 * r);
  return shift <= 1022 ? r * pow2(-shift) : (r * pow2(-1000)) * pow2(1000 - shift);
}

// —— log2（第六刀之四）：FreeBSD msun e_log2.c（k_log.h 的 k_log1p）改写；V8 的 ieee754.cc 用的同一份。误差界：FreeBSD 注明 < 1 ulp。
// 2 的整数次幂上 f = 0，只剩 k，交精确的整数。
const ivln2hi = 1.44269504072144627571e+00, ivln2lo = 1.67517131648865118353e-10;
function kLog1p(f: number): number {
  const s = f / (2.0 + f), z = s * s, w = z * z;
  const t1 = w * (Lg2 + w * (Lg4 + w * Lg6)), t2 = z * (Lg1 + w * (Lg3 + w * (Lg5 + w * Lg7)));
  return s * (0.5 * f * f + (t2 + t1));
}
export function log2(x: number): number {
  let hx = hi(x);
  const lx = lo(x);
  let k = 0;
  if (hx < 0x00100000) {
    if (((hx & 0x7fffffff) | lx) === 0) return -two54 / 0;
    if (hx < 0) return (x - x) / 0;
    k -= 54; x *= two54; hx = hi(x);
  }
  if (hx >= 0x7ff00000) return x + x;
  if (hx === 0x3ff00000 && lx === 0) return 0;
  k += (hx >> 20) - 1023;
  hx &= 0x000fffff;
  const i = (hx + 0x95f64) & 0x100000;
  x = fromHiLo(hx | (i ^ 0x3ff00000), lo(x));
  k += i >> 20;
  const y = k, f = x - 1.0, hfsq = 0.5 * f * f, r = kLog1p(f);
  const h = noLow(f - hfsq);
  const l = (f - h) - hfsq + r;
  let val_hi = h * ivln2hi, val_lo = (l + h) * ivln2lo + l * ivln2hi;
  const w = y + val_hi;
  val_lo += (y - w) + val_hi;
  val_hi = w;
  return val_lo + val_hi;
}

// —— log10（第六刀之四）：fdlibm 5.3 e_log10.c 改写（V8 的 ieee754.cc 同一份）。误差界：fdlibm 注明 < 1 ulp，log10(10^N) = N（N = 0..22）。
const ivln10 = 4.34294481903251816668e-01, log10_2hi = 3.01029995663611771306e-01, log10_2lo = 3.69423907715893078616e-13;
export function log10(x: number): number {
  let hx = hi(x);
  const lx = lo(x);
  let k = 0;
  if (hx < 0x00100000) {
    if (((hx & 0x7fffffff) | lx) === 0) return -two54 / 0;
    if (hx < 0) return (x - x) / 0;
    k -= 54; x *= two54; hx = hi(x);
  }
  if (hx >= 0x7ff00000) return x + x;
  k += (hx >> 20) - 1023;
  const i = k >>> 31;   // k 是负的 = 1
  hx = (hx & 0x000fffff) | ((0x3ff - i) << 20);
  const y = k + i;
  x = fromHiLo(hx, lo(x));
  const z = y * log10_2lo + ivln10 * log(x);
  return z + y * log10_2hi;
}

// —— cbrt（第六刀之四）：FreeBSD msun s_cbrt.c 改写（V8 的 ieee754.cc 同一份）：先粗到 5 位、多项式到 23 位、往外舍到 23 位、一步牛顿到 53 位。
// 误差界：FreeBSD 注明 < 0.667 ulp。
const B1 = 715094163, B2 = 696219795,
  CP0 = 1.87595182427177009643, CP1 = -1.88497979543377169875, CP2 = 1.621429720105354466140,
  CP3 = -0.758397934778766047437, CP4 = 0.145996192886612446982;
export function cbrt(x: number): number {
  let hx = hi(x);
  const low = lo(x), sign = hx & 0x80000000;
  hx ^= sign;
  if (hx >= 0x7ff00000) return x + x;
  let t: number;
  if (hx < 0x00100000) {
    if ((hx | low) === 0) return x;
    t = two54 * x;
    t = fromHiLo(sign | (Math.floor((hi(t) & 0x7fffffff) / 3) + B2), 0);
  } else t = fromHiLo(sign | (Math.floor(hx / 3) + B1), 0);
  let r = (t * t) * (t / x);
  t = t * ((CP0 + r * (CP1 + r * CP2)) + ((r * r) * r) * (CP3 + r * CP4));
  // 往外舍到 23 位：64 位的 bits + 0x80000000，再清掉低 30 位（拆成两个 32 位字做，进位自己带）
  let th = hi(t);
  let tl = (lo(t) >>> 0) + 0x80000000;
  if (tl >= 0x100000000) { tl -= 0x100000000; th += 1; }
  t = fromHiLo(th, tl & 0xc0000000);
  const s = t * t;
  r = x / s;
  const w = t + t;
  r = (r - t) / (w + r);
  t = t + t * r;   // 牛顿一步
  return t;
}

// —— expm1（第六刀之四）：fdlibm 5.3 s_expm1.c 改写；k = 1024 那一处照 FreeBSD msun（V8 的 ieee754.cc 同一份）改成乘 2·2^1023（fdlibm 原样会把指数加爆）。
// 误差界：fdlibm 注明 < 1 ulp。
const Q1 = -3.33333333333331316428e-02, Q2 = 1.58730158725481460165e-03, Q3 = -7.93650757867487942473e-05,
  Q4 = 4.00821782732936239552e-06, Q5 = -2.01099218183624371326e-07, etiny = 1.0e-300;
export function expm1(x: number): number {
  let hx = hi(x);
  const xsb = hx & 0x80000000;
  hx &= 0x7fffffff;
  let k: number, c = 0, t: number, y: number;
  if (hx >= 0x4043687a) {   // |x| ≥ 56·ln2
    if (hx >= 0x40862e42) {
      if (hx >= 0x7ff00000) {
        if (((hx & 0xfffff) | lo(x)) !== 0) return x + x;
        return xsb === 0 ? x : -1.0;
      }
      if (x > o_threshold) return huge * huge;
    }
    if (xsb !== 0 && x + etiny < 0.0) return etiny - 1;
  }
  if (hx > 0x3fd62e42) {
    let h: number, l: number;
    if (hx < 0x3ff0a2b2) {
      if (xsb === 0) { h = x - ln2_hi; l = ln2_lo; k = 1; } else { h = x + ln2_hi; l = -ln2_lo; k = -1; }
    } else {
      k = (invln2 * x + (xsb === 0 ? 0.5 : -0.5)) | 0;
      t = k; h = x - t * ln2_hi; l = t * ln2_lo;
    }
    x = h - l;
    c = (h - x) - l;
  } else if (hx < 0x3c900000) return x;   // |x| < 2^-54
  else k = 0;
  const hfx = 0.5 * x, hxs = x * hfx;
  const r1 = 1 + hxs * (Q1 + hxs * (Q2 + hxs * (Q3 + hxs * (Q4 + hxs * Q5))));
  t = 3.0 - r1 * hfx;
  let e = hxs * ((r1 - t) / (6.0 - x * t));
  if (k === 0) return x - (x * e - hxs);
  e = (x * (e - c) - c);
  e -= hxs;
  if (k === -1) return 0.5 * (x - e) - 0.5;
  if (k === 1) return x < -0.25 ? -2.0 * (e - (x + 0.5)) : 1 + 2.0 * (x - e);
  if (k <= -2 || k > 56) {
    y = 1 - (e - x);
    y = k === 1024 ? y * 2.0 * pow2(1023) : addExp(y, k);
    return y - 1;
  }
  if (k < 20) { t = fromHiLo(0x3ff00000 - (0x200000 >> k), 0); y = addExp(t - (e - x), k); }
  else { t = fromHiLo((0x3ff - k) << 20, 0); y = (x - (e + t)) + 1; y = addExp(y, k); }
  return y;
}

// —— log1p（第六刀之四）：fdlibm 5.3 s_log1p.c 改写；分支的边 0xbfd2bec4 照 FreeBSD msun（V8 的 ieee754.cc 同一份；fdlibm 是 ...c3）。
// 多项式系数 Lp1..Lp7 和 log 的 Lg1..Lg7 一样，共用。误差界：fdlibm 注明 < 1 ulp。
export function log1p(x: number): number {
  const hx = hi(x), ax = hx & 0x7fffffff;
  let k = 1, f = 0, c = 0, hu = 0, u = 0;
  if (hx < 0x3fda827a) {   // x < 0.41422
    if (ax >= 0x3ff00000) { if (x === -1.0) return -two54 / 0; return (x - x) / (x - x); }
    if (ax < 0x3e200000) { if (two54 + x > 0 && ax < 0x3c900000) return x; return x - x * x * 0.5; }
    if (hx > 0 || hx <= (0xbfd2bec4 | 0)) { k = 0; f = x; hu = 1; }
  }
  if (hx >= 0x7ff00000) return x + x;
  if (k !== 0) {
    if (hx < 0x43400000) {
      u = 1.0 + x; hu = hi(u); k = (hu >> 20) - 1023;
      c = k > 0 ? 1.0 - (u - x) : x - (u - 1.0);
      c /= u;
    } else { u = x; hu = hi(u); k = (hu >> 20) - 1023; c = 0; }
    hu &= 0x000fffff;
    if (hu < 0x6a09e) u = fromHiLo(hu | 0x3ff00000, lo(u));
    else { k += 1; u = fromHiLo(hu | 0x3fe00000, lo(u)); hu = (0x00100000 - hu) >> 2; }
    f = u - 1.0;
  }
  const hfsq = 0.5 * f * f;
  if (hu === 0) {   // |f| < 2^-20
    if (f === 0) { if (k === 0) return 0; c += k * ln2_lo; return k * ln2_hi + c; }
    const R = hfsq * (1.0 - 0.66666666666666666 * f);
    if (k === 0) return f - R;
    return k * ln2_hi - ((R - (k * ln2_lo + c)) - f);
  }
  const s = f / (2.0 + f), z = s * s;
  const R = z * (Lg1 + z * (Lg2 + z * (Lg3 + z * (Lg4 + z * (Lg5 + z * (Lg6 + z * Lg7))))));
  if (k === 0) return f - (hfsq - s * (hfsq + R));
  return k * ln2_hi - ((hfsq - (s * (hfsq + R) + (k * ln2_lo + c))) - f);
}

// —— sinh（第六刀之四）：fdlibm 5.3 e_sinh.c 改写（V8 的 ieee754.cc 同一份）。误差界：fdlibm 没写；按它的三段（expm1 / exp 各 < 1 ulp，再做一两次加乘）算 < 2 ulp，实测见施工记录。
const shuge = 1.0e307;
export function sinh(x: number): number {
  const jx = hi(x), ix = jx & 0x7fffffff;
  if (ix >= 0x7ff00000) return x + x;
  const h = jx < 0 ? -0.5 : 0.5;
  if (ix < 0x40360000) {   // |x| < 22
    if (ix < 0x3e300000) return x;   // |x| < 2^-28
    const t = expm1(Math.abs(x));
    if (ix < 0x3ff00000) return h * (2.0 * t - t * t / (t + 1));
    return h * (t + t / (t + 1));
  }
  if (ix < 0x40862e42) return h * exp(Math.abs(x));
  const lx = lo(x) >>> 0;
  if (ix < 0x408633ce || (ix === 0x408633ce && lx <= 0x8fb9f87d)) { const w = exp(0.5 * Math.abs(x)), t = h * w; return t * w; }
  return x * shuge;
}

// —— cosh（第六刀之四）：fdlibm 5.3 e_cosh.c 改写（V8 的 ieee754.cc 同一份）。误差界：fdlibm 没写；按三段算 < 2 ulp，实测见施工记录。
export function cosh(x: number): number {
  const ix = hi(x) & 0x7fffffff;
  if (ix >= 0x7ff00000) return x * x;
  if (ix < 0x3fd62e43) { const t = expm1(Math.abs(x)), w = 1 + t; if (ix < 0x3c800000) return w; return 1 + (t * t) / (w + w); }
  if (ix < 0x40360000) { const t = exp(Math.abs(x)); return 0.5 * t + 0.5 / t; }
  if (ix < 0x40862e42) return 0.5 * exp(Math.abs(x));
  const lx = lo(x) >>> 0;
  if (ix < 0x408633ce || (ix === 0x408633ce && lx <= 0x8fb9f87d)) { const w = exp(0.5 * Math.abs(x)), t = 0.5 * w; return t * w; }
  return huge * huge;
}

// —— tanh（第六刀之四）：fdlibm 5.3 s_tanh.c 改写；很小的那一支照 FreeBSD msun（V8 的 ieee754.cc 同一份）：|x| < 2^-28 交 x（fdlibm 是 |x| < 2^-55 交 x(1+x)）。
// 误差界：fdlibm 注明 < 2.5 ulp（tanh 只这样写）；实测见施工记录。
export function tanh(x: number): number {
  const jx = hi(x), ix = jx & 0x7fffffff;
  if (ix >= 0x7ff00000) return jx >= 0 ? 1 / x + 1 : 1 / x - 1;
  let z: number;
  if (ix < 0x40360000) {   // |x| < 22
    if (ix < 0x3e300000) return x;
    if (ix >= 0x3ff00000) { const t = expm1(2 * Math.abs(x)); z = 1 - 2 / (t + 2); }
    else { const t = expm1(-2 * Math.abs(x)); z = -t / (t + 2); }
  } else z = 1;
  return jx >= 0 ? z : -z;
}

// —— asinh（第六刀之四）：fdlibm 5.3 s_asinh.c 改写（V8 的 ieee754.cc 同一份）。误差界：fdlibm 没写；按 log / log1p < 1 ulp 再加一步算 < 2 ulp，实测见施工记录。
const ln2 = 6.93147180559945286227e-01;
export function asinh(x: number): number {
  const hx = hi(x), ix = hx & 0x7fffffff;
  if (ix >= 0x7ff00000) return x + x;
  if (ix < 0x3e300000) return x;   // |x| < 2^-28
  let w: number;
  if (ix > 0x41b00000) w = log(Math.abs(x)) + ln2;   // |x| > 2^28
  else if (ix > 0x40000000) { const t = Math.abs(x); w = log(2.0 * t + 1 / (Math.sqrt(x * x + 1) + t)); }
  else { const t = x * x; w = log1p(Math.abs(x) + t / (1 + Math.sqrt(1 + t))); }
  return hx > 0 ? w : -w;
}

// —— acosh（第六刀之四）：fdlibm 5.3 e_acosh.c 改写（V8 的 ieee754.cc 同一份）。误差界：fdlibm 没写；按 log / log1p < 1 ulp 再加一步算 < 2 ulp，实测见施工记录。
export function acosh(x: number): number {
  const hx = hi(x);
  if (hx < 0x3ff00000) return (x - x) / (x - x);   // x < 1
  if (hx >= 0x41b00000) { if (hx >= 0x7ff00000) return x + x; return log(x) + ln2; }   // x > 2^28
  if (((hx - 0x3ff00000) | lo(x)) === 0) return 0;   // acosh(1) = 0
  if (hx > 0x40000000) { const t = x * x; return log(2.0 * x - 1 / (x + Math.sqrt(t - 1))); }
  const t = x - 1;
  return log1p(t + Math.sqrt(2.0 * t + t * t));
}

// —— atanh（第六刀之四）：fdlibm 5.3 e_atanh.c 改写（V8 的 ieee754.cc 同一份）。误差界：fdlibm 没写；按 log1p < 1 ulp 再乘 0.5 算 < 2 ulp，实测见施工记录。
export function atanh(x: number): number {
  const hx = hi(x), lx = lo(x), ix = hx & 0x7fffffff;
  if ((ix | (lx !== 0 ? 1 : 0)) > 0x3ff00000) return (x - x) / (x - x);   // |x| > 1
  if (ix === 0x3ff00000) return x / 0;
  if (ix < 0x3e300000) return x;   // |x| < 2^-28
  x = fromHiLo(ix, lx);   // x ← |x|
  let t: number;
  if (ix < 0x3fe00000) { t = x + x; t = 0.5 * log1p(t + t * x / (1 - x)); }
  else t = 0.5 * log1p((x + x) / (1 - x));
  return hx >= 0 ? t : -t;
}

// —— pow（第六刀之四）：fdlibm 5.3 e_pow.c 改写。特殊输入照 Math.pow（施工单第 9 条），正好是 fdlibm 5.3 的规矩：
// 指数是 ±0 交 1（排在 NaN 前面）；指数是 NaN 交 NaN；(±1)^(±∞) 交 NaN。误差界：fdlibm 注明「近乎正确舍入」，整数的整数次方能表示时精确；按 < 1 ulp 算。
const bp = [1.0, 1.5], dp_h = [0.0, 5.84962487220764160156e-01], dp_l = [0.0, 1.35003920212974897128e-08],
  two53 = 9007199254740992.0, ptiny = 1.0e-300,
  L1 = 5.99999999999994648725e-01, L2 = 4.28571428578550184252e-01, L3 = 3.33333329818377432918e-01,
  L4 = 2.72728123808534006489e-01, L5 = 2.30660745775561754067e-01, L6 = 2.06975017800338417784e-01,
  lg2 = 6.93147180559945286227e-01, lg2_h = 6.93147182464599609375e-01, lg2_l = -1.90465429995776804525e-09,
  ovt = 8.0085662595372944372e-17, cp = 9.61796693925975554329e-01, cp_h = 9.61796700954437255859e-01, cp_l = -7.02846165095275826516e-09,
  ivln2 = 1.44269504088896338700e+00, ivln2_h = 1.44269502162933349609e+00, ivln2_l = 1.92596299112661746887e-08,
  twom54 = 5.55111512312578270212e-17;
/** 只给 pow 收尾用：z 是正的正规数、乘 2^n 之后落进次正规（或更小）。fdlibm s_scalbn.c 的那一支。 */
function scalbnDown(z: number, n: number): number {
  const hz = hi(z), k = ((hz & 0x7ff00000) >> 20) + n;
  if (k <= -54) return ptiny * ptiny;
  return fromHiLo((hz & 0x800fffff) | ((k + 54) << 20), lo(z)) * twom54;
}
export function pow(x: number, y: number): number {
  const hx = hi(x), lx = lo(x) >>> 0, hy = hi(y), ly = lo(y) >>> 0;
  let ix = hx & 0x7fffffff;
  const iy = hy & 0x7fffffff;
  if ((iy | ly) === 0) return 1;   // x^±0 = 1，x 是 NaN 也一样
  if (ix > 0x7ff00000 || (ix === 0x7ff00000 && lx !== 0) || iy > 0x7ff00000 || (iy === 0x7ff00000 && ly !== 0)) return x + y;   // NaN
  // yisint：0 = 不是整数，1 = 奇数，2 = 偶数（只在 x < 0 时要）
  let yisint = 0;
  if (hx < 0) {
    if (iy >= 0x43400000) yisint = 2;
    else if (iy >= 0x3ff00000) {
      const k = (iy >> 20) - 0x3ff;
      if (k > 20) { const j = ly >>> (52 - k); if (((j << (52 - k)) >>> 0) === ly) yisint = 2 - (j & 1); }
      else if (ly === 0) { const j = iy >> (20 - k); if ((j << (20 - k)) === iy) yisint = 2 - (j & 1); }
    }
  }
  if (ly === 0) {
    if (iy === 0x7ff00000) {   // y = ±∞
      if (((ix - 0x3ff00000) | lx) === 0) return y - y;   // (±1)^(±∞) = NaN
      if (ix >= 0x3ff00000) return hy >= 0 ? y : 0;
      return hy < 0 ? -y : 0;
    }
    if (iy === 0x3ff00000) return hy < 0 ? 1 / x : x;   // y = ±1
    if (hy === 0x40000000) return x * x;   // y = 2
    if (hy === 0x3fe00000 && hx >= 0) return Math.sqrt(x);   // y = 0.5，x ≥ +0
  }
  let ax = Math.abs(x);
  if (lx === 0 && (ix === 0x7ff00000 || ix === 0 || ix === 0x3ff00000)) {   // x = ±0、±∞、±1
    let z = ax;
    if (hy < 0) z = 1 / z;
    if (hx < 0) {
      if (((ix - 0x3ff00000) | yisint) === 0) z = (z - z) / (z - z);   // (-1)^非整数 = NaN
      else if (yisint === 1) z = -z;
    }
    return z;
  }
  let n = (hx >> 31) + 1;
  if ((n | yisint) === 0) return (x - x) / (x - x);   // 负数的非整数次方 = NaN
  let s = 1;
  if ((n | (yisint - 1)) === 0) s = -1;   // 负数的奇数次方
  let t1: number, t2: number;
  if (iy > 0x41e00000) {   // |y| > 2^31
    if (iy > 0x43f00000) {   // |y| > 2^64：一定上溢或下溢
      if (ix <= 0x3fefffff) return hy < 0 ? huge * huge : ptiny * ptiny;
      if (ix >= 0x3ff00000) return hy > 0 ? huge * huge : ptiny * ptiny;
    }
    if (ix < 0x3fefffff) return hy < 0 ? s * huge * huge : s * ptiny * ptiny;
    if (ix > 0x3ff00000) return hy > 0 ? s * huge * huge : s * ptiny * ptiny;
    // 剩下的是 |1 - x| ≤ 2^-20：fdlibm 在这里拿 24 位的 ivln2_h 乘 t（t 最多 33 位，乘积不精确，再被很大的 y 放大，第六刀之四查出最多差 349 ulp）。
    // 改成和别的 x 一样走下面主路的双字长 log2（统筹 11-21）；这一支只留上溢、下溢的判定。
  }
  {
    n = 0;
    if (ix < 0x00100000) { ax *= two53; n -= 53; ix = hi(ax); }
    n += (ix >> 20) - 0x3ff;
    const j = ix & 0x000fffff;
    let k: number;
    ix = j | 0x3ff00000;
    if (j <= 0x3988e) k = 0;
    else if (j < 0xbb67a) k = 1;
    else { k = 0; n += 1; ix -= 0x00100000; }
    ax = fromHiLo(ix, lo(ax));
    let u = ax - bp[k];
    let v = 1 / (ax + bp[k]);
    const ss = u * v, s_h = noLow(ss);
    let t_h = fromHiLo(((ix >> 1) | 0x20000000) + 0x00080000 + (k << 18), 0);
    let t_l = ax - (t_h - bp[k]);
    const s_l = v * ((u - s_h * t_h) - s_h * t_l);
    let s2 = ss * ss;
    let r = s2 * s2 * (L1 + s2 * (L2 + s2 * (L3 + s2 * (L4 + s2 * (L5 + s2 * L6)))));
    r += s_l * (s_h + ss);
    s2 = s_h * s_h;
    t_h = noLow(3.0 + s2 + r);
    t_l = r - ((t_h - 3.0) - s2);
    u = s_h * t_h;
    v = s_l * t_h + t_l * ss;
    const p_h = noLow(u + v), p_l = v - (p_h - u);
    const z_h = cp_h * p_h, z_l = cp_l * p_h + p_l * cp + dp_l[k];
    const t = n;
    t1 = noLow(((z_h + z_l) + dp_h[k]) + t);
    t2 = z_l - (((t1 - t) - dp_h[k]) - z_h);
  }
  // (y1 + y2)·(t1 + t2)
  const y1 = noLow(y);
  const p_l = (y - y1) * t1 + y * t2;
  let p_h = y1 * t1;
  let z = p_l + p_h;
  let j = hi(z);
  let i = lo(z);
  if (j >= 0x40900000) {   // z ≥ 1024
    if (((j - 0x40900000) | i) !== 0) return s * huge * huge;
    if (p_l + ovt > z - p_h) return s * huge * huge;
  } else if ((j & 0x7fffffff) >= 0x4090cc00) {   // z ≤ -1075
    if (((j - 0xc090cc00) | i) !== 0) return s * ptiny * ptiny;
    if (p_l <= z - p_h) return s * ptiny * ptiny;
  }
  // 2^(p_h + p_l)
  i = j & 0x7fffffff;
  let k = (i >> 20) - 0x3ff;
  n = 0;
  if (i > 0x3fe00000) {   // |z| > 0.5：n = [z + 0.5]
    n = j + (0x00100000 >> (k + 1));
    k = ((n & 0x7fffffff) >> 20) - 0x3ff;
    const t = fromHiLo(n & ~(0x000fffff >> k), 0);
    n = ((n & 0x000fffff) | 0x00100000) >> (20 - k);
    if (j < 0) n = -n;
    p_h -= t;
  }
  const t = noLow(p_l + p_h);
  const u = t * lg2_h, v = (p_l - (t - p_h)) * lg2 + t * lg2_l;
  z = u + v;
  const w = v - (z - u);
  const tt = z * z;
  const tq = z - tt * (P1 + tt * (P2 + tt * (P3 + tt * (P4 + tt * P5))));
  const r = (z * tq) / (tq - 2) - (w + z * w);
  z = 1 - (r - z);
  j = hi(z) + (n << 20);
  if ((j >> 20) <= 0) z = scalbnDown(z, n);
  else z = fromHiLo(j, lo(z));
  return s * z;
}
