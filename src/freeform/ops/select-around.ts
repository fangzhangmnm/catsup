// src/freeform/ops/select-around.ts —— 选它和挨着的（双击；SketchUp 双击的意思）。只读网格，交回要加进选区的几列，不写。
// created 2026-11-30 by Claude Opus 5.5（user 11-30「选周围的意思你弄错了，是sketchup那种」；双击面带不带点 user 定「面 + 边」，不带点）。
//   面 = 这张面 + 围着它的边；边 = 这条边 + 两侧的面（不带那几张面的别的边；双击边已经改成选环，11-30）；点 = 这个点 + 和它有边相连的点（11-30 改）。
//   不带点：选区里有点时删除照删点的规矩会连着删掉周围的面（同一轮和 user 说的理由）。
import type { MeshView } from "../kernel/edit-mesh.ts";
import type { LinkedFrom } from "./select-linked.ts";

export function selectAround(m: MeshView, from: LinkedFrom): { point: number[]; edge: number[]; face: number[] } {
  const sort = (s: Set<number>) => [...s].sort((a, b) => a - b);
  if ("face" in from) {
    const edges = new Set<number>();
    for (const c of m.ringCorners(from.face)) { const e = m.cornerEdge(c); if (e >= 0) edges.add(e); }
    return { point: [], edge: sort(edges), face: [from.face] };
  }
  if ("edge" in from) {
    const [a, b] = m.edgePoints(from.edge);
    return { point: [], edge: [from.edge], face: sort(new Set(m.facesOnPair(a, b))) };
  }
  // 点 = 这个点 + 和它有边相连的点（user 11-30「点换成点和邻居的点，相当于一个快捷的增加选择」）
  const pts = new Set<number>([from.point]);
  for (const e of m.edgesOfPoint(from.point)) { const [a, b] = m.edgePoints(e); pts.add(a === from.point ? b : a); }
  return { point: sort(pts), edge: [], face: [] };
}
