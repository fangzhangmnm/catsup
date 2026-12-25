// GPT-6（小版本、变体未知）· Codex · 2026-12-25 · BRep 第 36 刀。
// 只问这轮改动旧址和新址。一个平面共享边集；盒子只负责收候选，不在盒口把边剪短。
import type { Grid, PlanarBrepRead } from "./base.ts";
import type { Candidates } from "./settle-types.ts";
import { segment } from "./line-events.ts";
import { compare, L, T } from "./line-geometry.ts";
import { bestPlane, fit, surface, type Surface } from "./region-plane.ts";
import { directed, edgeOf, projection, start, type Ring } from "./region-graph.ts";
import type { Boundary } from "./region-boundary.ts";
import { CommandCanceled } from "../api/index.ts";

function bounds(points: readonly Grid[]) {
  const lo: [number, number, number] = [L, L, L], hi: [number, number, number] = [-L, -L, -L];
  for (const p of points) for (let k = 0; k < 3; k++) {
    lo[k] = Math.max(-L, Math.min(lo[k], p[k] - 2 * T));
    hi[k] = Math.min(L, Math.max(hi[k], p[k] + 2 * T));
  }
  return { lo, hi };
}

export function affected(r: PlanarBrepRead, candidates: Candidates, group: number, edges: Iterable<number>, into: Set<number>) {
  const boxes = candidates.faces(r.asset), values = new Map<number, Surface>();
  for (const e of edges) {
    const ends = segment(r, e), { lo, hi } = bounds(ends);
    for (const f of boxes.intersecting(lo, hi)) {
      if (into.has(f) || r.group(r.corner(r.outer(f)).point) !== group) continue;
      let s = values.get(f);
      if (!s) values.set(f, s = surface(r.plane(f))!);
      if (ends.every(s.on)) into.add(f);
    }
  }
}

export interface Patch {
  s: Surface;
  edges: Set<number>;
  faces: Set<number>;
  grow: Set<number>;
}

/** 区域在外圈凸包内，投影两次最多各偏 τ。外圈内的枝要接到外面，必经边界点；
 *  外圈本身不会被剥掉。因此只需这里收全内部和边界，外侧不靠截口猜是否闭合。 */
export function patches(r: PlanarBrepRead, candidates: Candidates, group: number) {
  const jobs = new Map<string, Patch>(), index = candidates.points(r.asset);
  const collect = (s: Surface, points: Grid[]) => {
    let job = jobs.get(s.key);
    if (!job) jobs.set(s.key, job = { s, edges: new Set(), faces: new Set(), grow: new Set() });
    const { lo, hi } = bounds(points);
    const middle = (k: number) => Math.floor((lo[k] + hi[k]) / 2);
    const centre: Grid = [middle(0), middle(1), middle(2)];
    // L1 上界覆盖盒内最远角，取整数，绝对坐标差恰好可表示。
    let radius = 0;
    for (let k = 0; k < 3; k++) radius += hi[k] - centre[k];
    const inside = (x: Grid) => x.every((v, k) => lo[k] <= v && v <= hi[k]) && s.on(x);
    for (const e of index.near(centre, radius).edges) {
      if (!job.edges.has(e) && r.group(r.ends(e)[0]) === group && segment(r, e).every(inside)) job.edges.add(e);
    }
    return job;
  };
  return { jobs, collect };
}

type Collect = ReturnType<typeof patches>["collect"];

/** 新画的线尚不知道外圈在哪。直接沿表上的星走，两次相反的连续经过抵消（枝），
 *  来回之间有圈隔开的桥保留。走完才用外圈反查里面的线。 */
function walker(r: PlanarBrepRead, s: Surface, retry: Set<number>) {
  const { area, turns } = projection(r, s), next = new Map<number, number>(), seen = new Set<number>();
  const exits = new Set<number>();
  return (first: number): Ring | undefined => {
    if (seen.has(first)) return;
    const path: Ring = [];
    let d = first, cut = false;
    const touched: number[] = [];
    do {
      seen.add(d);
      if (path.at(-1) === -d) path.pop(); else path.push(d);
      if (!next.has(d)) {
        const p = start(r, -d);
        const star = r.edgesAt(p);
        const arcs = star.map((e) => directed(r, e, p)).filter((a) => s.on(r.position(start(r, -a))));
        if (arcs.length < star.length) exits.add(p);
        turns(arcs, next);
      }
      touched.push(edgeOf(d));
      if (exits.has(start(r, -d))) cut = true;
      d = next.get(d)!;
    } while (d !== first);
    if (cut) for (const e of touched) retry.add(e);
    let i = 0;
    while (i < path.length / 2 && path[i] === -path[path.length - i - 1]) i++;
    const ring = path.slice(i, path.length - i);
    if (area(ring) > 0n) return ring;
  };
}

/** 只用于选相邻的平面值。共点已另列，其余同平面边不能从圈外穿入而没有公共点。
 *  区域实际归属由整圈的覆盖变化决定。 */
