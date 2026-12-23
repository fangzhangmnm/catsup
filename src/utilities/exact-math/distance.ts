// src/utilities/exact-math/distance.ts —— 格点整数的距离和一个阈值 r 比大小，精确（BRep 工单第 28 刀）。created 2026-12-23 by Claude Code
// 交的是「距离 − r」的符号：−1 近于 r，0 正好 r，+1 远于 r。定义页 D3 第 2 条「距离大于 r」= 交 +1。r 是非负的整数格数。
// 只用坐标的差（|坐标| ≤ 2^52 时差是精确的），所以离原点多远不影响结果（定义页 N22）。
// 两条路：先用 float64 算，每一步带着误差的上界；判不出符号（undefined）再用 BigInt 从头算一遍。
//   整数的乘积、和都不超过 2^53 时 float64 没有舍入，误差是 0，「正好等于」也判得出来。
import type { IPt3 } from "./lattice.ts";

type Sign = -1 | 0 | 1;
/** 带误差的数：真值在 [v − e, v + e] 里。 */
interface Near { readonly v: number; readonly e: number; }
type NearV = readonly [Near, Near, Near];
type Vec = readonly [number, number, number];
type BigV = readonly [bigint, bigint, bigint];

// ── 浮点的路 ──

/** 几个整数项相加减的舍入：每一项和部分和都不超过 abs。没超过 2^53 就没有舍入；超过了，六步以内的运算 ≤ 8 × 2^-53 × abs。 */
const rounding = (abs: number): number => (abs < 9007199254740992 ? 0 : abs * 8.881784197001252e-16);
const sub = (p: IPt3, q: IPt3): Vec => [p.x - q.x, p.y - q.y, p.z - q.z];
/** 整数向量的点积。 */
function dot(a: Vec, b: Vec): Near {
  const x = a[0] * b[0], y = a[1] * b[1], z = a[2] * b[2];
  return { v: x + y + z, e: rounding(Math.abs(x) + Math.abs(y) + Math.abs(z)) };
}
const det2 = (a: number, b: number, c: number, d: number): Near => {
  const p = a * d, q = b * c;
  return { v: p - q, e: rounding(Math.abs(p) + Math.abs(q)) };
};
const cross = (a: Vec, b: Vec): NearV => [det2(a[1], a[2], b[1], b[2]), det2(a[2], a[0], b[2], b[0]), det2(a[0], a[1], b[0], b[1])];
/** 带误差的向量的点积。误差那一项自己的舍入由 2 倍盖住。 */
function dotNear(a: NearV, b: NearV): Near {
  let v = 0, abs = 0, e = 0;
  for (let i = 0; i < 3; i++) {
    const p = a[i].v * b[i].v;
    v += p; abs += Math.abs(p);
    e += Math.abs(a[i].v) * b[i].e + Math.abs(b[i].v) * a[i].e + a[i].e * b[i].e;
  }
  return { v, e: 2 * e + rounding(abs) };
}
const exactly = (a: Vec): NearV => [{ v: a[0], e: 0 }, { v: a[1], e: 0 }, { v: a[2], e: 0 }];
/** a − b 的符号；误差盖住了差 = undefined。 */
function compare(a: Near, b: Near): Sign | undefined {
  const d = a.v - b.v, e = 2 * (a.e + b.e + rounding(Math.abs(a.v) + Math.abs(b.v)));
  return d > e ? 1 : d < -e ? -1 : e === 0 ? 0 : undefined;
}
const ZERO: Near = { v: 0, e: 0 };
/** 两个非负数的积。 */
const times = (a: Near, b: Near): Near => ({ v: a.v * b.v, e: 2 * (a.v * b.e + b.v * a.e + a.e * b.e) + rounding(a.v * b.v) });
const square = (r: number): Near => ({ v: r * r, e: rounding(r * r) });

function pointSegmentFast(p: IPt3, a: IPt3, b: IPt3, r: number): Sign | undefined {
  const d = sub(b, a), w = sub(p, a), rr = square(r);
  const fromA = compare(dot(w, d), ZERO);
  if (fromA === undefined) return undefined;
  if (fromA <= 0) return compare(dot(w, w), rr);
  const u = sub(p, b), fromB = compare(dot(u, d), ZERO);
  if (fromB === undefined) return undefined;
  if (fromB >= 0) return compare(dot(u, u), rr);
  // 垂足在段的内部：|w × d|² 和 r²|d|² 比
  const c = cross(w, d);
  return compare(dotNear(c, c), times(rr, dot(d, d)));
}

