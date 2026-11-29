// src/freeform/ops/dissolve-degenerate.ts —— 溶解退化的（Blender 的 Clean Up › Degenerate Dissolve：长度是零的边塌掉、面上压扁成一条线的角剪掉）。算法只对着接口（../kernel/edit-mesh.ts）写。
// created 2026-11-28 by Claude Fable 5.2（上岸表第 14 件剩下的；user 11-28「有限溶解、溶解退化的面」）。
// 照 Blender 4.5.0 bmo_dissolve.cc 的 bmo_dissolve_degenerate_exec（源码拷在 ~/jupyter/third-party/blender-source/bmesh-operators/）。
// 两遍：① 给的边里短于 dist 的塌掉（面积是零、因为有一条边是零的面也就没了）；② 给的边上的每个角，夹它的两条边几乎叠在一起（面在这里压成了一条线）= 把这个尖从面上切下来，
//   切口那条边记成要塌——两条边一样长就直接切；一长一短先在长的那条上、离角和短边一样远的地方加一个点，再从那里切。最后把记了要塌的一起塌掉（merge.ts 的 collapseEdges）。
// 和 Blender 不一样的（照实写）：
//   · 分边之后哪一半是「原来那条边」：Blender 新长的是靠角的那一半（不带「给的边」的记号），原来的边缩到远的那一半；中层分边留的是靠边表里第一个点的那一半。
//     这里分完照 Blender 把记号对上（远的那一半带记号、靠角的不带），所以结果不看行号留给谁。
//   · 第一遍塌完，焊点时几条边并成一条的，记号跟着留下来的那一行（Blender 的记号跟着它留下的那条）；留的是哪一条两边可能不一样。只在给的边和没给的边叠成同一条时有差别。
//   · 没搬：塌的时候贴图坐标跟着塌（collapse uvs=true）——网格现在没有角上的连续的列。
// 照搬下来 Blender 也有的：只看给的边上的角，并且前一条边也在给的边里才看；三角形两条边一样长时记的是对面那条边（它本该在第一遍就被当成零长的边塌掉）。
import type { EditMesh } from "../kernel/edit-mesh.ts";
import { loopsOfEdge } from "./dissolve.ts";
import { collapseEdges } from "./merge.ts";
import { hypot } from "../../utilities/exact-math/index.ts";

type V3 = readonly [number, number, number];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: V3): number => hypot(a[0], a[1], a[2]);
const unit = (a: V3, l: number): V3 => (l > 0 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0]);

export interface DissolveDegenerateResult {
  /** 塌掉了几条边（两遍合起来记了要塌的）。 */
  readonly collapsed: number;
  /** 并掉了几个点。 */
  readonly merged: number;
  /** 切了几个尖（第二遍）。 */
  readonly ears: number;
}

