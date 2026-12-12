// src/utilities/exact-math/vec3.ts —— 新的线用的向量和平面小函数（小刀「向量小函数接上数学小库」，施工单 ai-docs/20261121-big-knife-workorder.md 最后几节；user 1.724）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。照老内核 src/kernel/geom.ts 同名的那几样抄过来：名字不改、意思不改。老内核的那一份老程序清掉时删。
// 和老的只差一处：要开方的地方（len3、dist3、normalize3）从数学小库拿 hypot（./index.ts），不直接用引擎自带的 Math.hypot——
//   每台机器每一位都一样；最后一两位可以和老的不一样，这是要的。
// Math.abs / Math.round 照用：它们是精确的（每台机器结果一样），不是要从数学小库拿的那一类。
// Xform / applyPt / applyDir 照老的 src/scene/xform.ts 抄（也在这一份里，老程序清掉时一起删）。
// pointInRing 的跨越判定用精确的 orient2dD：从老内核 src/kernel/exact/predicates.ts 原样拷进来（浮点过滤 + BigInt 后备，Shewchuk），
//   只拿掉了快慢路径的计数器（量快慢用的，不改结果）。
import { hypot } from "./index.ts";

export interface Pt { readonly x: number; readonly y: number; }
export interface Pt3 { readonly x: number; readonly y: number; readonly z: number; }

/** 量化格的步长（米）= 1 µm。ptKey3 按它取键。 */
const Q = 1e-6;
/** 共面容差 τ 出厂值 = 10 µm（老内核同名常数照抄；user 2026-10-24「10um够就10um」）。 */
export const COPLANAR_TOL_DEFAULT = 10 * Q;

export function ptKey3(p: Pt3): string {
  return `${Math.round(p.x / Q)},${Math.round(p.y / Q)},${Math.round(p.z / Q)}`;
}
export function dist3(a: Pt3, b: Pt3): number { return hypot(a.x - b.x, a.y - b.y, a.z - b.z); }
export const sub3 = (a: Pt3, b: Pt3): Pt3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const add3 = (a: Pt3, b: Pt3): Pt3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const scale3 = (a: Pt3, s: number): Pt3 => ({ x: a.x * s, y: a.y * s, z: a.z * s });
export const dot3 = (a: Pt3, b: Pt3): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross3 = (a: Pt3, b: Pt3): Pt3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
export const len3 = (a: Pt3): number => hypot(a.x, a.y, a.z);
export function normalize3(a: Pt3): Pt3 {
  const l = len3(a);
  return l > 0 ? scale3(a, 1 / l) : a;
}

/** 平面：单位法向 n + 距离 d（n·p = d）。canonical：n 首个非微小分量为正。 */
export interface PlaneParams { readonly n: Pt3; readonly d: number; }

export function canonicalPlane(nRaw: Pt3, d: number): PlaneParams {
  let n = normalize3(nRaw), dd = d;
  const first = Math.abs(n.x) > 1e-9 ? n.x : Math.abs(n.y) > 1e-9 ? n.y : n.z;
  if (first < 0) { n = scale3(n, -1); dd = -dd; }
  return { n, d: dd };
}

export function distToPlane(p: Pt3, pl: PlaneParams): number {
  return Math.abs(dot3(p, pl.n) - pl.d);
}

/** 确定性正交基：同一 canonical 平面每次算出同一 (u,v)。 */
export function planeBasis(pl: PlaneParams): { u: Pt3; v: Pt3 } {
  const n = pl.n;
  // 选与 n 最不平行的坐标轴起基
  const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
  const seed: Pt3 = ax <= ay && ax <= az ? { x: 1, y: 0, z: 0 } : ay <= az ? { x: 0, y: 1, z: 0 } : { x: 0, y: 0, z: 1 };
  const u = normalize3(cross3(n, seed));
  const v = cross3(n, u); // 已单位（n⊥u 且均单位）
  return { u, v };
}

