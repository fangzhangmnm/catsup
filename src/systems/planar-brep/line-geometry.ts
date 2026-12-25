// GPT-6（小版本、变体未知）· Codex · 2026-12-25 · BRep 第 35 刀。
// 点边结算里的精确参数和落格。所有乘法用坐标之差，格数只在最后一次加回。
import { PLANAR_BREP_GRID } from "../../document-model/geometry-type/index.ts";
import { comparePointSegment } from "../../utilities/exact-math/distance.ts";
import { crossGrid as cross, dotGrid as dot, type GridVector } from "../../utilities/exact-math/plane-basis.ts";
import { CommandCanceled } from "../api/index.ts";
import type { Grid, Plane, Segment } from "./base.ts";
import type { Fraction, RationalPoint } from "./settle-types.ts";

export const { snapRadius: R, planeTolerance: T, coordinateLimit: L } = PLANAR_BREP_GRID;
const square = (x: bigint): bigint => x * x;
export const RR = square(BigInt(R));
const delta = (a: Grid, b: Grid): GridVector => [BigInt(a[0] - b[0]), BigInt(a[1] - b[1]), BigInt(a[2] - b[2])];
export const squared = (a: Grid, b: Grid): bigint => { const v = delta(a, b); return dot(v, v); };
export const compare = (a: Grid, b: Grid): number => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
const xyz = ([x, y, z]: Grid) => ({ x, y, z });
export const near = (p: Grid, [a, b]: Segment): boolean => comparePointSegment(xyz(p), xyz(a), xyz(b), R) <= 0;

export function fraction(n: bigint, d: bigint): Fraction {
  if (!d) throw new CommandCanceled({ code: "invalid_fraction", why: "分母为零" });
  if (d < 0n) return fraction(-n, -d);
  let a = n < 0n ? -n : n, b = d;
  while (b) [a, b] = [b, a % b];
  return { numerator: n / a, denominator: d / a };
}
export const ZERO = fraction(0n, 1n), ONE = fraction(1n, 1n);
export const order = (a: Fraction, b: Fraction): number => Number(a.numerator * b.denominator - b.numerator * a.denominator);
export const reverse = (t: Fraction): Fraction => fraction(t.denominator - t.numerator, t.denominator);
/** a + (b−a)t，反向片段也一样。 */
export const between = (a: Fraction, b: Fraction, t: Fraction): Fraction => fraction(
  (t.denominator - t.numerator) * a.numerator * b.denominator + t.numerator * b.numerator * a.denominator,
  a.denominator * b.denominator * t.denominator,
);
export function project(p: Grid, [a, b]: Segment): Fraction {
  const u = delta(b, a), m = dot(delta(p, a), u), n = dot(u, u);
  return m <= 0n ? ZERO : m >= n ? ONE : fraction(m, n);
}

/** 格点加三个 [0,1) 余数。同一点用不同的锚和分母算出来也有相同的键。 */
export interface Goal { readonly floor: Grid; readonly offset: RationalPoint }
export function goal(anchor: Grid, offset: RationalPoint): Goal {
  const axes = offset.map(({ numerator: n, denominator: d }, k) => {
    const t = fraction(n, d), den = t.denominator, rem = (t.numerator % den + den) % den;
    const x = BigInt(anchor[k]) + (t.numerator - rem) / den;
    if (x < -BigInt(L) || x > BigInt(L) || (x === BigInt(L) && rem)) {
      throw new CommandCanceled({ code: "out_of_grid", why: `交点 ${"xyz"[k]} = ${x} + ${rem}/${den}，范围 ±${L}` });
    }
    return { x: Number(x), t: fraction(rem, den) };
  });
  const [a, b, c] = axes;
  return { floor: [a.x, b.x, c.x], offset: [a.t, b.t, c.t] };
}
export const goalKey = (g: Goal): string => g.floor + "|" + g.offset.map((t) => t.numerator + "/" + t.denominator).join();

/** 端点对闭段的四种情形由点边事件处理，剩下只有公垂线两足都在开段里。 */
export function crossing([a, b]: Segment, [c, d]: Segment): { at: Goal; s: Fraction; t: Fraction } | null {
  const u = delta(b, a), v = delta(d, c), w = delta(c, a), n = cross(u, v), den = dot(n, n);
  if (!den || square(dot(w, n)) > RR * den) return null;
  const s = dot(cross(w, v), n), t = dot(cross(w, u), n);
  if (s <= 0n || t <= 0n || s >= den || t >= den) return null;
  const axis = (k: number) => fraction(u[k] * s + w[k] * den + v[k] * t, 2n * den);
  return { at: goal(a, [axis(0), axis(1), axis(2)]), s: fraction(s, den), t: fraction(t, den) };
}

export function constraint([a, b, c]: Plane) {
  const n = cross(delta(b, a), delta(c, a)), den = dot(n, n);
  if (!den) throw new CommandCanceled({ code: "invalid_plane", why: `平面三点共线 ${a} / ${b} / ${c}` });
  return { den, height2: (p: Grid) => square(dot(delta(p, a), n)), limit: square(BigInt(T)) * den, previous: 0n };
}
export type Constraint = ReturnType<typeof constraint>;

/** 先试可共用的旧点，再试所在格的角，最后穷举目标 r 内。三个方向共用一个分母比距离。
 *  格点优先不增加任何一面的最大偏差，再比偏离目标多少、最大面偏差和格序。 */
export function chooseGrid(g: Goal, lines: readonly Segment[], planes: readonly Constraint[], existing: Iterable<Grid>): Grid {
  const { floor, offset } = g, scale = offset.reduce((v, t) => v * t.denominator, 1n);
  const rest = offset.map((t) => t.numerator * (scale / t.denominator));
  const radius2 = RR * scale * scale;
  type Choice = { p: Grid; worse: boolean; distance: bigint; height: Fraction };
  const better = (a: Choice, b: Choice): boolean => (Number(a.worse) - Number(b.worse)
    || Number(a.distance - b.distance) || order(a.height, b.height) || compare(a.p, b.p)) < 0;
  const best = (candidates: Iterable<Grid>): Grid | undefined => {
    let win: Choice | undefined;
    next: for (const p of candidates) {
      if (p.some((x) => Math.abs(x) > L)) continue;
      let distance = 0n;
      for (let k = 0; k < 3; k++) distance += square(BigInt(p[k] - floor[k]) * scale - rest[k]);
      if (distance > radius2 || lines.some((l) => !near(p, l))) continue;
      let worse = false, height = ZERO;
      for (const plane of planes) {
        const h = plane.height2(p);
        if (h > plane.limit) continue next;
        if (h > plane.previous) worse = true;
        if (h * height.denominator > plane.den * height.numerator) height = { numerator: h, denominator: plane.den };
      }
      const item = { p, worse, distance, height };
      if (!win || better(item, win)) win = item;
    }
    return win?.p;
  };
  function* box(low: number, high: number): Iterable<Grid> {
    for (let i = low; i <= high; i++) for (let j = low; j <= high; j++) for (let k = low; k <= high; k++) {
      yield [floor[0] + i, floor[1] + j, floor[2] + k];
    }
  }
  const p = best(existing) ?? best(box(0, 1)) ?? best(box(-R, R));
  if (p) return p;
  const deviations = planes.map((f) => f.height2(floor) + "/" + f.den);
  throw new CommandCanceled({ code: "no_common_grid", why: `未找到可用的共同格点，目标 ${goalKey(g)}，边 ${lines.join(" / ")}，下角到各面距离平方 ${deviations}，τ=${T}，r=${R}` });
}
