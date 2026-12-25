// GPT-6（小版本、变体未知）· Codex · 2026-12-25 · BRep 第 36 刀。
// 平面按规范法向和截距分桶。位置、偏差和投影全用整数格，绝对坐标只用于分桶。
import { crossGrid, dotGrid as dot, planeGridBasis, type GridVector } from "../../utilities/exact-math/plane-basis.ts";
import { CommandCanceled } from "../api/index.ts";
import type { Grid, Plane, PlanarBrepRead } from "./base.ts";
import { compare, L, squared, T } from "./line-geometry.ts";

export type Flat = readonly [bigint, bigint];
const sub = (b: Grid, a: Grid): GridVector => [BigInt(b[0] - a[0]), BigInt(b[1] - a[1]), BigInt(b[2] - a[2])];
const neg = ([x, y, z]: GridVector): GridVector => [-x, -y, -z];
const square = (x: bigint) => x * x;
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

// 四点的四个面和三对对边给出七个支撑方向。共用同一组整数判据做两件事：
// 沿路只排除已经放不下的四点，闭合之后再找能写进表的平面。
function supports(u: GridVector, v: GridVector, w: GridVector) {
  const a = crossGrid(v, w), b = crossGrid(w, u), c = crossGrid(u, v);
  const add = (x: GridVector, y: GridVector): GridVector => [x[0] + y[0], x[1] + y[1], x[2] + y[2]];
  return [a, b, c, add(a, b), add(a, c), add(b, c), add(add(a, b), c)];
}

/** 若单位法向 n 可行，0、n·u、n·v、n·w 的跨度至多 2τ。用这三个投影
 *  乘三个叉积求和，得到 n 乘三重积。把正负系数分别按高度差拆开，
 *  长度至多为 2τ 乘七个非空子集和的最大长度。共线、共面一律放行。 */
export function maySharePlane(a: Grid, b: Grid, c: Grid, d: Grid) {
  const u = sub(b, a), v = sub(c, a), w = sub(d, a);
  const volume = dot(crossGrid(u, v), w);
  if (!volume) return true;
  const squared = volume * volume, width = BigInt(4 * T * T);
  return supports(u, v, w).some((n) => squared <= width * dot(n, n));
}

// 与上面的下界配对：沿最长子集和的方向，四点投影只在两侧支撑板上。
// 两板间距的平方为三重积平方 / 最长子集和长度平方。
function slab(points: Grid[]) {
  const [a, b, c, d] = points;
  const u = sub(b, a), v = sub(c, a), w = sub(d, a);
  const normals = supports(u, v, w);
  const n = normals.reduce((x, y) => dot(x, x) >= dot(y, y) ? x : y);
  return { points, normals, n, den: dot(n, n), volume: dot(normals[2], w) };
}

/** 多角圈的支撑点可能在第一批四点之外。按几何顺序往返各扫一遍，
 *  遇到板外的点，试换掉一个支撑点，只接受严格提高下界的交换。
 *  回程再看被后面的交换挤出去的点。没有改善不能当作已找到最薄板。 */
function refine(first: ReturnType<typeof slab>, points: readonly Grid[]) {
  let active = first;
  const order = [...points].sort(compare);
  for (let k = 0; k < 2 * order.length - 1; k++) {
    const p = order[k < order.length ? k : 2 * order.length - 2 - k];
    const h = dot(active.n, sub(p, active.points[0]));
    if (h * (h - active.volume) <= 0n) continue;
    let next = active;
    for (let i = 0; i < 4; i++) {
      const group = active.points.slice();
      group[i] = p;
      const trial = slab(group);
      if (square(trial.volume) * next.den > square(next.volume) * trial.den) next = trial;
    }
    active = next;
    if (square(active.volume) > BigInt(4 * T * T) * active.den) break;
  }
  return active;
}

/** 沿法向把板夹到两侧极值的中间。在法向最大分量那一轴上，
 *  分别试四点理想位移的上下两格，选其中三点作锚（越界的角也能避开）。
 *  只用计算出的整数平面验全圈。 */
function middlePlanes(n: GridVector, anchors: readonly Grid[], points: readonly Grid[], into: Map<string, Surface>) {
  const length2 = dot(n, n);
  if (!length2) return;
  const height = (p: Grid) => dot(n, sub(p, anchors[0]));
  let lo = 0n, hi = 0n;
  for (const p of points) {
    const h = height(p);
    if (h < lo) lo = h;
    if (h > hi) hi = h;
  }
  if (square(hi - lo) > BigInt(4 * T * T) * length2) return;
  let k = 0;
  for (let i = 1; i < 3; i++) if (square(n[i]) > square(n[k])) k = i;
  const options = anchors.map((p) => {
    const num = hi + lo - 2n * height(p), den = 2n * n[k];
    const by = num / den, steps = num % den ? [by, by + (num * den < 0n ? -1n : 1n)] : [by];
    const out: Grid[] = [];
    for (const step of steps) {
      const x = BigInt(p[k]) + step;
      if (x < -BigInt(L) || x > BigInt(L)) continue;
      const q: [number, number, number] = [...p];
      q[k] = Number(x);
      out.push(q);
    }
    return out;
  });
  for (let skip = 0; skip < 4; skip++) {
    const [x, y, z] = options.filter((_, i) => i !== skip);
    for (const a of x) for (const b of y) for (const c of z) {
      const s = surface([a, b, c]);
      if (s) into.set(s.key, s);
    }
  }
}

/** 先取长基线、最大高，再试平移。仍不行就用偏得最远的第四点补方向。
 *  没找到可写的平面不能据此折开旧面。 */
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
  const shifted = bestPlane(trial, points);
  if (shifted) return shifted;
  const d = max((p) => square(s.height(p)));
  const first = slab([a, b, c, d]);
  const solve = (support: typeof first) => {
    const tilted = new Map<string, Surface>();
    for (const n of support.normals) middlePlanes(n, support.points, points, tilted);
    return bestPlane(tilted.values(), points);
  };
  if (square(first.volume) > BigInt(4 * T * T) * first.den) return;
  const tilted = solve(first);
  if (tilted || points.length <= 4) return tilted;
  const last = refine(first, points);
  if (square(last.volume) > BigInt(4 * T * T) * last.den) return;
  const refined = last !== first ? solve(last) : undefined;
  if (refined) return refined;
  // 有点并列贴板时，单换一点可能不提高下界，却能换出合格方向。
  // 最后用偏离中面最远的一点试这四种交换，不递归穷举全圈的四元组。
  const worst = max((p) => square(2n * dot(last.n, sub(p, last.points[0])) - last.volume));
  if (last.points.some((p) => compare(p, worst) === 0)) return;
  const alternatives: Surface[] = [];
  for (let i = 0; i < 4; i++) {
    const group = last.points.slice();
    group[i] = worst;
    const candidate = solve(slab(group));
    if (candidate) alternatives.push(candidate);
  }
  return bestPlane(alternatives, points);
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
