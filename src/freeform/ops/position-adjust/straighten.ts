// src/freeform/ops/position-adjust/straighten.ts —— 拉直（投到直线）。LoopTools 没有这一条；Blender 里是 S X 0 S Y 0（绕中心把两个方向压成 0）。
// created 2026-12-02 by Claude Opus 5.5（UX 表第 47 件第一轮）。
// 直线三种来法：给一个方向（S X 0 S Y 0 = 给 [0, 0, 1]）、best_fit（协方差最大的方向）、ends（一串的两头连起来；只对不闭合、不分叉的一串）。
// 每个点垂直投到直线上（点在线上的先后不变，间距不管；要等距接着做「等距」）。
import type { EditMesh } from "../../kernel/edit-mesh.ts";
import { applyMoves, at, bestFitLine, centroid, chainsOfEdges, dot, groupsByEdges, len, scale, sub, add, unit, type AdjustResult, type Moves, type V3 } from "./shared.ts";

export type StraightenLine = "best_fit" | "ends" | V3;
export interface StraightenOptions {
  readonly line: StraightenLine;
  readonly origin?: V3;
  readonly groups: "connected" | "together";
  readonly influence: number;
}

export function straighten(m: EditMesh, points: readonly number[], edges: readonly number[], o: StraightenOptions): AdjustResult {
  const moves: Moves = new Map();
  let skipped = 0;
  const project = (g: readonly number[], center: V3, dir: V3) => { for (const p of g) { const q = at(m, p); moves.set(p, add(center, scale(dir, dot(sub(q, center), dir)))); } };
  if (o.line === "ends") {
    // 一块 = 给的边连成的一串；两头 = 这一串的首尾。闭合的、分叉的（一块分成了好几串）、少于三个点的跳过
    const given = new Set(points);
    for (const g of groupsByEdges(m, points, edges)) {
      const inG = new Set(g), es = edges.filter((e) => { const [a, b] = m.edgePoints(e); return inG.has(a) && inG.has(b); });
      const chains = chainsOfEdges(m, es);
      if (chains.length !== 1 || chains[0].closed || chains[0].points.length < 3 || chains[0].points.some((p) => !given.has(p))) { skipped++; continue; }
      const c = chains[0].points, A = at(m, c[0]), B = at(m, c[c.length - 1]), dir = unit(sub(B, A));
      if (len(dir) === 0) { skipped++; continue; }
      project(c.slice(1, -1), o.origin ?? A, dir);
    }
    return { moved: applyMoves(m, moves, o.influence), skipped };
  }
  const groups = o.groups === "together" ? (points.length ? [[...points]] : []) : groupsByEdges(m, points, edges);
  for (const g of groups) {
    const custom = Array.isArray(o.line);
    if (!custom && (g.length < 3 || g.every((p) => len(sub(at(m, p), at(m, g[0]))) <= 1e-6))) { skipped++; continue; }
    const fit = custom ? { center: centroid(m, g), direction: unit(o.line as V3) } : bestFitLine(g.map((p) => at(m, p)));
    if (len(fit.direction) === 0) { skipped++; continue; }
    project(g, o.origin ?? fit.center, fit.direction);
  }
  return { moved: applyMoves(m, moves, o.influence), skipped };
}
