// src/freeform/ops/transform.ts —— 挪、转、缩选着的点、边、面（mesh.transform 的几何那一段）。算法只对着接口（../kernel/edit-mesh.ts）写。
// created 2026-12-05 by Claude Fable 5.2（部件引擎工单第 5 刀；提案 ai-docs/20261205-selection-broadcasting-interface-proposal.md）。
// 两样知识住在这里：
//   ① 点、边、面 → 跟着动的点（selection cohomology 往低维读一次：边 → 两头的点，面 → 一圈的点）。命令这一边只有这一份；
//      工具那几处（tools/layer-points.ts 的 pointsOf 等，对着只读的入口写的）还没收过来 = 上岸表第 142 件剩下的。
//   ② 一块变换作用到点上 = 一个 3×4 的矩阵乘上去；矩阵由命令那一层拼（旋转的式子在元婴的摆放那一份，这个目录只许认接口，够不着它）。
import type { EditMesh } from "../kernel/edit-mesh.ts";
import { transformPoints } from "./transform-points.ts";

/** 点、边、面 → 跟着动的点的行号（升序、不重）。 */
export function pointsOfElements(m: EditMesh, points: readonly number[], edges: readonly number[], faces: readonly number[]): number[] {
  const out = new Set<number>(points);
  for (const e of edges) { const [a, b] = m.edgePoints(e); out.add(a); out.add(b); }
  for (const f of faces) for (const p of m.ringPoints(f)) out.add(p);
  return [...out].sort((a, b) => a - b);
}

/** 挪、转、缩这几个点、边、面：xform = 那一块变换拼成的 3×4 矩阵（行优先、米；命令那一层拼，见 ../commands.ts 的 affineOf）。没有东西 = 什么都不做。 */
export function transformElements(m: EditMesh, points: readonly number[], edges: readonly number[], faces: readonly number[], xform: readonly number[]): void {
  const rows = pointsOfElements(m, points, edges, faces);
  if (rows.length) transformPoints(m, rows, xform);
}
