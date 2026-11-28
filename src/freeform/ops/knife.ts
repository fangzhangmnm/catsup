// src/freeform/ops/knife.ts —— 切割（刀）：给一张「刀网」（刀点 + 刀线，每条刀线说它在哪张面里），在网格上落刀。算法只对着接口（../kernel/edit-mesh.ts）写。
// created 2026-11-28 by Claude Opus 5.5（上岸表第 13 件「切割、环切重写」）。
// 照 Blender 4.5 editmesh_knife.cc 的 knife_make_cuts / knife_make_face_cuts 搬（源码拷在 ~/jupyter/third-party/blender-source/knife-loopcut/）：
//   ① 落在老边上的刀点按离这条边第一个点的远近排好，在老边上一刀一刀切开（BM_edge_split）；
//   ② 每张面：刀线的两头没有点就新建（面里的刀点），两头之间没有边就建一条线；已经是这张面的边 = 不管；
//   ③ 孤岛连出去（BM_face_split_edgenet_connect_islands）→ 拿网切面（BM_face_split_edgenet）；
//   ④ 刀新建的线切完还只是线（没成面的边）= 删掉（「Remove dangling edges」）。线删了，两头的点留着（BM_edge_kill 不删点，同 Blender）。
// 刀网怎么来的（屏幕上点、沿着屏幕上的直线穿过哪些面、挡没挡住）是刀那个工具的事，不归这里；这里只管「这张网落下去」。
// 和 Blender 不一样的地方：落在边上的刀点直接给 t（Blender 给位置再算比例）；面里的刀点给位置（米）。
import type { EditMesh } from "../kernel/edit-mesh.ts";
import { connectIslands, faceSplitEdgenet } from "./face-split-edgenet.ts";

/** 刀点：在一个老点上 / 在一条老边上 t 处（从这条边写的第一个点量，0 < t < 1）/ 在一张面里（米）。 */
export type KnifeVert =
  | { readonly point: number }
  | { readonly edge: number; readonly t: number }
  | { readonly face: number; readonly at: readonly [number, number, number] };
/** 刀线：两头是第几个刀点、在哪张面里（Blender kfe->basef）。 */
export interface KnifeEdge { readonly a: number; readonly b: number; readonly face: number }
export interface KnifeNet { readonly verts: readonly KnifeVert[]; readonly edges: readonly KnifeEdge[] }

export interface KnifeResult {
  /** 每个刀点落成的点（没用上的 = −1）。 */
  readonly points: readonly number[];
  /** 刀落下去之后留着的刀线（成了面的边），和它在哪张面里切的。 */
  readonly cutEdges: readonly { readonly edge: number; readonly face: number }[];
  /** 孤岛连出去补的线。 */
  readonly bridges: readonly number[];
  /** 切出来的面（每张被切的面换成的那几张）。 */
  readonly faces: readonly number[];
}

/** 这个刀点在不在这张面上（点在圈上 / 边是这张面的边 / 就是这张面）。 */
function vertOnFace(A: EditMesh, v: KnifeVert, f: number): boolean {
  if ("point" in v) return A.ringPoints(f).includes(v.point);
  if ("edge" in v) { const [a, b] = A.edgePoints(v.edge); return A.facesOnPair(a, b).includes(f); }
  return v.face === f;
}

