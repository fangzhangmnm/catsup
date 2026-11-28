// src/freeform/ops/delete.ts —— 删（不溶解；mesh.deleteElements 的几何那一段）。算法只对着接口（../kernel/edit-mesh.ts）写。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十六刀「几何引擎收窄·上」）：从 src/freeform/commands.ts 的 deleteRule 原样搬来。
// edited 2026-11-28 by Claude Opus 5.5：照 Blender 重写（设计 ai-docs/20261127-freeform-modeling/20261128-delete-like-blender-design.md；user 总账 1.946、1.949–1.951）。
//   往上连带（删边先删走它的面、删点先删它的边）归中层；这里只管每种删法往下清什么。
import type { EditMesh } from "../kernel/edit-mesh.ts";

/**
 * 删（不溶解）。影响范围 = 形成被删的面的那些边和点；范围里这次没有面走的边、没有边连着的点清掉，范围外的不碰（人留着的没有面的线活着）。
 *   删面 = 删这些面，清范围（一圈边、一圈点）。   （Blender 删除菜单的 Faces）
 *   删边 = 删这些边（走它们的面一起没了，那些面别的边留着），只清两头孤立的点。   （Edges）
 *   删点 = 删这些点（连着的边、面一起没了），不清理。   （Vertices）
 * 一次可以三样都有：照面、边、点的先后各做各的；前面删掉了的跳过。
 */
export function deleteElements(A: EditMesh, faces: readonly number[], edges: readonly number[], points: readonly number[]): void {
  const fs = [...new Set(faces)].filter((f) => A.faceAlive(f));
  if (fs.length) {
    const rangeP = new Set<number>(), rangeE = new Set<number>();
    for (const f of fs) for (const c of A.ringCorners(f)) { rangeP.add(A.cornerPoint(c)); const e = A.cornerEdge(c); if (e >= 0) rangeE.add(e); }
    A.deleteFaces(fs);
    A.dropUnused([...rangeP].filter((p) => A.pointAlive(p)), [...rangeE].filter((e) => A.edgeAlive(e)));
  }
  const es = [...new Set(edges)].filter((e) => A.edgeAlive(e));
  if (es.length) {
    const ends = new Set<number>();
    for (const e of es) for (const p of A.edgePoints(e)) ends.add(p);
    A.deleteEdges(es);
    A.dropUnused([...ends].filter((p) => A.pointAlive(p)), []);
  }
  const ps = [...new Set(points)].filter((p) => A.pointAlive(p));
  if (ps.length) A.deletePoints(ps);
}
