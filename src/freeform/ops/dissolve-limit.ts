// src/freeform/ops/dissolve-limit.ts —— 有限溶解（Blender 的 Limited Dissolve：几乎共面的面并起来、几乎在一条直线上的点去掉）。算法只对着接口（../kernel/edit-mesh.ts）写。
// created 2026-11-28 by Claude Fable 5.2（上岸表第 14 件剩下的；user 11-28「有限溶解、溶解退化的面」）。
// 照 Blender 4.5.0 bmesh_decimate_dissolve.cc 的 BM_mesh_decimate_dissolve_ex（bmo_dissolve_limit_exec 只是把参数递过去；
//   源码拷在 ~/jupyter/third-party/blender-source/delete-cleanup/）；函数名后注 Blender 原名。
// 和 Blender 不一样的（照实写）：
//   · 并面时 Blender 先留着中间的边和点、边这一遍做完再把「这一遍里变成没有面的边」和它两头没边了的点清掉；中层的并面当场去掉，所以没有那一遍清理。
//     本来就没有面的边不会被碰（Blender 先给它们记号，也是不碰）。
//   · 分界里的「贴图坐标不连着」（BMO_DELIM_UV）没搬：网格现在没有角上的连续的列。接缝 / 棱 / 材质这三种要读列，这里不认识列，由叫的人包成 isDelimiter 交进来。
//   · 堆里代价一样时谁先出来：Blender 看它的堆怎么摆；这里先进的先出。
//   · 并不了的（中层的问法说不行：两张面除了共着的边还碰着别的点、点上有面不走那两条边……）= 当这一处做不了，同 Blender 的做不了（代价记成做不了、接着做别的）。
//     中层拒的情形和 Blender 的 BM_faces_join_pair / BM_vert_collapse_edge 拒的不完全一样（中层拒得多一点）。
//   · 点的代价里「点上的一条边」（v->e）：Blender 取它链表里的那一条；这里取行号最小的那条。正好两条边、两边各一张面的点上，两条边夹的是同两张面，结果一样。
// 照搬下来 Blender 也有的：角度上限封顶在 90 度；先并面、再去点，去点时每去一个重新量它两头的点。
import type { EditMesh } from "../kernel/edit-mesh.ts";
import { angle, faceNormal, loopsOfEdge } from "./dissolve.ts";
import { cos, hypot } from "../../utilities/exact-math/index.ts";

type V3 = readonly [number, number, number];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const HALF_PI = Math.PI / 2;
/** 做不了（COST_INVALID = FLT_MAX）。 */
const INVALID = Number.MAX_VALUE;
const FLT_EPSILON = 1.1920929e-7;

/** 小顶堆，能改代价、能拿掉（BLI_heap）。代价一样 = 先进的先出。 */
interface Node { cost: number; readonly id: number; readonly seq: number; pos: number }
class Heap {
  private readonly a: Node[] = [];
  private seq = 0;
  private less(x: Node, y: Node): boolean { return x.cost < y.cost || (x.cost === y.cost && x.seq < y.seq); }
  private swap(i: number, j: number): void { const a = this.a, t = a[i]; a[i] = a[j]; a[j] = t; a[i].pos = i; a[j].pos = j; }
  private up(i: number): void { while (i > 0) { const p = (i - 1) >> 1; if (!this.less(this.a[i], this.a[p])) break; this.swap(i, p); i = p; } }
  private down(i: number): void {
    for (;;) {
      const l = 2 * i + 1, r = l + 1; let m = i;
      if (l < this.a.length && this.less(this.a[l], this.a[m])) m = l;
      if (r < this.a.length && this.less(this.a[r], this.a[m])) m = r;
      if (m === i) return;
      this.swap(i, m); i = m;
    }
  }
  insert(cost: number, id: number): Node { const n: Node = { cost, id, seq: this.seq++, pos: this.a.length }; this.a.push(n); this.up(n.pos); return n; }
  top(): Node | undefined { return this.a[0]; }
  update(n: Node, cost: number): void { n.cost = cost; this.up(n.pos); this.down(n.pos); }
  remove(n: Node): void {
    const i = n.pos, last = this.a.pop()!;
    if (last !== n) { this.a[i] = last; last.pos = i; this.up(i); this.down(last.pos); }
  }
}