/** 落刀（knife_make_cuts）。网不对（刀点不是活的、t 不在 (0, 1)、刀线的两头不在它说的那张面上、两头是同一个刀点）= 抛，抛之前一格不写。 */
export function knifeCut(A: EditMesh, net: KnifeNet): KnifeResult {
  const { verts, edges } = net;
  verts.forEach((v, i) => {
    if ("point" in v) { if (!A.pointAlive(v.point)) throw new Error(`knife: verts[${i}]: point ${v.point} is not alive`); }
    else if ("edge" in v) {
      if (!A.edgeAlive(v.edge)) throw new Error(`knife: verts[${i}]: edge ${v.edge} is not alive`);
      if (!(v.t > 0 && v.t < 1)) throw new Error(`knife: verts[${i}]: t ${v.t} must be between 0 and 1`);
    } else {
      if (!A.faceAlive(v.face)) throw new Error(`knife: verts[${i}]: face ${v.face} is not alive`);
      if (!v.at.every((x) => Number.isFinite(x))) throw new Error(`knife: verts[${i}]: position is not finite`);
    }
  });
  edges.forEach((e, i) => {
    if (!(Number.isInteger(e.a) && Number.isInteger(e.b) && e.a >= 0 && e.b >= 0 && e.a < verts.length && e.b < verts.length)) throw new Error(`knife: edges[${i}]: ends ${e.a}, ${e.b} are not verts`);
    if (e.a === e.b) throw new Error(`knife: edges[${i}]: both ends are verts[${e.a}]`);
    if (!A.faceAlive(e.face)) throw new Error(`knife: edges[${i}]: face ${e.face} is not alive`);
    for (const k of [e.a, e.b]) if (!vertOnFace(A, verts[k], e.face)) throw new Error(`knife: edges[${i}]: verts[${k}] is not on face ${e.face}`);
  });

  const pointOf: number[] = verts.map((v) => ("point" in v ? v.point : -1));
  // ① 老边上的刀点：按 t 排好一刀一刀切（原来那一行留给靠第一个点的那一半，剩下的接着切）
  const byEdge = new Map<number, { k: number; t: number }[]>();
  verts.forEach((v, k) => { if ("edge" in v && edges.some((e) => e.a === k || e.b === k)) { const l = byEdge.get(v.edge) ?? []; l.push({ k, t: v.t }); byEdge.set(v.edge, l); } });
  for (const [e, list] of byEdge) {
    list.sort((x, y) => x.t - y.t);
    const [, last] = A.edgePoints(e);
    let from = A.edgePoints(e)[0], tFrom = 0, prevT = -1, prevPoint = -1;
    for (const { k, t } of list) {
      if (t === prevT) { pointOf[k] = prevPoint; continue; }   // 同一个位置的两个刀点 = 同一个点
      const row = A.edgeRowsOfPair(from, last)[0], [a] = A.edgePoints(row), fac = (t - tFrom) / (1 - tFrom);
      const p = A.splitEdges([{ edge: row, t: a === from ? fac : 1 - fac }])[0];
      pointOf[k] = p; from = p; tFrom = t; prevT = t; prevPoint = p;
    }
  }

  // ② ③ ④ 一张一张面
  const byFace = new Map<number, KnifeEdge[]>();
  for (const e of edges) { const l = byFace.get(e.face) ?? []; l.push(e); byFace.set(e.face, l); }
  const cutEdges: { edge: number; face: number }[] = [], bridges: number[] = [], faces: number[] = [];
  for (const [f, list] of byFace) {
    if (!A.faceAlive(f)) continue;
    const ringPairs = new Set(A.ringCorners(f).map((c) => A.cornerEdge(c)));
    const arr: number[] = [], created = new Set<number>();
    for (const ke of list) {
      for (const k of [ke.a, ke.b]) if (pointOf[k] < 0) { const v = verts[k] as { at: readonly number[] }; pointOf[k] = A.addPoints(v.at)[0]; }   // BM_vert_create
      const pa = pointOf[ke.a], pb = pointOf[ke.b];
      if (pa === pb) continue;
      const have = A.edgeRowsOfPair(pa, pb)[0];
      let e: number;
      if (have !== undefined) { if (ringPairs.has(have)) continue; e = have; }   // 已经是这张面的边 = 不管（Blender：Shouldn't happen, but in this case just ignore）
      else { e = A.addEdges([[pa, pb]]).rows[0]; created.add(e); }
      if (!arr.includes(e)) arr.push(e);
    }
    if (!arr.length) continue;
    const isl = connectIslands(A, f, arr);
    const mine = new Set(isl.net.filter((e) => created.has(e) || !arr.includes(e)));   // 刀建的线（拆点时重建过的也算）
    const made = faceSplitEdgenet(A, f, [...isl.net, ...isl.added]);
    faces.push(...made);
    bridges.push(...isl.added);
    for (const e of isl.net) {
      if (!A.edgeAlive(e)) continue;
      const [a, b] = A.edgePoints(e);
      if (mine.has(e) && !A.facesOnPair(a, b).length) A.deleteEdges([e]);   // Remove dangling edges
      else cutEdges.push({ edge: e, face: f });
    }
  }
  return {
    points: pointOf.map((p) => (p >= 0 && A.pointAlive(p) ? p : -1)),
    cutEdges: cutEdges.filter((x) => A.edgeAlive(x.edge)),
    bridges: bridges.filter((e) => A.edgeAlive(e)),
    faces: faces.filter((x) => A.faceAlive(x)),
  };
}
