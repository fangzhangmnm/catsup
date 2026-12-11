// src/freeform/ops/position-adjust/flatten.ts —— 拍平（投到平面；正式名拍平，昵称二向箔，user 12-03 定）。照 LoopTools Flatten（flatten_get_input / calculate_plane / flatten_project）。
// created 2026-12-02 by Claude Opus 5.5（UX 表第 47 件第一轮）。
// 和 LoopTools 不一样 / 多出来的：
//   ① 平面的法向可以直接给一个方向（S X 0 就是给 [1, 0, 0]；LoopTools 的 View = 工具把视线方向递进来）；
//   ② 可以给平面过哪一点（origin，「压到哪」）；没给 = 每一块的重心（LoopTools 的 com）；
//   ③ groups = "together" 时所有点算一块（Blender S X 0 的样子）；"connected"（默认，LoopTools）= 按给的边连成的块各压各的；
//   ④ LoopTools 的 restriction = bounding_box 没搬（它的源码里那一支其实什么都不做：两支都 append 同一份）；lock x/y/z 没搬（见设计页）。
import type { EditMesh } from "../../kernel/edit-mesh.ts";
import { applyMoves, at, bestFitPlane, centroid, dot, groupsByEdges, len, pointNormal, scale, sub, unit, type AdjustResult, type Moves, type V3 } from "./shared.ts";

export type FlattenPlane = "best_fit" | "normal" | V3;
export interface FlattenOptions {
  readonly plane: FlattenPlane;
  readonly origin?: V3;
  readonly groups: "connected" | "together";
  readonly influence: number;
}

export function flatten(m: EditMesh, points: readonly number[], edges: readonly number[], o: FlattenOptions): AdjustResult {
  const groups = o.groups === "together" ? (points.length ? [[...points]] : []) : groupsByEdges(m, points, edges);
  const moves: Moves = new Map();
  let skipped = 0;
  for (const g of groups) {
    // LoopTools check_loops：至少三个点、不全叠在一起。给了方向时一个点、两个点也压得出来（S X 0 对一个点照样有意义），只要求有点
    const custom = Array.isArray(o.plane);
    if (!custom && (g.length < 3 || g.every((p) => len(sub(at(m, p), at(m, g[0]))) <= 1e-6))) { skipped++; continue; }
    let center: V3, normal: V3;
    if (o.plane === "best_fit") ({ center, normal } = bestFitPlane(g.map((p) => at(m, p))));
    else if (o.plane === "normal") {   // LoopTools：点法向平均再归一
      center = centroid(m, g);
      const s: V3 = [0, 0, 0];
      for (const p of g) { const n = pointNormal(m, p); s[0] += n[0]; s[1] += n[1]; s[2] += n[2]; }
      normal = unit(s);
    } else { center = centroid(m, g); normal = unit(o.plane); }
    if (len(normal) === 0) { skipped++; continue; }
    if (o.origin) center = o.origin;
    for (const p of g) { const q = at(m, p); moves.set(p, sub(q, scale(normal, dot(sub(q, center), normal)))); }
  }
  return { moved: applyMoves(m, moves, o.influence), skipped };
}