function contains(r: PlanarBrepRead, b: Boundary, point: Grid) {
  const [x, y] = b.s.project(point);
  let count = 0;
  for (const loop of b.loops) for (const d of loop) {
    const [u, v] = b.s.project(r.position(start(r, d))), [a, z] = b.s.project(r.position(start(r, -d)));
    if ((v > y) === (z > y)) continue;
    const side = (a - u) * (y - v) - (z - v) * (x - u);
    if ((side > 0n) === (z > v)) count += z > v ? 1 : -1;
  }
  return count !== 0;
}

export function seekGrowth(r: PlanarBrepRead, drawn: Set<number>, collect: Collect, candidates: Candidates, old: Map<number, Boundary>) {
  const walks = new Map<string, ReturnType<typeof walker>>(), found = new Set<number>(), retry = new Set<number>();
  const boxes = candidates.faces(r.asset);
  const byCorner = new Map<number, Surface>();
  const atPoint = (p: number, values: Map<string, Surface>) => {
    for (const c of r.cornersAt(p)) {
      let s = byCorner.get(c);
      if (!s) {
        s = surface(r.plane(r.owner(c).face))!;
        let x = c;
        do { byCorner.set(x, s); x = r.corner(x).next; } while (x !== c);
      }
      values.set(s.key, s);
    }
  };
  const attempt = (e: number, s: Surface) => {
    if (!segment(r, e).every(s.on)) return;
    let walk = walks.get(s.key);
    if (!walk) walks.set(s.key, walk = walker(r, s, retry));
    for (const first of [e + 1, -e - 1]) {
      const ring = walk(first);
      if (!ring) continue;
      const arcs = new Set(ring);
      const fresh = ring.filter((d) => drawn.has(edgeOf(d)) && !arcs.has(-d));
      if (!fresh.length) continue;
      const points = ring.map((d) => r.position(start(r, d)));
      const neighbours = new Map<string, Surface>();
      for (const d of ring) atPoint(start(r, d), neighbours);
      // 框和墙不共点也不共边。漏掉包含的墙值，会按框自己的值再走一遍另一层的洞。
      if (old.size) {
        const { lo, hi } = bounds([points[0]]);
        for (const f of boxes.intersecting(lo, hi)) {
          const b = old.get(f);
          if (!b || neighbours.has(b.s.key) || !points.every(b.s.on)) continue;
          if (contains(r, b, points[0])) neighbours.set(b.s.key, b.s);
        }
      }
      const chosen = bestPlane(neighbours.values(), points) ?? fit(points) ?? s;
      const job = collect(chosen, points);
      const reverse = chosen.key !== s.key && projection(r, chosen).area(ring) < 0n;
      for (const d of fresh) { job.grow.add(reverse ? -d : d); found.add(edgeOf(d)); }
    }
  };
  const other = (p: number, e: number) => start(r, -directed(r, e, p));
  const turns = new Map<number, Map<string, Surface>>();
  for (const e of drawn) {
    const cached = turns.get(e);
    if (cached) {
      for (const s of cached.values()) attempt(e, s);
      continue;
    }
    const [a, b] = segment(r, e), planes = new Map<string, Surface>();
    turns.set(e, planes);
    for (const p of r.ends(e)) {
      const queue = [p], seen = new Set([p]);
      for (const q of queue) {
        atPoint(q, planes);
        for (const side of r.edgesAt(q)) if (side !== e) {
          const t = other(q, side);
          if (seen.has(t)) continue;
          const s = surface([a, b, r.position(t)]);
          if (s) planes.set(s.key, s);
          else {
            if (drawn.has(side)) turns.set(side, planes);
            seen.add(t);
            queue.push(t);
          }
        }
      }
    }
    for (const s of planes.values()) attempt(e, s);
  }
  // 首个转角定的平面可能在远端失配。沿尚未解出的边找实际闭路，再用全圈选平面。
  // 一条无岔链只走一次。分叉数设显式上限，不能把没查完说成没有面。
  const visited = new Set<number>();
  for (const e of drawn) if (retry.has(e) && !found.has(e) && !visited.has(e)) {
    const [a, b] = [...r.ends(e)].sort((x, y) => compare(r.position(x), r.position(y)));
    if (r.edgesAt(a).length < 2 || r.edgesAt(b).length < 2) continue;
    let forks = 0;
    const path = [a, b], used = new Set(path), steps: number[][] = [];
    const onward = (p: number, prev: number) => r.edgesAt(p).map((l) => other(p, l)).filter((q) => q !== prev)
      .sort((x, y) => compare(r.position(y), r.position(x)));
    steps.push(onward(b, a));
    while (steps.length && !found.has(e)) {
      const ns = steps.at(-1)!;
      if (!ns.length) { used.delete(path.pop()!); steps.pop(); continue; }
      const p = ns.pop()!;
      if (p === a) {
        const points = path.map((q) => r.position(q));
        const s = fit(points);
        if (s) attempt(e, s);
        continue;
      }
      if (used.has(p)) continue;
      const prev = path.at(-1)!, choices = onward(p, prev);
      if (choices.length > 1 && ++forks > 4096) {
        throw new CommandCanceled({ code: "region_search", why: "闭路分叉未解完，起边 " + segment(r, e) });
      }
      if (!forks && r.edgesAt(prev).length === 2 && choices.length === 1) visited.add(r.edgeBetween(prev, p));
      used.add(p);
      path.push(p);
      steps.push(choices);
    }
  }
}