/** 溶解退化的（bmo_dissolve_degenerate_exec）。dist = 短于它算零（米；Blender 的 threshold，默认 0.0001）。 */
export function dissolveDegenerate(A: EditMesh, edges: readonly number[], dist = 1e-4): DissolveDegenerateResult {
  const mark = new Set([...new Set(edges)].filter((e) => A.edgeAlive(e)));
  let collapsed = 0, merged = 0, ears = 0;
  const asc = (xs: Iterable<number>): number[] => [...xs].sort((a, b) => a - b);
  const edgeLen = (e: number): number => { const [a, b] = A.edgePoints(e); return len(sub(A.pointAt(a), A.pointAt(b))); };
  const run = (es: readonly number[]): void => { if (!es.length) return; collapsed += es.length; merged += collapseEdges(A, es).merged; };

  // ① 零长的边塌掉
  run(asc(mark).filter((e) => edgeLen(e) < dist));   // BM_edge_calc_length_squared(e) < dist_sq
  for (const e of [...mark]) if (!A.edgeAlive(e)) mark.delete(e);

  // ② 压成一条线的尖
  const collapse = new Set<number>(), tested = new Set<number>(), order = asc(mark);
  /** 这条边上的下一个角（radial_next）：照行号转圈。 */
  const radialNext = (l: number): number => { const ls = loopsOfEdge(A, A.cornerEdge(l)); return ls[(ls.indexOf(l) + 1) % ls.length]; };
  /** 在 e 上、离 v 那头 fac（0 到 1）的地方加一个点（BM_edge_split(e, v, fac)）；记号照 Blender 对上。交回新点。 */
  const splitFrom = (e: number, v: number, fac: number): number => {
    const [a, b] = A.edgePoints(e), far = a === v ? b : a, wasMark = mark.has(e);
    const q = A.splitEdges([{ edge: e, t: a === v ? fac : 1 - fac }])[0];
    mark.delete(e);
    if (wasMark) {
      const farRow = A.edgeRowsOfPair(q, far)[0];
      mark.add(farRow);
      const i = order.indexOf(e);   // 「原来那条边」现在是远的那一半：还没轮到的话，轮到时看的是它
      if (i >= 0) order[i] = farRow;
    }
    return q;
  };
  /** 把角 l 这个尖从面上切下来（BM_face_split(f, l->prev, l->next, no_double)）：切口 = 前后两个点之间的边，记成要塌。交回 l 现在的行（切完尖那一半上、在同一个点上的角）。 */
  const clip = (l: number): number => {
    const f = A.cornerFace(l), v = A.cornerPoint(l), p = A.cornerPoint(A.prevCorner(l)), n = A.cornerPoint(A.nextCorner(l));
    A.splitFaces([{ face: f, a: p, b: n }]);   // 原面的行留给 p → v → n 这一半（尖）
    ears++;
    collapse.add(A.edgeRowsOfPair(p, n)[0]);
    const now = A.cornersOfPoint(v).find((c) => A.cornerPoint(A.prevCorner(c)) === p && A.cornerPoint(A.nextCorner(c)) === n && A.ringCorners(A.cornerFace(c)).length === 3);
    if (now === undefined) throw new Error(`dissolveDegenerate: the ear at point ${v} is not there after the split`);
    return now;
  };
  for (let k = 0; k < order.length; k++) {
    const e = order[k];
    if (!A.edgeAlive(e) || !mark.has(e)) continue;
    const ls = loopsOfEdge(A, e);
    if (!ls.length) continue;
    let l = ls[0], first = l;
    do {
      if (tested.has(l)) continue;
      tested.add(l);
      const ePrev = A.cornerEdge(A.prevCorner(l)), eCur = A.cornerEdge(l);
      if (!mark.has(ePrev) || collapse.has(eCur) || collapse.has(ePrev)) continue;
      const at = A.pointAt(A.cornerPoint(l));
      const dPrev = sub(A.pointAt(A.cornerPoint(A.prevCorner(l))), at), dNext = sub(A.pointAt(A.cornerPoint(A.nextCorner(l))), at);
      const lenPrev = len(dPrev), lenNext = len(dNext);
      if (len(sub(unit(dPrev, lenPrev), unit(dNext, lenNext))) * Math.min(lenPrev, lenNext) > dist) continue;   // 两条边没有叠在一起
      let reset = false;
      if (Math.abs(lenPrev - lenNext) <= dist) {
        if (A.ringCorners(A.cornerFace(l)).length === 3) collapse.add(A.cornerEdge(A.nextCorner(l)));   // 三角形：对面那条边（本该在第一遍塌掉）
        else { l = clip(l); reset = true; }
      } else if (lenPrev < lenNext) {
        if (!(lenPrev > 0)) continue;   // 前一条边长度是零（它不在第一遍里）：没有地方加点。Blender 会在角上加一个重合的点；这里不做
        splitFrom(eCur, A.cornerPoint(l), lenPrev / lenNext);   // 在后一条边上、和前一条一样远的地方加点；然后从那里切
        l = clip(l); reset = true;
      } else {
        if (!(lenNext > 0)) continue;
        splitFrom(ePrev, A.cornerPoint(l), lenNext / lenPrev);
        l = clip(l); reset = true;
      }
      if (reset) { tested.add(l); first = l; }   // 这条边上转到哪了不好接着算：从这个角重新转一圈
    } while ((l = radialNext(l)) !== first);
  }
  run(asc(collapse).filter((e) => A.edgeAlive(e)));
  return { collapsed, merged, ears };
}
