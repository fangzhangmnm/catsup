// src/freeform/ops/loop-cut.ts —— 环切：从一条边出发走出一圈「边环」，整圈一起细分，切出来的环沿边滑到要的位置。算法只对着接口（../kernel/edit-mesh.ts）写。
// created 2026-11-28 by Claude Opus 5.5（上岸表第 13 件「切割、环切重写」）。
// 照 Blender 4.5：
//   · 走环 = bmw_EdgeringWalker_begin / _step（source/blender/bmesh/intern/bmesh_walkers_impl.cc；BMW_EDGERING_NGON 没开 = 只穿过四边形）；
//   · 切 = editmesh_loopcut.cc 的 ringsel_finish：BM_mesh_esubdivide(smooth, falloff, use_smooth_even = true, cuts, SUBD_CORNER_PATH,
//     use_single_edge = false, use_grid_fill = true, use_only_quads = false) → ./subdivide-edges.ts；
//   · 滑 = MESH_OT_loopcut_slide 这个宏后半的 TRANSFORM_OT_edge_slide（不等宽、夹住）：每个切出来的点沿它所在的那条老边，往一边的邻点走 |factor|。
//   源码拷在 ~/jupyter/third-party/blender-source/knife-loopcut/。
// 和 Blender 不一样的地方：
//   · Blender 的滑是另一个交互（变换系统），这里只搬「切完马上滑」这一种：每个切出来的点只在自己那条老边上、往两个邻点之一走；
//     两个环交叉补出来的网格里的点不滑（Blender 的边滑在那里也不好用，见 editmesh_loopcut.cc 对 #31939 的注释）。
//   · 「藏起来的不走」（BMW_FLAG_TEST_HIDDEN）没搬：算法不认识哪一列是藏。
//   · factor 的正负：正 = 往起头那条边写的第二个点那边（Blender 的正负看变换系统内部挑的那一侧）。
import type { EditMesh, MeshView } from "../kernel/edit-mesh.ts";
import { subdivideEdges, type SubdivideFalloff, type SubdivideResult } from "./subdivide-edges.ts";

export interface LoopCutOptions {
  /** 切几个环（≥ 1）。Blender number_cuts。 */
  readonly cuts?: number;
  /** 平滑（Blender smoothness，默认 0）。 */
  readonly smooth?: number;
  /** 平滑的衰减（Blender falloff，默认 inverseSquare）。 */
  readonly falloff?: SubdivideFalloff;
  /** 切完沿边滑多少（−1 到 1，0 = 不滑；Blender 边滑的 factor）。 */
  readonly factor?: number;
}

export interface LoopCutResult extends SubdivideResult {
  /** 走出来的那一圈边（切之前的行，照走的先后）。 */
  readonly ring: readonly number[];
  /** 起头那条边只有线、没有面（Blender is_edge_wire）。 */
  readonly wire: boolean;
  /** 起头那条边旁边没有一张四边形（Blender is_single：只切这一条边）。 */
  readonly single: boolean;
}

/** 这条边上的角（照面的行号升序；Blender e->l 是 radial 环上的第一个）。 */
function cornersOfEdge(A: MeshView, e: number): number[] {
  const [a, b] = A.edgePoints(e), out: number[] = [];
  for (const f of A.facesOnPair(a, b).sort((x, y) => x - y)) {
    for (const c of A.ringCorners(f)) {
      const p = A.cornerPoint(c), q = A.cornerPoint(A.nextCorner(c));
      if ((p === a && q === b) || (p === b && q === a)) { out.push(c); break; }
    }
  }
  return out;
}