export interface DissolveLimitOptions {
  /** 两张面的法向差不到这个角度（弧度）才并、点上拐不到这个角度才去掉（angle_limit；默认 5 度，同 Blender；封顶 90 度）。 */
  readonly angleLimit?: number;
  /** 正好两条边的点一律去掉，不看角度（use_dissolve_boundaries「All Boundaries」；默认关）。 */
  readonly dissolveBoundaries?: boolean;
  /** 两张面绕着这条边的方向对不上（法向一正一反）= 当分界、不并（delimit 里的 Normal；默认开，同 Blender）。 */
  readonly delimitNormal?: boolean;
  /** 别的分界（接缝、棱、两边材质不一样）：这条正好两张面的边算不算分界。不给 = 都不算。 */
  readonly isDelimiter?: (edge: number, faceA: number, faceB: number) => boolean;
}
export interface DissolveLimitResult {
  /** 并成的面（还活着的；Blender 的 region.out）。 */
  readonly faces: number[];
  /** 并了几次面、去掉了几个点。 */
  readonly joined: number;
  readonly points: number;
}

/** 有限溶解（BM_mesh_decimate_dissolve_ex）：edges 里几乎共面的边两边的面并起来；然后 points 里几乎在一条直线上（并且两边的面几乎共面）的正好两条边的点去掉。 */
export function dissolveLimit(A: EditMesh, edges: readonly number[], points: readonly number[], o: DissolveLimitOptions = {}): DissolveLimitResult {
  const angleLimit = Math.min(HALF_PI, o.angleLimit ?? (5 * Math.PI) / 180), limitCosNeg = -cos(angleLimit);
  const delimitNormal = o.delimitNormal ?? true;
  const other = (e: number, v: number): number => { const [a, b] = A.edgePoints(e); return a === v ? b : a; };
  /** BM_edge_is_contiguous：两张面在这条边上一去一回（朝向对得上）。ls = 这条边上的两个角。 */
  const contiguous = (ls: readonly number[]): boolean => A.cornerPoint(ls[0]) !== A.cornerPoint(ls[1]);
  /** bm_edge_is_delimiter（叫的人保证边上正好两张面）。 */
  const edgeIsDelimiter = (e: number, ls: readonly number[]): boolean =>
    (delimitNormal && !contiguous(ls)) || (o.isDelimiter !== undefined && o.isDelimiter(e, A.cornerFace(ls[0]), A.cornerFace(ls[1])));
  /** bm_vert_is_delimiter：点上有一条正好两张面的边是分界。 */
  const vertIsDelimiter = (v: number): boolean => A.edgesOfPoint(v).some((e) => { const ls = loopsOfEdge(A, e); return ls.length === 2 && edgeIsDelimiter(e, ls); });
  /** bm_edge_calc_dissolve_error：两张面法向的点积取负（越共面越小，共面 = −1）。不是正好两张面、是分界 = 做不了。 */
  const edgeCost = (e: number): number => {
    if (!A.edgeAlive(e)) return INVALID;
    const ls = loopsOfEdge(A, e);
    if (ls.length !== 2 || edgeIsDelimiter(e, ls)) return INVALID;
    const d = dot(faceNormal(A, A.cornerFace(ls[0])), faceNormal(A, A.cornerFace(ls[1])));
    return contiguous(ls) ? -d : d;
  };

  // ---- 先边
  const out = new Set<number>();
  let joined = 0;
  {
    const heap = new Heap(), table = new Map<number, Node>();
    for (const e of edges) if (A.edgeAlive(e) && !table.has(e)) table.set(e, heap.insert(edgeCost(e), e));
    for (let top = heap.top(); top && top.cost < limitCosNeg; top = heap.top()) {
      const e = top.id;
      let fNew = -1;
      if (A.edgeAlive(e) && loopsOfEdge(A, e).length === 2 && A.whyNotJoinFaces(e) === "") fNew = A.joinFaces([e])[0];   // BM_faces_join_pair
      if (fNew >= 0 && A.faceAlive(fNew)) {
        heap.remove(top); table.delete(e);
        out.add(fNew); joined++;
        for (const c of A.ringCorners(fNew)) { const n = table.get(A.cornerEdge(c)); if (n) heap.update(n, edgeCost(n.id)); }   // 新面一圈上的边重新量
      } else heap.update(top, INVALID);
    }
  }

  // ---- 再点
  let gone = 0;
  const vs = [...new Set(points)].filter((v) => A.pointAlive(v));
  const collapse = (v: number): number => {   // BM_vert_collapse_edge（并边；只剩两个角的面、成了重叠的面一起删）。交回并成的边；做不了 = −1
    if (A.whyNotJoinEdges(v) !== "") return -1;
    const e = A.joinEdges([v])[0];
    gone++;
    return e !== undefined && A.edgeAlive(e) ? e : -2;   // −2 = 做了，但并成的边跟着面一起没了
  };
  if (o.dissolveBoundaries) {
    for (const v of vs) if (A.pointAlive(v) && A.edgesOfPoint(v).length === 2) collapse(v);
  } else {
    /** BM_vert_calc_edge_angle：正好两条边的点上两条边拐了多少（0 = 直线）；不是 = 90 度。 */
    const vertEdgeAngle = (v: number): number => {
      const es = A.edgesOfPoint(v);
      if (es.length !== 2) return HALF_PI;
      const at = A.pointAt(v);
      return Math.PI - angle(sub(A.pointAt(other(es[0], v)), at), sub(A.pointAt(other(es[1], v)), at));
    };
    /** bm_vert_edge_face_angle：点上的拐角乘上两边的面折了多少（都先除以 90 度）——两张面几乎共面时，面里的拐角也当它小。分界上的点只看拐角。 */
    const vertCost = (v: number): number => {
      const a = vertEdgeAngle(v), es = A.edgesOfPoint(v);
      if (es.length) {
        const ls = loopsOfEdge(A, es[0]);
        if (ls.length === 2 && !vertIsDelimiter(v)) {
          const faceAngle = angle(faceNormal(A, A.cornerFace(ls[0])), faceNormal(A, A.cornerFace(ls[1])));   // BM_edge_calc_face_angle
          return (a / HALF_PI) * (faceAngle / HALF_PI) * HALF_PI;
        }
      }
      return a;
    };
    /** bm_loop_collapse_is_degenerate：去掉这个角（ear）会不会把面弄坏——前后两个角翻过去、别的点落进这个三角形里。在面的平面上看。 */
    const loopCollapseIsDegenerate = (ear: number): boolean => {
      const f = A.cornerFace(ear), n = faceNormal(A, f), center = A.pointAt(A.cornerPoint(ear));
      // 面的平面上的两根轴（axis_dominant_v3_to_m3：法向转到 +z）；u × w = n
      const seed: V3 = Math.abs(n[0]) < 0.5 ? [1, 0, 0] : [0, 1, 0], u0 = cross(seed, n), ul = hypot(u0[0], u0[1], u0[2]) || 1;
      const u: V3 = [u0[0] / ul, u0[1] / ul, u0[2] / ul], w = cross(n, u);
      const to2d = (c: number): [number, number] => { const d = sub(A.pointAt(A.cornerPoint(c)), center); return [dot(d, u), dot(d, w)]; };
      const crossTri = (a: readonly number[], b: readonly number[], c: readonly number[]): number => (a[0] - b[0]) * (b[1] - c[1]) + (a[1] - b[1]) * (c[0] - b[0]);
      const side = (l1: readonly number[], l2: readonly number[], pt: readonly number[]): number => (l1[0] - pt[0]) * (l2[1] - pt[1]) - (l2[0] - pt[0]) * (l1[1] - pt[1]);
      const prev = A.prevCorner(ear), next = A.nextCorner(ear);
      const tri: [number, number][] = [to2d(prev), [0, 0], to2d(next)];
      if (A.edgesOfPoint(A.cornerPoint(prev)).length !== 2) {
        const adj = to2d(A.prevCorner(prev));
        if (Math.sign(crossTri(adj, tri[0], tri[1])) !== Math.sign(crossTri(adj, tri[0], tri[2]))) return true;
      }
      if (A.edgesOfPoint(A.cornerPoint(next)).length !== 2) {
        const adj = to2d(A.nextCorner(next));
        if (Math.sign(crossTri(adj, tri[2], tri[1])) !== Math.sign(crossTri(adj, tri[2], tri[0]))) return true;
      }
      if (crossTri(tri[0], tri[1], tri[2]) < 0) { const t = tri[1]; tri[1] = tri[2]; tri[2] = t; }   // 凹的角：倒过来，好用同一个「在里面」的判法
      let it = A.nextCorner(next);
      do {
        const co = to2d(it);
        if (side(tri[0], tri[1], co) >= 0 && side(tri[1], tri[2], co) >= 0 && side(tri[2], tri[0], co) >= 0) return true;   // isect_point_tri_v2_cw
      } while ((it = A.nextCorner(it)) !== prev);
      return false;
    };
    /** bm_vert_collapse_is_degenerate：这个点不能去（不是正好两条边 = 不能；两条边不在一条直线上时，看它所在的每张多于三个角的面）。 */
    const collapseIsDegenerate = (v: number): boolean => {
      const es = A.edgesOfPoint(v);
      if (es.length !== 2) return true;
      const l0 = loopsOfEdge(A, es[0]), l1 = loopsOfEdge(A, es[1]);
      if (!l0.length || !l1.length) return false;   // 没有面的线上的点可以去
      const at = A.pointAt(v), a = sub(A.pointAt(other(es[0], v)), at), b = sub(A.pointAt(other(es[1], v)), at);
      const la = hypot(a[0], a[1], a[2]), lb = hypot(b[0], b[1], b[2]), cosAB = la > 0 && lb > 0 ? dot(a, b) / (la * lb) : 0;
      if (Math.abs(cosAB) < 1 - FLT_EPSILON) {
        for (const l of l1) {
          if (A.ringCorners(A.cornerFace(l)).length <= 3) continue;
          const pivot = A.cornerPoint(l) === v ? l : A.nextCorner(l);
          if (loopCollapseIsDegenerate(pivot)) return true;
        }
      }
      return false;
    };
    const heap = new Heap(), table = new Map<number, Node>();
    for (const v of vs) table.set(v, heap.insert(vertCost(v), v));
    for (let top = heap.top(); top && top.cost < angleLimit; top = heap.top()) {
      const v = top.id;
      const eNew = A.pointAlive(v) && !collapseIsDegenerate(v) ? collapse(v) : -1;
      if (eNew === -1) { heap.update(top, INVALID); continue; }
      heap.remove(top); table.delete(v);
      if (eNew < 0) continue;
      for (const q of A.edgePoints(eNew)) { const n = table.get(q); if (n) heap.update(n, vertCost(q)); }   // 两头的点重新量
      // 去掉一个点，原先去不了的点也许能去了：并成的边两边的面上，别的点里记着「做不了」的重新量
      for (const l of loopsOfEdge(A, eNew)) {
        const first = A.prevCorner(l);
        let it = A.nextCorner(A.nextCorner(l));
        do {
          const q = A.cornerPoint(it), n = table.get(q);
          if (n && n.cost === INVALID) heap.update(n, vertCost(q));
        } while ((it = A.nextCorner(it)) !== first);
      }
    }
  }
  return { faces: [...out].filter((f) => A.faceAlive(f)).sort((x, y) => x - y), joined, points: gone };
}
