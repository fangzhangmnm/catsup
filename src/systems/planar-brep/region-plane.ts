// GPT-6（小版本、变体未知）· Codex · 2026-12-25 · BRep 第 36 刀。
// 平面按规范法向和截距分桶。位置、偏差和投影全用整数格，绝对坐标只用于分桶。
import { crossGrid, dotGrid as dot, planeGridBasis, type GridVector } from "../../utilities/exact-math/plane-basis.ts";
import { CommandCanceled } from "../api/index.ts";
import type { Grid, Plane, PlanarBrepRead } from "./base.ts";
import { compare, L, squared, T } from "./line-geometry.ts";

export type Flat = readonly [bigint, bigint];
const sub = (b: Grid, a: Grid): GridVector => [BigInt(b[0] - a[0]), BigInt(b[1] - a[1]), BigInt(b[2] - a[2])];
const neg = ([x, y, z]: GridVector): GridVector => [-x, -y, -z];
export const wedge = (a: Flat, b: Flat) => a[0] * b[1] - a[1] * b[0];
export type Surface = NonNullable<ReturnType<typeof surface>>;

export function surface(plane: Plane) {
  const basis = planeGridBasis(plane.flat(), 0);
  if (!basis) return null;
  const flip = basis.n.find((x) => x)! < 0n, n = flip ? neg(basis.n) : basis.n;
  const u = basis.u, v = flip ? neg(basis.v) : basis.v;
  const den = dot(n, n), d = dot(n, sub(plane[0], [0, 0, 0])), limit = BigInt(T * T) * den;
  const height = (p: Grid) => dot(sub(p, plane[0]), n);
  const on = (p: Grid) => { const h = height(p); return h * h <= limit; };
  const project = (p: Grid): Flat => {
    const w = sub(p, plane[0]);
    return [dot(w, u), dot(w, v)];
  };
  return { key: n + "|" + d, n, d, den, limit, height, on, project, plane };
}

export const planeOrder = (a: Surface, b: Surface) => Number(a.n[0] - b.n[0] || a.n[1] - b.n[1] || a.n[2] - b.n[2] || a.d - b.d);
export function deviation(s: Surface, points: readonly Grid[]): bigint {
  let max = 0n;
  for (const p of points) {
    const h = s.height(p);
    if (h * h > max) max = h * h;
  }
  return max;
}
export function bestPlane(planes: Iterable<Surface>, points: readonly Grid[]): Surface | undefined {
  let best: Surface | undefined, score = 0n;
  for (const s of planes) {
    const h = deviation(s, points);
    if (h <= s.limit && (!best || h * best.den < score * s.den ||
      (h * best.den === score * s.den && planeOrder(s, best) < 0))) {
      best = s;
      score = h;
    }
  }
  return best;
}

/** 新围的圈。先取长基线、最大高。再试沿坐标轴平移到两极值中间的两格。
 *  这不是第 37 刀的不可行性证明，没找到不能据此折开旧面。 */
export function fit(points: readonly Grid[]): Surface | undefined {
  const max = (value: (p: Grid) => bigint) => {
    let best = points[0], score = value(best);
    for (const p of points) {
      const v = value(p);
      if (v > score || (v === score && compare(p, best) < 0)) { score = v; best = p; }
    }
    return best;
  };
  const a = max(() => 0n), b = max((p) => squared(p, a)), axis = sub(b, a);
  const c = max((p) => { const w = crossGrid(axis, sub(p, a)); return dot(w, w); });
  const s = surface([a, b, c]);
  if (!s) return;
  let lo = 0n, hi = 0n;
  for (const p of points) {
    const h = s.height(p);
    if (h < lo) lo = h;
    if (h > hi) hi = h;
  }
  if (lo * lo <= s.limit && hi * hi <= s.limit) return s;
  const trial: Surface[] = [];
  for (let k = 0; k < 3; k++) if (s.n[k]) {
    const shift = (hi + lo) / (2n * s.n[k]);
    for (const by of [shift - 1n, shift, shift + 1n]) {
      if (by < BigInt(-2 * L) || by > BigInt(2 * L)) continue;
      const move = (p: Grid): Grid => { const q = [...p]; q[k] += Number(by); return [q[0], q[1], q[2]]; };
      const plane: Plane = [move(a), move(b), move(c)];
      if (plane.every((p) => Math.abs(p[k]) <= L)) trial.push(surface(plane)!);
    }
  }
  return bestPlane(trial, points);
}

/** 所有圈（含洞）整体等量平移时，平面跟着走。部分挪点仍由第 37 刀接。 */
export function translations(r: PlanarBrepRead, moves: ReadonlyMap<number, Grid>, faces: Set<number>) {
  const planes = new Map<number, Plane>();
  if (!moves.size) return planes;
  next: for (const f of faces) {
    if (!r.alive("face", f)) continue;
    const first = r.corner(r.outer(f)).point, to = moves.get(first);
    if (!to) continue;
    const by = sub(to, r.position(first)), s = surface(r.plane(f))!;
    if (!dot(s.n, by)) continue;
    const moved: Grid[] = [];
    for (const a of [r.outer(f), ...r.holes(f).map((h) => r.hole(h).corner)]) {
      let c = a;
      do {
        const { point, next } = r.corner(c), q = moves.get(point);
        if (!q || sub(q, r.position(point)).some((v, k) => v !== by[k])) continue next;
        moved.push(q);
        c = next;
      } while (c !== a);
    }
    const shift = (p: Grid): Grid => {
      const x = p.map((v, k) => Number(BigInt(v) + (s.n[k] ? by[k] : 0n)));
      return [x[0], x[1], x[2]];
    };
    const [a, b, c] = s.plane.map(shift);
    if ([a, b, c].every((q) => q.every((v) => Math.abs(v) <= L))) planes.set(f, [a, b, c]);
    else {
      const d = s.d + dot(s.n, by), exact = moved.filter((q) => dot(s.n, sub(q, [0, 0, 0])) === d);
      const alt = exact.length >= 3 && fit(exact);
      if (!alt || alt.key !== s.n + "|" + d) throw new CommandCanceled({ code: "out_of_grid", why: "面 " + f + " 平移后的平面写法越界，未找到同值的三个位置" });
      planes.set(f, alt.plane);
    }
  }
  return planes;
}
