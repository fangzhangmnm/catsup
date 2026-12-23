// 数学小库里格点整数的那几样（BRep 工单第 28 刀）：距离和 r 比、有理数比较、平面的整数正交基、搬来的定向判定，都含 ±L（2^52）附近。
// created 2026-12-23 by Claude Code
import { describe, it, eq, assert } from "./runner.mjs";
import { comparePointSegment, compareSegments } from "../src/utilities/exact-math/distance.ts";
import type { IPt3 } from "../src/utilities/exact-math/lattice.ts";
import { crossGrid, dotGrid, planeGridBasis, type GridVector } from "../src/utilities/exact-math/plane-basis.ts";
import { cmpRational, intersectParam, orient2d, orient3d } from "../src/utilities/exact-math/predicates.ts";
import { pointNearSegment, segSeg3Exact } from "../src/utilities/exact-math/predicates3d.ts";
import { seededRandom } from "../src/utilities/exact-math/random.ts";

const L = 2 ** 52, R = 20;
const P = (x: number, y: number, z: number): IPt3 => ({ x, y, z });
const show = (...p: unknown[]): string => JSON.stringify(p);

// ── 对照：照「最近点」的做法用有理数算（Ericson 的线段最近点），和实现走的不是一条路 ──
type Q = readonly [bigint, bigint];   // 分母 > 0
const q = (n: bigint, d = 1n): Q => (d < 0n ? [-n, -d] : [n, d]);
const add = (a: Q, b: Q): Q => [a[0] * b[1] + b[0] * a[1], a[1] * b[1]];
const mul = (a: Q, b: Q): Q => [a[0] * b[0], a[1] * b[1]];
const neg = (a: Q): Q => [-a[0], a[1]];
const div = (a: Q, b: Q): Q => q(a[0] * b[1], a[1] * b[0]);
const clamp = (a: Q): Q => (a[0] < 0n ? q(0n) : a[0] > a[1] ? q(1n) : a);
const V = (p: IPt3): bigint[] => [BigInt(p.x), BigInt(p.y), BigInt(p.z)];
const minus = (a: bigint[], b: bigint[]): bigint[] => a.map((x, i) => x - b[i]);
const dot = (a: bigint[], b: bigint[]): bigint => a.reduce((s, x, i) => s + x * b[i], 0n);
function sign(dist2: Q, r: number): number { const d = dist2[0] - BigInt(r) * BigInt(r) * dist2[1]; return d > 0n ? 1 : d < 0n ? -1 : 0; }
/** |r0 + s·d1 − t·d2|² 在 s、t ∈ [0,1] 上的最小值。 */
function nearest2(a1: IPt3, a2: IPt3, b1: IPt3, b2: IPt3): Q {
  const d1 = minus(V(a2), V(a1)), d2 = minus(V(b2), V(b1)), r0 = minus(V(a1), V(b1));
  const a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r0), c = dot(d1, r0), b = dot(d1, d2), den = a * e - b * b;
  let s = q(0n), t = q(0n);
  if (a === 0n && e !== 0n) t = clamp(q(f, e));
  else if (a !== 0n && e === 0n) s = clamp(q(-c, a));
  else if (a !== 0n) {
    s = den === 0n ? q(0n) : clamp(q(b * f - c * e, den));
    t = div(add(mul(q(b), s), q(f)), q(e));
    if (t[0] < 0n) { t = q(0n); s = clamp(q(-c, a)); } else if (t[0] > t[1]) { t = q(1n); s = clamp(q(b - c, a)); }
  }
  let sum = q(0n);
  for (let i = 0; i < 3; i++) { const x = add(add(q(r0[i]), mul(s, q(d1[i]))), neg(mul(t, q(d2[i])))); sum = add(sum, mul(x, x)); }
  return sum;
}

/** 数这一段里叫了几次 BigInt：0 = 全走浮点的路。 */
function bigCalls(fn: () => void): number {
  const G = globalThis as unknown as { BigInt: unknown }, real = BigInt;
  let n = 0;
  G.BigInt = (v: number) => { n++; return real(v); };
  try { fn(); } finally { G.BigInt = real; }
  return n;
}

