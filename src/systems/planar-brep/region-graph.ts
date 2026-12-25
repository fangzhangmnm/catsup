// GPT-6（小版本、变体未知）· Codex · 2026-12-25 · BRep 第 36 刀。
// 在同一个平面上，每个有向边只走一次。正号沿边的存向，负号反向，绝对值 = 边号 + 1。
import type { PlanarBrepRead } from "./base.ts";
import { wedge, type Flat, type Surface } from "./region-plane.ts";

export const edgeOf = (arc: number) => Math.abs(arc) - 1;
export const directed = (r: PlanarBrepRead, edge: number, p: number) => r.ends(edge)[0] === p ? edge + 1 : -edge - 1;
export const start = (r: PlanarBrepRead, arc: number) => r.ends(edgeOf(arc))[arc > 0 ? 0 : 1];
export type Ring = number[];
export type Cell = Ring[]; // 各圈按左侧为内，第一圈是外圈
export interface Graph { cells: Cell[]; left: Map<number, number> } // 0 代表无界

export function projection(r: PlanarBrepRead, s: Surface) {
  const flat = new Map<number, Flat>();
  const at = (p: number): Flat => {
    let value = flat.get(p);
    if (!value) flat.set(p, value = s.project(r.position(p)));
    return value;
  };
  const from = (arc: number) => at(start(r, arc));
  const area = (loop: Ring) => loop.reduce((a, d) => a + wedge(from(d), from(-d)), 0n);
  const half = ([x, y]: Flat) => y > 0n || (!y && x > 0n) ? 0 : 1;
  function turns(arcs: Ring, next: Map<number, number>) {
    const [x, y] = from(arcs[0]);
    const around = arcs.map((d) => {
      const [u, v] = from(-d);
      return { d, w: [u - x, v - y] as Flat };
    }).sort((a, b) => half(a.w) - half(b.w) || Number(wedge(b.w, a.w)));
    around.forEach(({ d }, i) => next.set(-d, around[(i || around.length) - 1].d));
  }
  return { from, turns, area };
}

/** x 从小到大，在每个负圈最左点的左侧找正下方的边。朝右走时它左边的区就是主人。
 *  若那也是负圈，已经在更左边查过。纵边不跨扫描线。各段用 (lo, hi]，同高照左极限排。
 *  批量离线查询，段拆到整段覆盖的树节点，节点内次序不变（骨架不相交）。 */
function enclose(negative: Ring[], left: Map<number, number>, from: (d: number) => Flat, cells: Cell[]) {
  const queries = negative.map((loop) => {
    let at = from(loop[0]);
    for (const d of loop) {
      const p = from(d);
      if (p[0] < at[0] || (p[0] === at[0] && p[1] < at[1])) at = p;
    }
    return { x: at[0], y: at[1], loop };
  }).sort((a, b) => Number(a.x - b.x));
  if (!queries.length) return;
  const after = (x: bigint) => {
    let lo = 0, hi = queries.length;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (queries[mid].x <= x) lo = mid + 1; else hi = mid;
    }
    return lo;
  };
  type Span = { arc: number; dx: bigint; dy: bigint; intercept: bigint };
  const tree = new Map<number, Span[]>();
  let base = 1;
  while (base < queries.length) base *= 2;
  for (const arc of left.keys()) {
    const [x, y] = from(arc), [u, v] = from(-arc);
    if (x >= u) continue;
    const span = { arc, dx: u - x, dy: v - y, intercept: u * y - x * v };
    const add = (i: number) => {
      const list = tree.get(i) ?? [];
      list.push(span);
      tree.set(i, list);
    };
    for (let a = base + after(x), b = base + after(u); a < b; a /= 2, b /= 2) {
      if (a % 2) add(a++);
      if (b % 2) add(--b);
    }
  }
  const sorted = new Set<number>();
  queries.forEach(({ x, y, loop }, index) => {
    const height = (a: Span) => a.intercept + x * a.dy;
    const order = (a: Span, b: Span) => Number(height(a) * b.dx - height(b) * a.dx || b.dy * a.dx - a.dy * b.dx);
    let below: Span | undefined;
    for (let i = base + index; i; i = Math.floor(i / 2)) {
      const spans = tree.get(i);
      if (!spans) continue;
      if (!sorted.has(i)) { spans.sort(order); sorted.add(i); }
      let a = 0, b = spans.length;
      while (a < b) {
        const m = Math.floor((a + b) / 2), e = spans[m];
        if (height(e) < y * e.dx) a = m + 1; else b = m;
      }
      if (a && (!below || order(below, spans[a - 1]) < 0)) below = spans[a - 1];
    }
    const owner = below ? left.get(below.arc)! : 0;
    if (owner) cells[owner].push(loop);
    for (const d of loop) left.set(d, owner);
  });
}

