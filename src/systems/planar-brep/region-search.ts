// GPT-6（小版本、变体未知）· Codex · 2026-12-25 · BRep 第 36 刀。
// 只问这轮改动旧址和新址。一个平面共享边集；盒子只负责收候选，不在盒口把边剪短。
import type { Grid, PlanarBrepRead } from "./base.ts";
import type { Candidates } from "./settle-types.ts";
import { segment } from "./line-events.ts";
import { compare, L, T } from "./line-geometry.ts";
import { bestPlane, fit, maySharePlane, surface, type Surface } from "./region-plane.ts";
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
  const exits = new Set<number>(), outside = new Set<number>();
  const walk = (first: number): Ring | undefined => {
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
        const arcs = star.map((e) => directed(r, e, p)).filter((a) => {
          const q = start(r, -a);
          if (s.on(r.position(q))) return true;
          if (r.edgesAt(q).length > 1) { exits.add(p); outside.add(q); }
          return false;
        });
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
  // 已经走过的每个方向都在 next 里。二者一样多，说明沿平面再走也不会
  // 遇见没看过的岔口。只需检查离开平面的第一步，避免每个转角反查整片格网。
  const covered = (e: number, path: readonly number[], allowed: (q: number) => boolean) => {
    if (seen.size !== next.size || !seen.has(e + 1) || !path.every((p) => s.on(r.position(p)))) return false;
    for (const q of outside) if (allowed(q)) return false;
    return true;
  };
  return { walk, covered };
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
  const walks = new Map<string, ReturnType<typeof walker>>(), retry = new Set<number>();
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
    let sheet = walks.get(s.key);
    if (!sheet) walks.set(s.key, sheet = walker(r, s, retry));
    for (const first of [e + 1, -e - 1]) {
      const ring = sheet.walk(first);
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
      for (const d of fresh) job.grow.add(reverse ? -d : d);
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
  // 一边能同时闭合墙和地板。已在某张平面上走通，不能据此跳过另一侧。
  // 固定这一轮被截断的起边，避免补试时 walker 追加的边受遍历先后影响。
  const pending = [...drawn].filter((e) => retry.has(e))
    .map((e) => ({ e, ends: [...segment(r, e)].sort(compare) }))
    .sort((x, y) => compare(x.ends[0], y.ends[0]) || compare(x.ends[1], y.ends[1]));
  const visited = new Set<number>();
  for (const { e } of pending) {
    if (visited.has(e)) continue;
    // 没有岔口的整串，任何经过其中一条边的简单圈也必经过其余各边。
    visited.add(e);
    for (const start of r.ends(e)) {
      let p = start, edge = e;
      while (r.edgesAt(p).length === 2) {
        const [x, y] = r.edgesAt(p);
        edge = x === edge ? y : x;
        if (visited.has(edge)) break;
        visited.add(edge);
        p = other(p, edge);
      }
    }
    const checks = [...turns.get(e)!.keys()].map((key) => walks.get(key)).filter((w) => !!w);
    retryLoops(r, e, (s) => attempt(e, s), checks);
  }
}

/** 先固定新边 a-b 和 a 端一条回程边 c-a。问题变成从 b 走到 c，
 *  途中不再经过 a。所有可行的点都得和 a,b,c 一起放进同一对平行板。
 *  到 c 即停。换回程边重新试，既不漏共边的另一面，也不从终点继续绕。 */
function retryLoops(r: PlanarBrepRead, edge: number, tryPlane: (s: Surface) => void,
  checked: ReturnType<typeof walker>[]) {
  const byPosition = (x: number, y: number) => compare(r.position(x), r.position(y));
  const [a, b] = [...r.ends(edge)].sort((x, y) => r.edgesAt(x).length - r.edgesAt(y).length || byPosition(x, y));
  if (r.edgesAt(a).length < 2) return;
  const neighbours = (p: number) => r.edgesAt(p).map((e) => start(r, -directed(r, e, p)));
  const A = r.position(a), B = r.position(b);
  let forks = 0;
  for (const c of neighbours(a).filter((q) => q !== b).sort(byPosition)) {
    if (r.edgesAt(c).length < 2) continue;
    const C = r.position(c), possible = new Map<number, boolean>();
    // 两条边的中间点一旦入圈，两邻点也必在圈上。反过来用这三个点验锚点，
    // 可以在走进格网之前排掉远处的折返。
    const through = (q: number, x: Grid) => {
      if (r.edgesAt(q).length !== 2) return true;
      const [i, j] = neighbours(q);
      return maySharePlane(r.position(i), r.position(q), r.position(j), x);
    };
    const fits = (q: number) => {
      let ok = possible.get(q);
      if (ok === undefined) {
        const Q = r.position(q);
        ok = r.edgesAt(q).length >= 2 && maySharePlane(A, B, C, Q) &&
          through(q, A) && through(q, B) && through(q, C) &&
          through(c, Q) && through(b, Q);
        possible.set(q, ok);
      }
      return ok;
    };
    const path = [c, a, b], used = new Set([a, b]);
    const steps: { choices: number[]; turn?: Grid }[] = [];
    const enter = (p: number) => {
      // 起边可能只是长直线切细的一段。沿直线跨过去，真正的第一个转角
      // 才能约束后续的平面。回溯换路时，转角也随路径恢复。
      const P = r.position(p), d = steps.at(-1)?.turn ?? (p !== b && surface([A, B, P]) ? P : undefined);
      const withTurn = (turn: Grid, q: number) => maySharePlane(A, B, turn, r.position(q)) && through(q, turn);
      const allowed = (q: number) => !used.has(q) && fits(q) && (!d || withTurn(d, q));
      let choices = neighbours(p).filter(allowed);
      if (choices.length && (p === b || choices.length > 1) &&
        checked.some((w) => w.covered(edge, path, allowed))) choices = [];
      // 沿共边直走时墙和地板都可能。分别看下一步，能归给已经走完的平面就不再展开。
      if (!d && choices.length > 1) {
        choices = choices.filter((q) => !checked.some((w) =>
          w.covered(edge, [...path, q], (v) => allowed(v) && withTurn(r.position(q), v))));
      }
      if (choices.length > 1) {
        // 去掉本路径已占用的顶点，反向只问一次哪些出口还能回到 c。
        // 剩下的网若整片同面，交给按角度走区，不在方格里枚举蛇形路径。
        const back = new Set([c]);
        for (const v of back) for (const q of neighbours(v)) {
          if (!back.has(q) && allowed(q)) back.add(q);
        }
        choices = choices.filter((q) => back.has(q));
        if (choices.length > 1) {
          const area = [...path, ...back].map((v) => r.position(v));
          const common = fit(area);
          if (common) {
            tryPlane(common);
            choices = [];
          } else if (++forks > 4096) {
            throw new CommandCanceled({ code: "region_search", why: "闭路分叉未解完，起边 " + segment(r, edge) });
          }
        }
      }
      steps.push({ choices: choices.sort(byPosition), turn: d });
    };
    enter(b);
    while (steps.length) {
      const next = steps.at(-1)!.choices;
      if (!next.length) { used.delete(path.pop()!); steps.pop(); continue; }
      const q = next.pop()!;
      if (q === c) {
        const s = fit(path.map((p) => r.position(p)));
        if (s) tryPlane(s);
      } else {
        path.push(q);
        used.add(q);
        enter(q);
      }
    }
  }
}