/** 点在环内（奇偶规则；跨越判定用精确 orient2dD——边界上未定义，调用方自己保证离边界有距离）。 */
export function pointInRing(p: Pt, ring: readonly Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if (a.y > p.y !== b.y > p.y) {
      // 边 j→i 跨过 p 的水平线：p 在边的左侧（向上走时）⇔ 射线向右命中。orient2dD(a, b, p) > 0 = p 在 a→b 左边
      const o = orient2dD(a, b, p);
      if (b.y > a.y ? o > 0 : o < 0) inside = !inside;
    }
  }
  return inside;
}

// ── 精确的 2D 定向（老内核 src/kernel/exact/predicates.ts 原样拷；orient2dD 对外开放，新的线切三角的翻边也用它——2026-11-28 Claude Fable 5.2） ──
const EPS = 2 ** -53;
const CCW_ERR_A = (3 + 16 * EPS) * EPS;        // Shewchuk orient2d 过滤界
const sgnBig = (v: bigint): -1 | 0 | 1 => (v > 0n ? 1 : v < 0n ? -1 : 0);
const sgn = (v: number): -1 | 0 | 1 => (v > 0 ? 1 : v < 0 ? -1 : 0);
const F64 = new Float64Array(1), U32 = new Uint32Array(F64.buffer);
const LITTLE = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;
/** double → (尾数整数 M, 指数 E)，x = M · 2^E 精确；0 → (0, 0)。 */
function decompose(x: number): { m: bigint; e: number } {
  if (x === 0) return { m: 0n, e: 0 };
  F64[0] = x;
  const hi = U32[LITTLE ? 1 : 0], lo = U32[LITTLE ? 0 : 1];
  const sign = hi >>> 31 ? -1n : 1n;
  const exp = (hi >>> 20) & 0x7ff;
  const mantHi = hi & 0xfffff;
  let m = (BigInt(mantHi) << 32n) | BigInt(lo);
  let e: number;
  if (exp === 0) e = -1074;                       // 次正规
  else { m |= 1n << 52n; e = exp - 1075; }
  return { m: sign * m, e };
}
/** 一组 double 放大到同一个 2 的幂上，变成精确的整数。 */
function scaledInts(vals: number[]): bigint[] {
  const parts = vals.map(decompose);
  let emin = Infinity; for (const q of parts) if (q.m !== 0n && q.e < emin) emin = q.e;
  if (!Number.isFinite(emin)) return parts.map(() => 0n);
  return parts.map((q) => (q.m === 0n ? 0n : q.m << BigInt(q.e - emin)));
}
/** 2D 定向（任意 double 输入）：c 在有向线 a→b 的左边 +1、右边 −1、共线 0。 */
export function orient2dD(a: Pt, b: Pt, c: Pt): -1 | 0 | 1 {
  const detleft = (a.x - c.x) * (b.y - c.y), detright = (a.y - c.y) * (b.x - c.x);
  const det = detleft - detright;
  let detsum: number;
  if (detleft > 0) { if (detright <= 0) return sgn(det); detsum = detleft + detright; }
  else if (detleft < 0) { if (detright >= 0) return sgn(det); detsum = -detleft - detright; }
  else if (detright !== 0) return sgn(det);   // detleft 恰为 0（或下溢成 0）而 detright 正常：符号由 detright 决定，可靠
  else {
    // 两个乘积都是 0：没有下溢时 = 某个因子恰为 0 = 真共线；因子都非零却乘出 0 = 下溢 → 精确算
    const acx = a.x - c.x, bcy = b.y - c.y, acy = a.y - c.y, bcx = b.x - c.x;
    if ((acx === 0 || bcy === 0) && (acy === 0 || bcx === 0)) return 0;
    detsum = -1;
  }
  if (detsum >= 0 && Math.abs(det) >= CCW_ERR_A * detsum) return sgn(det);
  const [ax, ay, bx, by, cx, cy] = scaledInts([a.x, a.y, b.x, b.y, c.x, c.y]);
  return sgnBig((ax - cx) * (by - cy) - (ay - cy) * (bx - cx));
}

