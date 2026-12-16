// src/freeform/ops/select-around.ts —— 选它和挨着的（SketchUp 双击的意思；三维现在的双击不是它：双击点、边、面都是选环，见 src/user-space/tools/default-selection.ts 的 multiClick）。只读网格，交回要加进选区的几列，不写。
// created 2026-11-30 by Claude Opus 5.5（user 11-30「选周围的意思你弄错了，是sketchup那种」；双击面带不带点 user 定「面 + 边」，不带点）。
//   面 = 这一片（越过没标 sharp 的边连过去）+ 这些面的边（11-30 第三轮改）；边 = 这条边 + 两侧的面（不带那几张面的别的边；双击边已经改成选环，11-30）；点 = 这个点 + 和它有边相连的点（11-30 改）。
//   不带点：选区里有点时删除照删点的规矩会连着删掉周围的面（同一轮和 user 说的理由）。
import type { MeshView } from "../kernel/edit-mesh.ts";
import type { LinkedFrom } from "./select-linked.ts";

/** isSharp = 这条边标没标 sharp（算法不认识列，命令读好了交进来）。 */
export function selectAround(m: MeshView, from: LinkedFrom, isSharp: (e: number) => boolean = () => false): { point: number[]; edge: number[]; face: number[] } {
  const sort = (s: Set<number>) => [...s].sort((a, b) => a - b);
  if ("face" in from) {
    // 面 = 这一片（user 11-30「面留给硬表面 对就是你说的这一片」「比起看锐角，我们有自己的边的语义吧」→「就看sharp」）：
    //   从点中的面出发，越过没标 sharp 的边走到挨着的面，标了 sharp 的边是分界（同 Blender 选连着的、delimit = Sharp）；交回这一片的面和这些面的边，不带点。
    const faces = new Set<number>(), edges = new Set<number>(), stack = [from.face];
    while (stack.length) {
      const f = stack.pop()!;
      if (faces.has(f) || !m.faceAlive(f)) continue;
      faces.add(f);
      for (const c of m.ringCorners(f)) {
        const e = m.cornerEdge(c);
        if (e < 0) continue;
        edges.add(e);
        if (isSharp(e)) continue;
        const [a, b] = m.edgePoints(e);
        for (const g of m.facesOnPair(a, b)) if (!faces.has(g)) stack.push(g);
      }
    }
    return { point: [], edge: sort(edges), face: sort(faces) };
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
