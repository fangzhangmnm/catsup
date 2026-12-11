// src/freeform/ops/delete.ts —— 删（不溶解；mesh.delete_elements 的几何那一段）。算法只对着接口（../kernel/edit-mesh.ts）写。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十六刀「几何引擎收窄·上」）：从 src/freeform/commands.ts 的 deleteRule 原样搬来。
// edited 2026-11-28 by Claude Opus 5.5：照 Blender 重写（设计 ai-docs/20261127-freeform-modeling/20261128-delete-like-blender-design.md；user 总账 1.946、1.949–1.951）。
//   往上连带（删边先删走它的面、删点先删它的边）归中层；这里只管每种删法往下清什么。
// edited 2026-11-28 by Claude Fable 5.2（user 11-28「删除相关的其他东西做完」）：加 Blender 删除菜单剩下的两项（only：只删边和面 / 只删面，都不往下清）和「删松散的」。
//   对着 Blender 4.5.0 的 bmesh_delete.cc（BM_mesh_delete_hflag_context）和 editmesh_tools.cc（edbm_delete_exec / edbm_delete_loose_exec），源码拷在 ~/jupyter/third-party/blender-source/delete-cleanup/。
//   菜单上另外两项不在这里：删边环 = 溶解边带「连带溶点」和「先切成尖」（edbm_delete_edgeloop_exec 就是这么叫的；dissolve.ts 的 dissolveEdges）；塌陷边和面 = merge.ts 的 collapseEdges。
import type { EditMesh } from "../kernel/edit-mesh.ts";

/**
 * 删（不溶解）。影响范围 = 形成被删的面的那些边和点；范围里这次没有面走的边、没有边连着的点清掉，范围外的不碰（人留着的没有面的线活着）。
 *   删面 = 删这些面，清范围（一圈边、一圈点）。   （Blender 删除菜单的 Faces）
 *   删边 = 删这些边（走它们的面一起没了，那些面别的边留着），只清两头孤立的点。   （Edges）
 *   删点 = 删这些点（连着的边、面一起没了），不清理。   （Vertices）
 * 一次可以三样都有：照面、边、点的先后各做各的；前面删掉了的跳过。
 */
export function deleteElements(A: EditMesh, faces: readonly number[], edges: readonly number[], points: readonly number[], only = false): void {
  if (only) {
    // 只删、不往下清（Blender 的 Only Faces = DEL_ONLYFACES：只删面；Only Edges & Faces = DEL_EDGESFACES：只删边，走它们的面跟着没了）。留下的边和点都在。
    const fs = [...new Set(faces)].filter((f) => A.faceAlive(f));
    if (fs.length) A.deleteFaces(fs);
    const es = [...new Set(edges)].filter((e) => A.edgeAlive(e));
    if (es.length) A.deleteEdges(es);
    return;
  }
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

/**
 * 分出来之后原处的删法（Blender 的 Separate：mesh_separate_tagged 里 bmesh 的 delete geom=… context=DEL_FACES，bmesh_delete.cc 的 BMO_mesh_delete_oflag_context）。
 * created 2026-12-06 by Claude Fable 5.2（user 12-06：做成组件「整张被围住才带上」，命令 mesh.separate）。
 *   给的 = 带走的那些面、边、点（已经往低维收过：面的边和点、边的两头都在里面）。
 *   删给的面；给的边里留下来的面还走着的不删；给的点里留下来的边还连着的不删。没给的一样都不碰。
 * 和删除菜单的那一条（上面的 deleteElements）不一样：删边不带走它旁边没给的面。
 */
export function separateRemove(A: EditMesh, faces: readonly number[], edges: readonly number[], points: readonly number[]): void {
  const fs = [...new Set(faces)].filter((f) => A.faceAlive(f));
  if (fs.length) A.deleteFaces(fs);
  A.dropUnused([...new Set(points)].filter((p) => A.pointAlive(p)), [...new Set(edges)].filter((e) => A.edgeAlive(e)));
}

/** 走这条边的角有几个（边上有几张面）。 */
const loopCount = (A: EditMesh, e: number): number => { const [a, b] = A.edgePoints(e); return [...A.cornersOfPoint(a), ...A.cornersOfPoint(b)].filter((c) => A.cornerEdge(c) === e).length; };

/**
 * 删松散的（Blender 的 Clean Up › Delete Loose，edbm_delete_loose_exec）：给的这些里，只删「松散」的那些。照面、边、点的先后，后一种看前一种删完的样子。
 *   面：每条边都只有它一张面走（bm_face_is_loose）= 和别的面不共边。照删面删（范围里没人用了的边和点一起清）。
 *   边：没有面走。照删边删（两头孤立了的点一起清）。
 *   点：没有边连着。
 * 交回各删了几个（给的里面的；连带清掉的不算）。
 */
export function deleteLoose(A: EditMesh, faces: readonly number[], edges: readonly number[], points: readonly number[]): { readonly faces: number; readonly edges: number; readonly points: number } {
  const fs = [...new Set(faces)].filter((f) => A.faceAlive(f) && A.ringCorners(f).every((c) => loopCount(A, A.cornerEdge(c)) === 1));
  if (fs.length) deleteElements(A, fs, [], []);
  const es = [...new Set(edges)].filter((e) => A.edgeAlive(e) && loopCount(A, e) === 0);
  if (es.length) deleteElements(A, [], es, []);
  const ps = [...new Set(points)].filter((p) => A.pointAlive(p) && !A.edgesOfPoint(p).length);
  if (ps.length) A.deletePoints(ps);
  return { faces: fs.length, edges: es.length, points: ps.length };
}