// ── 仿射变换（老的 src/scene/xform.ts 同名三样照抄：3×4，行主序 [r00 r01 r02 tx, r10 r11 r12 ty, r20 r21 r22 tz]） ──
export type Xform = readonly [number, number, number, number, number, number, number, number, number, number, number, number];
export const applyPt = (m: Xform, p: Pt3): Pt3 => ({
  x: m[0] * p.x + m[1] * p.y + m[2] * p.z + m[3],
  y: m[4] * p.x + m[5] * p.y + m[6] * p.z + m[7],
  z: m[8] * p.x + m[9] * p.y + m[10] * p.z + m[11],
});
export const applyDir = (m: Xform, d: Pt3): Pt3 => ({
  x: m[0] * d.x + m[1] * d.y + m[2] * d.z,
  y: m[4] * d.x + m[5] * d.y + m[6] * d.z,
  z: m[8] * d.x + m[9] * d.y + m[10] * d.z,
});
/** 3×4 仿射变换的逆；不可逆（线性那一块的行列式是 0）= null。（2026-12-11 Claude Opus 5.5：transform.ts、hierarchy-items.ts、create.ts、selection-marks 各抄过一份，新写的用这一份。） */
export function invertXform(m: ArrayLike<number>): Xform | null {
  const [a, b, c, tx, d, e, f, ty, g, h, i, tz] = Array.from(m);
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
  if (!det || !Number.isFinite(det)) return null;
  const r = [A, -(b * i - c * h), b * f - c * e, B, a * i - c * g, -(a * f - c * d), C, -(a * h - b * g), a * e - b * d].map((x) => x / det);
  return [r[0], r[1], r[2], -(r[0] * tx + r[1] * ty + r[2] * tz), r[3], r[4], r[5], -(r[3] * tx + r[4] * ty + r[5] * tz), r[6], r[7], r[8], -(r[6] * tx + r[7] * ty + r[8] * tz)];
}
/** 线性那一块是不是「旋转 × 等比缩放」（可以带镜像）：交回 { s = 缩放倍数, det 的正负 }；不是（不等比、带切变）= null。 */
export function conformalOf(m: ArrayLike<number>): { readonly s: number; readonly sign: 1 | -1 } | null {
  const cx = { x: m[0], y: m[4], z: m[8] }, cy = { x: m[1], y: m[5], z: m[9] }, cz = { x: m[2], y: m[6], z: m[10] };
  const sx = dot3(cx, cx), sy = dot3(cy, cy), sz = dot3(cz, cz), tol = 1e-9 * Math.max(sx, sy, sz);
  if (Math.abs(sx - sy) > tol || Math.abs(sx - sz) > tol || Math.abs(dot3(cx, cy)) > tol || Math.abs(dot3(cx, cz)) > tol || Math.abs(dot3(cy, cz)) > tol) return null;
  return { s: Math.sqrt(sx), sign: dot3(cx, cross3(cy, cz)) < 0 ? -1 : 1 };
}

// rayPlane / closestOnAxis：上岸表第 101 件从 src/view/camera.ts 原样搬来（纯数学，吸附和相机都用；吸附不 import 相机目录）。moved 2026-11-29 by Claude Opus 5.5
/** 射线∩平面（n·p=d）；近平行 → null。 */
export function rayPlane(origin: Pt3, dir: Pt3, n: Pt3, d: number): Pt3 | null {
  const denom = dot3(n, dir);
  if (Math.abs(denom) < 1e-9) return null;
  const t = (d - dot3(n, origin)) / denom;
  return add3(origin, scale3(dir, t));
}

/** 过 anchor 沿 axisDir 的直线上，最接近射线 (r0,rd) 的点（两线公垂）；近平行 → null。 */
export function closestOnAxis(anchor: Pt3, axisDir: Pt3, r0: Pt3, rd: Pt3): Pt3 | null {
  const b = dot3(axisDir, rd);
  const denom = 1 - b * b;
  if (Math.abs(denom) < 1e-9) return null;
  const w = sub3(r0, anchor);
  const t = (dot3(w, axisDir) - b * dot3(w, rd)) / denom;
  return add3(anchor, scale3(axisDir, t));
}