const rnd = seededRandom(28);
const int = (m: number): number => Math.floor((rnd() * 2 - 1) * m);
const inside = (p: IPt3): boolean => Math.abs(p.x) <= L && Math.abs(p.y) <= L && Math.abs(p.z) <= L;
const jitter = (p: IPt3, m: number): IPt3 => P(p.x + int(m + 1), p.y + int(m + 1), p.z + int(m + 1));
const between = (a: IPt3, b: IPt3, t: number): IPt3 => P(Math.round(a.x + (b.x - a.x) * t), Math.round(a.y + (b.y - a.y) * t), Math.round(a.z + (b.z - a.z) * t));
/** 几何的大小（格）：几格、一堵墙、几公里、整个范围。 */
const SIZES = [6, 60, 4e6, 5e9, L];
/** 几何放在哪：原点、±L 的角上。 */
const at = (size: number, k: number): IPt3 => { const o = size === L ? 0 : L - 2 * size - 100; return [P(0, 0, 0), P(o, o, o), P(-o, o, -o), P(o, -o, 0)][k % 4]; };
const place = (o: IPt3, size: number): IPt3 => P(o.x + int(size), o.y + int(size), o.z + int(size));

describe("exact-math：距离和 r 比", () => {
  it("手算的：正好 r、差一格、垂足在外、退化成点、平行、共线、相交", () => {
    for (const o of [P(0, 0, 0), P(L - 200, L - 200, L - 200), P(-L + 200, -L + 200, L - 200)]) {
      const T = (x: number, y: number, z: number): IPt3 => P(o.x + x, o.y + y, o.z + z);
      const a = T(0, 0, 0), b = T(100, 0, 0);
      eq(comparePointSegment(T(50, 12, 16), a, b, R), 0, "垂直方向 (12,16) = 20");
      eq(comparePointSegment(T(50, 12, 15), a, b, R), -1); eq(comparePointSegment(T(50, 12, 17), a, b, R), 1);
      eq(comparePointSegment(T(-12, 16, 0), a, b, R), 0, "最近的是端点"); eq(comparePointSegment(T(112, 0, 16), a, b, R), 0); eq(comparePointSegment(T(113, 0, 16), a, b, R), 1);
      eq(comparePointSegment(T(12, 16, 0), a, a, R), 0, "线段是一个点"); eq(comparePointSegment(T(50, 0, 0), a, b, 0), 0, "r = 0，点在线上");
      eq(compareSegments(a, b, T(50, -50, 20), T(50, 50, 20), R), 0, "十字交叉，隔 20"); eq(compareSegments(a, b, T(50, -50, 21), T(50, 50, 21), R), 1); eq(compareSegments(a, b, T(50, -50, 19), T(50, 50, 19), R), -1);
      eq(compareSegments(a, b, T(50, -50, 0), T(50, 50, 0), 0), 0, "真的相交，距离 0");
      eq(compareSegments(a, b, T(20, 12, 16), T(80, 12, 16), R), 0, "平行"); eq(compareSegments(a, b, T(120, 0, 0), T(190, 0, 0), R), 0, "共线，断开 20"); eq(compareSegments(a, b, T(121, 0, 0), T(190, 0, 0), R), 1); eq(compareSegments(a, b, T(50, 0, 0), T(190, 0, 0), R), -1, "共线重叠");
      eq(compareSegments(a, a, T(12, 16, 0), T(12, 16, 0), R), 0, "两个点"); eq(compareSegments(a, b, T(50, 0, 20), T(50, 0, 20), R), 0, "一段一点");
    }
  });
  it("随机：各种大小、原点和 ±L 的角上、专挑贴着 r 的，和有理数算的最近点逐个一样；换次序不变", () => {
    const seen = new Map<string, number>();
    const count = (k: string): void => { seen.set(k, (seen.get(k) ?? 0) + 1); };
    for (let i = 0; i < 24000; i++) {
      const size = SIZES[i % SIZES.length], o = at(size, i >> 3), a = place(o, size), kind = i % 7;
      const along = kind === 4 ? P(a.x + int(size), a.y, a.z) : null;   // 沿 x 轴的一段：垂直方向 (12, 16) 正好是 20
      const b = kind === 0 ? a : along ?? place(o, size), near = between(a, b, rnd() * 1.4 - 0.2);
      const r = i % 11 === 0 ? 0 : R;
      const p = kind === 1 ? place(o, size) : jitter(near, r);
      if (inside(p)) {
        const got = comparePointSegment(p, a, b, r);
        eq(got, sign(nearest2(p, p, a, b), r), `点到段 ${show(p, a, b, r)}`);
        eq(comparePointSegment(p, b, a, r), got, "段反过来"); eq(pointNearSegment(p, a, b, r), got <= 0); count(`p${got}`);
      }
      // 第二段：穿过第一段附近、和它平行、随便一段
      const d = P(b.x - a.x, b.y - a.y, b.z - a.z), c = along ? P(near.x, near.y + 12, near.z + 16) : jitter(near, 16);
      const e = along ? (i % 2 ? P(c.x + int(size), c.y, c.z) : P(c.x + int(9), c.y + 16, c.z - 12)) : kind === 2 ? P(c.x + d.x, c.y + d.y, c.z + d.z) : place(o, size), f = kind === 3 || kind === 4 ? P(2 * c.x - e.x, 2 * c.y - e.y, 2 * c.z - e.z) : c;
      if (inside(e) && inside(f)) {
        const got = compareSegments(a, b, e, f, r);
        eq(got, sign(nearest2(a, b, e, f), r), `段到段 ${show(a, b, e, f, r)}`);
        eq(compareSegments(f, e, b, a, r), got, "两段对调、各自反过来"); count(`s${got}`);
      }
    }
    for (const k of ["p-1", "p0", "p1", "s-1", "s0", "s1"]) assert((seen.get(k) ?? 0) > 20, `${k} 只碰到 ${seen.get(k) ?? 0} 次`);
  });
  it("两条路都走到：房子大小、哪怕放在 ±L 边上也不叫 BigInt；很长又贴着 r 的退到 BigInt", () => {
    const o = L - 1e7, T = (x: number, y: number, z: number): IPt3 => P(o + x, o + y, -o + z);
    eq(bigCalls(() => {
      for (let i = 0; i < 300; i++) {
        const a = T(int(5e6), int(5e6), int(5e6)), b = T(int(5e6), int(5e6), int(5e6)), c = between(a, b, rnd());
        comparePointSegment(P(c.x, c.y, c.z + 40), a, b, R); compareSegments(a, b, jitter(c, 10), T(int(5e6), int(5e6), int(5e6)), R);
      }
      comparePointSegment(T(50, 12, 16), T(0, 0, 0), T(3e6, 0, 0), R); compareSegments(T(0, 0, 0), T(3e6, 0, 0), T(0, 0, 20), T(3e6, 0, 20), R);
    }), 0);
    // 斜的长段，点沿垂直方向挪开正好 (12, 16) 那样长：|(−4,3,0)·4| = 20
    const a = P(-3e14, -4e14, 7), b = P(3e14, 4e14, 7);
    let got = 9;
    assert(bigCalls(() => { got = comparePointSegment(P(-16, 12, 7), a, b, R); }) > 0, "没退到 BigInt"); eq(got, 0);
    eq(comparePointSegment(P(-16, 13, 7), a, b, R), 1); eq(comparePointSegment(P(-15, 12, 7), a, b, R), -1);
  });
});