export function regions(r: PlanarBrepRead, s: Surface, edges: Iterable<number>, omit?: ReadonlySet<number>): Graph {
  const at = new Map<number, Set<number>>();
  for (const e of edges) if (!omit?.has(e)) {
    for (const d of [e + 1, -e - 1]) {
      const p = start(r, d), list = at.get(p) ?? new Set();
      list.add(d);
      at.set(p, list);
    }
  }
  const leaves = [...at.values()].filter((ds) => ds.size === 1);
  for (const ds of leaves) if (ds.size === 1) {
    const d = ds.values().next().value!;
    ds.clear();
    const other = at.get(start(r, -d))!;
    other.delete(-d);
    if (other.size === 1) leaves.push(other);
  }
  const { from, turns, area } = projection(r, s), next = new Map<number, number>();
  for (const ds of at.values()) if (ds.size) turns([...ds], next);
  const left = new Map<number, number>(), cells: Cell[] = [[]], negative: Ring[] = [];
  for (const first of next.keys()) {
    if (left.has(first)) continue;
    const ring: Ring = [];
    let d = first;
    do { ring.push(d); d = next.get(d)!; } while (d !== first);
    const inside = area(ring) > 0n;
    for (const a of ring) left.set(a, inside ? cells.length : 0);
    if (inside) cells.push([ring]); else negative.push(ring);
  }
  enclose(negative, left, from, cells);
  return { cells, left };
}

/** 段上从右到左穿过时，该来源的绕数加一。沿对偶图深搜，回退时撤掉这条边的变化。
 *  到达一块区域只抄实际覆盖它的来源。桥的两侧在同一区，不跨。 */
export function coverage(graph: Graph, boundaries: Map<number, Ring[]>): number[][] {
  const delta = new Map<number, number[]>(), arcs = graph.cells.map((): number[] => []);
  for (const [id, loops] of boundaries) for (const loop of loops) for (const d of loop) {
    const list = delta.get(d) ?? [];
    list.push(id);
    delta.set(d, list);
  }
  for (const [d, i] of graph.left) if (graph.left.get(-d) !== i) arcs[i].push(-d);
  const active = new Map<number, number>(), crossed = new Set<number>();
  const bump = (d: number, by: number) => {
    for (const f of delta.get(d) ?? []) {
      const count = (active.get(f) ?? 0) + by;
      if (count) active.set(f, count); else active.delete(f);
    }
  };
  const out: number[][] = [], stack = [0];
  while (stack.length) {
    const d = stack.pop()!, to = d ? graph.left.get(d)! : 0;
    if (crossed.delete(d)) { bump(d, 1); bump(-d, -1); continue; }
    if (out[to]) continue;
    if (d) {
      bump(d, 1); bump(-d, -1);
      stack.push(-d);
      crossed.add(-d);
    }
    out[to] = [...active.keys()];
    for (const a of arcs[to]) if (!out[graph.left.get(a)!]) stack.push(a);
  }
  return out;
}
