// src/freeform/ops/duplicate.ts —— 复制（Blender 的 Duplicate）：给的点、边、面在同一份网格里各抄一份，叠在原处，和原来的不连着。不挪、不碰选区：挪归命令，选区归命令那一层的胶水。
// created 2026-12-02 by Claude Fable 5.2（user 12-02：「同一个mesh内部图元的的duplicate……应该就是自由建模引擎的事情」「参考blender，命令名字接口也参考blender」）。算法只对着接口（../kernel/edit-mesh.ts）写。
// 照 Blender 4.5 的 bmo_duplicate_exec → bmo_mesh_copy（source/blender/bmesh/operators/bmo_dupe.cc；源码拷在 ~/jupyter/third-party/blender-source/extrude-inset/）搬，三段的先后和那边对齐：
//   ① 给的点，照行号的先后，一个抄一个。
//   ② 给的边，照行号的先后：两头的点还没抄的先抄（先写的那一头在前），再抄边。
//   ③ 给的面，照行号的先后：一圈上还没抄的点先抄，一圈上还没抄的边再抄（都照环的先后），再抄面。
//   所以给了面不用再给它的边和点、给了边不用再给它的两头；新行的先后 = Blender 新建的先后。
//   值：点、边、面、角上的列都照原来的抄（BM_elem_attrs_copy）——点经 copyPoints、边经「新点之间的边照着老点之间的那条」、面和角经 buildFaces 的 { from }。
//   边写的先后（use_edge_flip_from_face，editmesh 的复制开着；Blender #62487）：原来那条边上正好一张面、那张面顺着这条边写的先后走 = 抄出来的边两头倒过来写；
//     不然和原来的一样。为的是只抄了边界上的边再挤出时，挤出来的面法向和原来的面连得上（挤出里单独的边的绕向看边写的先后）。
// dest（抄到另一份网格）不在这个文件：两份网格的表之间照数抄，是懂表的那一层的事（../kernel/edit-mesh-on-asset.ts 的 copyRowsAcross；部件引擎工单第 9 刀），哪些行跟着走用这里的 duplicateClosure。
// 没搬：boundary_map / isovert_map 两个输出（只有挤出用，挤出在 extrude.ts 里自己算）；
//   use_select_history（Active Selection 跟到抄出来的那一个）归命令那一层的胶水。
import type { EditMesh, FaceHow, MeshView } from "../kernel/edit-mesh.ts";

export interface DuplicateInput { readonly faces: readonly number[]; readonly edges: readonly number[]; readonly points: readonly number[] }
/** 一一对上：sources[i] 抄出来的是 copies[i]（Blender 的 vert_map / edge_map / face_map），照新建的先后。 */
export interface DuplicateMap { readonly sources: readonly number[]; readonly copies: readonly number[] }
export interface DuplicateResult { readonly points: DuplicateMap; readonly edges: DuplicateMap; readonly faces: DuplicateMap }

/** 给的点、边、面带着谁一起走（上面的 ①②③），照新建的先后：面带着它一圈的点和边，边带着两头的点。只读。
 *  同一份网格里的复制、抄到另一个定义（mesh.duplicate 的 dest，部件引擎工单第 9 刀）共用这一份。 */
export function duplicateClosure(A: MeshView, input: DuplicateInput): { readonly points: number[]; readonly edges: number[]; readonly faces: number[] } {
  const rising = (xs: readonly number[]): number[] => [...xs].sort((x, y) => x - y);
  const pointSrc: number[] = [], pointDone = new Set<number>();
  const takePoint = (p: number): void => { if (!pointDone.has(p)) { pointDone.add(p); pointSrc.push(p); } };
  const edgeSrc: number[] = [], edgeDone = new Set<number>();
  const takeEdge = (e: number): void => { if (e >= 0 && !edgeDone.has(e)) { edgeDone.add(e); edgeSrc.push(e); } };
  const faceSrc = rising(input.faces);

  for (const p of rising(input.points)) takePoint(p);                                     // ①
  for (const e of rising(input.edges)) { const [a, b] = A.edgePoints(e); takePoint(a); takePoint(b); takeEdge(e); }   // ②
  for (const f of faceSrc) {                                                              // ③
    const corners = A.ringCorners(f);
    for (const c of corners) takePoint(A.cornerPoint(c));
    for (const c of corners) takeEdge(A.cornerEdge(c));
  }
  return { points: pointSrc, edges: edgeSrc, faces: faceSrc };
}

/** 复制 = bmo_duplicate_exec（同一份网格里）。行号不是活的、给了两遍 = 命令那一层查（这里不再查）。 */
export function duplicate(A: EditMesh, input: DuplicateInput): DuplicateResult {
  const { points: pointSrc, edges: edgeSrc, faces: faceSrc } = duplicateClosure(A, input);

  const pointCopies = A.copyPoints(pointSrc), m = new Map(pointSrc.map((p, i) => [p, pointCopies[i]] as const));
  // 边：两头的先后照 use_edge_flip_from_face
  const pairs = edgeSrc.map((e) => {
    const [a, b] = A.edgePoints(e), fs = A.facesOnPair(a, b);
    const ring = fs.length === 1 ? A.ringPoints(fs[0]) : null, i = ring ? ring.indexOf(a) : -1;
    const flip = ring !== null && i >= 0 && ring[(i + 1) % ring.length] === b;   // BM_edge_is_boundary(e) && e->l->v == e->v1
    return flip ? [m.get(b)!, m.get(a)!] as const : [m.get(a)!, m.get(b)!] as const;
  });
  const edgeCopies = A.addEdges(pairs).rows;
  // 面：一圈新点，边都已经在了（不该再补出新的边）
  const built = A.buildFaces(faceSrc.map((f) => A.ringPoints(f).map((p) => m.get(p)!)), faceSrc.map((f): FaceHow => ({ from: f })));
  if (built.edges.length) throw new Error(`duplicate: copying ${faceSrc.length} faces added ${built.edges.length} edges that were not copied first`);
  return { points: { sources: pointSrc, copies: pointCopies }, edges: { sources: edgeSrc, copies: edgeCopies }, faces: { sources: faceSrc, copies: built.faces } };
}