describe("exact-math：±L 附近的定向、相交、有理数", () => {
  it("orient2d / orient3d：平移到 ±L 的角上符号不变，整个范围的大三角形和 BigInt 一样", () => {
    for (let i = 0; i < 6000; i++) {
      const size = SIZES[i % SIZES.length], o = at(size, i >> 2), a = place(o, size), b = place(o, size), c = i % 2 ? place(o, size) : jitter(between(a, b, rnd()), 1);
      const d = i % 2 ? place(o, size) : jitter(between(a, c, rnd()), 1);
      if (!inside(c) || !inside(d)) continue;
      const [A, B, C, D] = [a, b, c, d].map(V), s = (v: bigint): number => (v > 0n ? 1 : v < 0n ? -1 : 0);
      const ab = minus(B, A), ac = minus(C, A), ad = minus(D, A);
      eq(orient2d(a, b, c), s(ab[0] * ac[1] - ab[1] * ac[0]), show(a, b, c));
      eq(orient3d(a, b, c, d), -s(dot([...crossGrid(ab as unknown as GridVector, ac as unknown as GridVector)], ad)) || 0, `法向的负侧是 +1 ${show(a, b, c, d)}`);
    }
  });
  it("segSeg3Exact：交点在 ±L 的角上和在原点一样", () => {
    for (const o of [P(0, 0, 0), P(L - 200, -L + 200, L - 200)]) {
      const T = (x: number, y: number, z: number): IPt3 => P(o.x + x, o.y + y, o.z + z);
      eq(show(segSeg3Exact(T(0, 0, 0), T(100, 100, 0), T(0, 100, 0), T(100, 0, 0), R)), show({ kind: "cross", points: [T(50, 50, 0)] }));
      eq(segSeg3Exact(T(0, 0, 0), T(100, 100, 0), T(0, 100, 21), T(100, 0, 21), R).kind, "none");
    }
  });
  it("cmpRational：双精度分不开的两个参数也排得出先后；没约分的同一个数相等", () => {
    const n = BigInt(L);
    eq(cmpRational({ num: n, den: n + 1n }, { num: n - 1n, den: n }), 1); eq(Number(n * n) / Number((n + 1n) * n), Number((n - 1n) * (n + 1n)) / Number(n * (n + 1n)), "双精度里一样大");
    eq(cmpRational({ num: 2n, den: 6n }, { num: 1n, den: 3n }), 0); eq(cmpRational({ num: -1n, den: 2n }, { num: -1n, den: 3n }), -1);
    // 一条整个范围那么长的边上，相邻一格的两个切点
    const a = P(-L, 0, 0), b = P(L, 0, 0), t = (x: number) => intersectParam(a, b, P(x, -5, 0), P(x, 5, 0))!;
    eq(cmpRational(t(L - 2), t(L - 1)), -1); eq(cmpRational(t(7), t(7)), 0);
  });
});