/** 边环（BMW_EDGERING）：从 start 出发，隔着四边形一直走到对边，两头都走到头（闭合的环走一整圈）。交回边，照走的先后。 */
export function edgeRing(A: MeshView, start: number): number[] {
  if (!A.edgeAlive(start)) throw new Error(`edgeRing: edge ${start} is not alive`);
  const first = cornersOfEdge(A, start)[0];
  if (first === undefined) return [start];   // 只有线的边：只有它自己
  const faceLen = (c: number) => A.ringCorners(A.cornerFace(c)).length;
  const radial = (c: number) => A.cornersAcross(c)[0] ?? c;   // 破口的边：radial_next 是它自己
  const next2 = (c: number) => A.nextCorner(A.nextCorner(c));
  const edgeOf = (c: number) => A.cornerEdge(c);
  const check = (e: number) => { const [a, b] = A.edgePoints(e), n = A.facesOnPair(a, b).length; return n === 1 || n === 2; };   // 破口或流形
  let visit = new Set<number>([edgeOf(first)]);
  let stack: number[] = [first];
  /** bmw_EdgeringWalker_step：出栈一个角，交回它的边；能往前就压下一个。 */
  const step = (): number => {
    const c = stack.pop()!, e = edgeOf(c);
    if (!check(e)) return e;   // 非流形的边上可以起头，但不往外走
    let l = next2(radial(c));
    if (faceLen(l) !== 4 || !check(edgeOf(l))) l = next2(c);
    if (faceLen(l) === 4 && check(edgeOf(l)) && !visit.has(edgeOf(l))) { stack.push(l); visit.add(edgeOf(l)); }
    return e;
  };
  // 倒带：先往一头走到底，记住最后一个
  let last = first;
  while (stack.length) { last = stack[stack.length - 1]; step(); }
  if (faceLen(last) !== 4) last = radial(last);
  visit = new Set<number>([edgeOf(last)]);
  stack = [last];
  const out: number[] = [];
  while (stack.length) out.push(step());
  return out;
}

/** 每条环上的边哪一头算「A 边」：相邻两条在同一张四边形里相对，A 头和 A 头之间有一条边；起头那条边的 A 头 = 它写的第一个点。 */
export function ringSides(A: MeshView, ring: readonly number[], start: number): Map<number, number> {   // 2026-12-02：环切工具悬停的引导线也问这一处（方向只有这一份判法）
  const side = new Map<number, number>();
  if (!ring.length) return side;
  side.set(ring[0], A.edgePoints(ring[0])[0]);
  for (let i = 1; i < ring.length; i++) {
    const prev = ring[i - 1], cur = ring[i], pa = side.get(prev)!;
    const [x, y] = A.edgePoints(prev), [u, v] = A.edgePoints(cur);
    const shared = A.facesOnPair(x, y).filter((f) => A.facesOnPair(u, v).includes(f));
    let a = u;
    if (shared.length) {
      const r = A.ringPoints(shared[0]), i0 = r.indexOf(pa), n = r.length;
      const nb = [r[(i0 + 1) % n], r[(i0 + n - 1) % n]];
      a = nb.includes(u) ? u : nb.includes(v) ? v : u;
    }
    side.set(cur, a);
  }
  if (side.get(start) !== A.edgePoints(start)[0]) for (const e of ring) { const [a, b] = A.edgePoints(e); side.set(e, side.get(e) === a ? b : a); }
  return side;
}

/** 环切（ringsel_finish + 边滑）。start 不是活的边 = 抛。 */
export function loopCut(A: EditMesh, start: number, o: LoopCutOptions = {}): LoopCutResult {
  const cuts = o.cuts ?? 1, factor = o.factor ?? 0;
  if (!(factor >= -1 && factor <= 1)) throw new Error(`loop_cut: factor ${factor} must be from -1 to 1`);
  const ring = edgeRing(A, start);
  const [sa, sb] = A.edgePoints(start);
  const startFaces = A.facesOnPair(sa, sb);
  const wire = startFaces.length === 0;
  const single = wire || !startFaces.some((f) => A.ringCorners(f).length === 4);
  const side = ringSides(A, ring, start);
  const ends = new Map(ring.map((e) => [e, A.edgePoints(e)] as const));
  const r = subdivideEdges(A, ring, { cuts, smooth: o.smooth ?? 0, smoothFalloff: o.falloff ?? "inverse_square", smoothEven: true, corner: "path", singleEdge: false, gridFill: true, onlyQuads: false });
  if (factor !== 0) {
    const rows: number[] = [], at: number[] = [];
    for (const e of ring) {
      const pts = r.splitPoints.get(e);
      if (!pts?.length) continue;
      const [first, second] = ends.get(e)!, a = side.get(e)!;
      const chain = a === first ? [first, ...pts, second] : [second, ...[...pts].reverse(), first];
      const P = chain.map((p) => A.pointAt(p));
      for (let k = 1; k < chain.length - 1; k++) {
        const to = factor > 0 ? P[k + 1] : P[k - 1], f = Math.abs(factor);
        rows.push(chain[k]); at.push(P[k][0] + (to[0] - P[k][0]) * f, P[k][1] + (to[1] - P[k][1]) * f, P[k][2] + (to[2] - P[k][2]) * f);
      }
    }
    if (rows.length) A.movePoints(rows, at);
  }
  return { ...r, ring, wire, single };
}
