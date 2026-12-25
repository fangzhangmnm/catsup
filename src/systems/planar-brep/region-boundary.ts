// GPT-6（小版本、变体未知）· Codex · 2026-12-25 · BRep 第 36 刀。
// 几何顺序和有向边上的来源，限一次面结算使用。
import type { Grid, PlanarBrepRead } from "./base.ts";
import { compare } from "./line-geometry.ts";
import { planeOrder, surface, type Surface } from "./region-plane.ts";
import { directed, start, type Cell, type Ring } from "./region-graph.ts";

export interface Boundary {
  face: number;
  s: Surface;
  key: Grid[];
  loops: Cell;
  corners: Map<number, number>;
  holes: Map<number, number>;
}
export interface Result {
  s: Surface;
  key: Grid[];
  loops: Cell;
  from: Boundary[];
  settled: boolean; // 撤临时分界前已逐区算过异或
  front?: boolean;
}

export function sequence(a: Grid[], b: Grid[]) {
  for (let i = 0; i < a.length && i < b.length; i++) {
    const d = compare(a[i], b[i]);
    if (d) return d;
  }
  return a.length - b.length;
}
// 最小循环移位。比较相同的长前缀时一次跳过整段。
function least(a: Grid[]): Grid[] {
  const n = a.length;
  let i = 0, j = 1, k = 0;
  while (i < n && j < n && k < n) {
    const d = compare(a[(i + k) % n], a[(j + k) % n]);
    if (!d) { k++; continue; }
    if (d < 0) j += k + 1; else i += k + 1;
    if (i === j) j++;
    k = 0;
  }
  const p = Math.min(i, j);
  return a.slice(p).concat(a.slice(0, p));
}
export function ringKey(r: PlanarBrepRead, loop: Ring) {
  const points = loop.map((d) => r.position(start(r, d)));
  const a = least(points), b = least(points.reverse());
  return sequence(a, b) < 0 ? a : b;
}
export function identity(r: PlanarBrepRead, loops: Cell) {
  const [outer, ...holes] = loops.map((l) => ringKey(r, l).join(";"));
  return [outer, ...holes.sort()].join("|");
}

export function boundary(r: PlanarBrepRead, f: number): Boundary {
  const holes = new Map<number, number>(), corners = new Map<number, number>();
  const loops = [-1, ...r.holes(f)].map((h) => {
    const first = h === -1 ? r.outer(f) : r.hole(h).corner, ring: Ring = [];
    let c = first;
    do {
      const x = r.corner(c), d = directed(r, x.edge, x.point);
      ring.push(d);
      corners.set(d, c);
      if (h !== -1) holes.set(d, h);
      c = x.next;
    } while (c !== first);
    return ring;
  });
  return { face: f, loops, s: surface(r.plane(f))!, key: ringKey(r, loops[0]), corners, holes };
}
export function sourceOrder(a: Boundary, b: Boundary) {
  return sequence(a.key, b.key) || planeOrder(a.s, b.s);
}