describe("exact-math：平面里的整数正交基", () => {
  it("互相垂直、右手、都约到最简；±L 上的平面和原点的一样；三点共线交 null", () => {
    const gcd = (a: bigint, b: bigint): bigint => (b ? gcd(b, a % b) : a < 0n ? -a : a);
    for (let i = 0; i < 800; i++) {
      const size = SIZES[i % 4], pts = Array.from({ length: 9 }, () => int(size)), o = at(size, i);
      const basis = planeGridBasis([0, 0, ...pts], 2), moved = planeGridBasis(pts.map((x, k) => x + [o.x, o.y, o.z][k % 3]), 0);
      eq(String(moved && [moved.n, moved.u, moved.v]), String(basis && [basis.n, basis.u, basis.v]), "平移不变");
      if (!basis) continue;
      const { n, u, v } = basis;
      eq(dotGrid(n, u), 0n); eq(dotGrid(n, v), 0n); eq(dotGrid(u, v), 0n);
      assert(dotGrid(crossGrid(u, v), n) > 0n, "右手");
      for (const w of [n, u, v]) eq(gcd(gcd(w[0], w[1]), w[2]), 1n, "最简");
    }
    eq(planeGridBasis([0, 0, 0, 1, 2, 3, 2, 4, 6], 0), null);
  });
  it("定义页 N15 的反例：离 2x + 2y + 3z = 0 都不到 τ 的两个点，丢掉 z 会重合，投影到基上分得开", () => {
    const { u, v } = planeGridBasis([0, 0, 0, 3, 0, -2, 0, 3, -2], 0)!, d: GridVector = [0n, 0n, 24n];
    assert(dotGrid(d, u) !== 0n || dotGrid(d, v) !== 0n);
  });
});
