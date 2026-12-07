// src/utilities/topology/selection-cohomology.ts —— selection cohomology 往高维的那一半：选着的点、边、面 → 整个被围住的边、面。
// created 2026-12-06 by Claude Fable 5.2。
// user 2026-12-06：「整张被围住才带上」「共用吧。是否应该放拓扑小库？小库应该是对数据结构无知的」。
//
// 规矩（「整个被围住才带上」；Blender 的 selection flush、Maya 的 Convert Selection › To Contained Faces 是同一条）：
//   · 一条边算带上 = 它自己选着，或者它的两头都是选着的点。
//   · 一张面算带上 = 它自己选着，或者它的每一条边都算带上。
// 只往高维推：选着的边不会让它的两头算成「选着的点」（两条选着的边夹着的第三条边不带上；Blender 的边模式也是这样）。
// 往低维的那一半（面带上它的边和点、边带上两头）不在这里。
//
// 不认识网格怎么存：进来的是一个只有四个问法的东西（Cells）和三串编号，出去的是两串编号。不看坐标。
// 代价跟着整份走（每条边、每张面看一遍）。

/** 一份由点、边、面搭起来的东西，只回答谁围着谁。编号是什么（行号、下标）归叫的人。 */
export interface Cells {
  /** 全部的边。 */
  edges(): Iterable<number>;
  /** 全部的面。 */
  faces(): Iterable<number>;
  /** 一条边的两头。 */
  edgePoints(e: number): readonly [number, number];
  /** 围着一张面的每一条边（有洞的面：外圈和洞的边都算）。一条都没有 = 这张面不会被带上。 */
  faceEdges(f: number): Iterable<number>;
}
export interface SelectedCells { readonly points: Iterable<number>; readonly edges: Iterable<number>; readonly faces: Iterable<number> }

/** 被选着的东西整个围住的边和面（包括本来就选着的），照 Cells 交出来的先后。 */
export function containedCells(K: Cells, selected: SelectedCells): { readonly edges: number[]; readonly faces: number[] } {
  const points = new Set(selected.points), edgeIn = new Set(selected.edges), faceIn = new Set(selected.faces);
  const edges: number[] = [], has = new Set<number>();
  for (const e of K.edges()) {
    let take = edgeIn.has(e);
    if (!take && points.size) { const [a, b] = K.edgePoints(e); take = points.has(a) && points.has(b); }
    if (take) { has.add(e); edges.push(e); }
  }
  const faces: number[] = [];
  for (const f of K.faces()) {
    let take = faceIn.has(f);
    if (!take && has.size) {
      let n = 0, all = true;
      for (const e of K.faceEdges(f)) { n++; if (!has.has(e)) { all = false; break; } }
      take = all && n > 0;
    }
    if (take) faces.push(f);
  }
  return { edges, faces };
}