/** 垂足都在段上时交两条直线的距离的比较；有一个在段外（或者平行）= "ends"，最近的一处一定有一头是端点。 */
function linesFast(a1: IPt3, a2: IPt3, b1: IPt3, b2: IPt3, r: number): Sign | "ends" | undefined {
  const d1 = sub(a2, a1), d2 = sub(b2, b1), n = cross(d1, d2);
  if (n.every((x) => x.v === 0 && x.e === 0)) return "ends";
  // A 上的参数 s = ((b1 − a1) × d2)·n / n²，1 − s 换成从 a2 量；B 上的 t 同样。四个符号都对 = 两个垂足都在段上。
  let unsure = false;
  for (const [from, to, d, side] of [[a1, b1, d2, 1], [a2, b1, d2, -1], [a1, b1, d1, 1], [a1, b2, d1, -1]] as const) {
    const s = compare(dotNear(cross(sub(to, from), d), n), ZERO);
    if (s === undefined) unsure = true;
    else if (s * side < 0) return "ends";
  }
  if (unsure) return undefined;
  const g = dotNear(exactly(sub(b1, a1)), n), h: Near = { v: Math.abs(g.v), e: g.e };
  return compare(times(h, h), times(square(r), dotNear(n, n)));
}

// ── BigInt 的路 ──

const big = (v: Vec): BigV => [BigInt(v[0]), BigInt(v[1]), BigInt(v[2])];
const dotB = (a: BigV, b: BigV): bigint => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crossB = (a: BigV, b: BigV): BigV => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const signB = (v: bigint): Sign => (v > 0n ? 1 : v < 0n ? -1 : 0);

function pointSegmentBig(p: IPt3, a: IPt3, b: IPt3, r: number): Sign {
  const d = big(sub(b, a)), w = big(sub(p, a)), rr = BigInt(r) * BigInt(r);
  if (dotB(w, d) <= 0n) return signB(dotB(w, w) - rr);
  const u = big(sub(p, b));
  if (dotB(u, d) >= 0n) return signB(dotB(u, u) - rr);
  const c = crossB(w, d);
  return signB(dotB(c, c) - rr * dotB(d, d));
}

function linesBig(a1: IPt3, a2: IPt3, b1: IPt3, b2: IPt3, r: number): Sign | "ends" {
  const d1 = big(sub(a2, a1)), d2 = big(sub(b2, b1)), n = crossB(d1, d2), nn = dotB(n, n);
  if (nn === 0n) return "ends";
  const w = big(sub(b1, a1)), s = dotB(crossB(w, d2), n), t = dotB(crossB(w, d1), n);
  if (s < 0n || s > nn || t < 0n || t > nn) return "ends";
  const g = dotB(w, n);
  return signB(g * g - BigInt(r) * BigInt(r) * nn);
}

// ── 口 ──

/** 点 p 到闭线段 [a, b] 的距离和 r 比。a = b 当一个点。 */
export function comparePointSegment(p: IPt3, a: IPt3, b: IPt3, r: number): -1 | 0 | 1 {
  if (Math.max(a.x, b.x) + r < p.x || Math.min(a.x, b.x) - r > p.x || Math.max(a.y, b.y) + r < p.y || Math.min(a.y, b.y) - r > p.y || Math.max(a.z, b.z) + r < p.z || Math.min(a.z, b.z) - r > p.z) return 1;
  return pointSegmentFast(p, a, b, r) ?? pointSegmentBig(p, a, b, r);
}

/** 闭线段 [a1, a2] 到闭线段 [b1, b2] 的最近距离和 r 比。平行、共线、相交、退化成点的都算。 */
export function compareSegments(a1: IPt3, a2: IPt3, b1: IPt3, b2: IPt3, r: number): -1 | 0 | 1 {
  if (Math.max(a1.x, a2.x) + r < Math.min(b1.x, b2.x) || Math.max(b1.x, b2.x) + r < Math.min(a1.x, a2.x) ||
    Math.max(a1.y, a2.y) + r < Math.min(b1.y, b2.y) || Math.max(b1.y, b2.y) + r < Math.min(a1.y, a2.y) ||
    Math.max(a1.z, a2.z) + r < Math.min(b1.z, b2.z) || Math.max(b1.z, b2.z) + r < Math.min(a1.z, a2.z)) return 1;
  const lines = linesFast(a1, a2, b1, b2, r) ?? linesBig(a1, a2, b1, b2, r);
  if (lines !== "ends") return lines;
  let nearest = comparePointSegment(a1, b1, b2, r);
  if (nearest >= 0) nearest = Math.min(nearest, comparePointSegment(a2, b1, b2, r)) as Sign;
  if (nearest >= 0) nearest = Math.min(nearest, comparePointSegment(b1, a1, a2, r)) as Sign;
  if (nearest >= 0) nearest = Math.min(nearest, comparePointSegment(b2, a1, a2, r)) as Sign;
  return nearest;
}
