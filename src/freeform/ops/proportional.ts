// src/freeform/ops/proportional.ts —— 软选择（Blender 的比例编辑，O 键）：没选中的点离选区多远、按半径衰减成多少。只读网格。
// created 2026-11-28 by Claude Opus 5.5（上岸表第 14 件剩下的「软选择」；user 11-28「catsup: 加上选成环、扩选、软选择」）。
// 照 Blender 4.5.0（源码拷在 ~/jupyter/third-party/blender-source/select-transform/）：
//   · 直线距离 = transform_convert.cc set_prop_dist：每个没选中的点到最近的选中点的距离，在世界里量；「按视线投影」= 量之前去掉沿视线的那一截。
//   · 只沿连着的 = transform_convert_mesh.cc transform_convert_mesh_connectivity_distance + bmesh_test_dist_add（沿边走、隔着面的三角形按测地线推，
//     math_geom.cc geodesic_distance_propagate_across_triangle）；走不到的点 = 无穷远（不动）。
//   · 衰减 = transform_generics.cc calculatePropRatio：x = (R − d) / R（夹到 ≥ 0），平滑 3x² − 2x³、球 √(2x − x²)、根 √x、反平方 x(2 − x)、尖 x²、线性 x、常数 1、随机 rand · x；
//     d > R = 0（不动）；选中的 = 1。
// 世界 = 这一层摆在世界里的矩阵 M（3 × 4）乘过的位置；Blender 是物体的矩阵（mtx 只取 3 × 3 量长度，平移不影响距离）。
// 没有「藏起来」（我们的网格还没有这个功能）。
import type { MeshView } from "../kernel/edit-mesh.ts";
import { hypot } from "../../utilities/exact-math/index.ts";
const sq = (v: number): number => v * v;   // 平方用乘法：`x ** 2` 和 Math.pow 一样是引擎近似，规范不保证逐位

export type Falloff = "smooth" | "sphere" | "root" | "inverse_square" | "sharp" | "linear" | "constant" | "random";
export const FALLOFFS: readonly Falloff[] = ["smooth", "sphere", "root", "inverse_square", "sharp", "linear", "constant", "random"];

type V3 = readonly [number, number, number];
/** 3 × 4 行优先矩阵的 3 × 3 那一块乘一个向量。 */
const lin = (M: readonly number[], x: number, y: number, z: number): [number, number, number] =>
  [M[0] * x + M[1] * y + M[2] * z, M[4] * x + M[5] * y + M[6] * z, M[8] * x + M[9] * y + M[10] * z];
const len = (a: V3) => hypot(a[0], a[1], a[2]);
const sub = (a: V3, b: V3): [number, number, number] => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** 衰减（calculatePropRatio）：d = 距离，R = 半径；rand = 这个点的随机数（只有 random 用）。选中的不问这里（= 1）。 */
export function falloff(kind: Falloff, d: number, R: number, rand = 1): number {
  if (!(R > 0) || d > R) return 0;
  const x = Math.max((R - d) / R, 0);
  switch (kind) {
    case "sharp": return x * x;
    case "smooth": return 3 * x * x - 2 * x * x * x;
    case "root": return Math.sqrt(x);
    case "linear": return x;
    case "constant": return 1;
    case "sphere": return Math.sqrt(2 * x - x * x);
    case "random": return rand * x;
    case "inverse_square": return x * (2 - x);
  }
}

/** 直线距离（set_prop_dist）：没选中的每个点到最近的选中点（世界里量）。view = 按视线投影时的视线方向（世界，不用是单位长），不投影 = null。
 *  交回 点 → 距离（只含没选中的点）。整个网格的点过一遍：人按一下才算一次（手势开头），不是每帧。 */
export function straightDistances(m: MeshView, M: readonly number[], picked: ReadonlySet<number>, view: V3 | null): Map<number, number> {
  const all = m.allPoints(), out = new Map<number, number>();
  let pv: V3 | null = null;
  if (view) { const L = len(view); if (L > 0) pv = [view[0] / L, view[1] / L, view[2] / L]; }
  const loc = (p: number): [number, number, number] => {
    const q = m.pointAt(p), w = lin(M, q[0], q[1], q[2]);
    if (!pv) return w;
    const k = w[0] * pv[0] + w[1] * pv[1] + w[2] * pv[2];
    return [w[0] - k * pv[0], w[1] - k * pv[1], w[2] - k * pv[2]];
  };
  const S = [...picked].filter((p) => m.pointAlive(p)).map(loc);
  if (!S.length) return out;
  for (const p of all) {
    if (picked.has(p)) continue;
    const q = loc(p);
    let best = Infinity;
    for (const s of S) { const d = sq(q[0] - s[0]) + sq(q[1] - s[1]) + sq(q[2] - s[2]); if (d < best) best = d; }
    out.set(p, Math.sqrt(best));
  }
  return out;
}

/** geodesic_distance_propagate_across_triangle（math_geom.cc）：已知 v1、v2 到源的距离，推 v0 的。 */
function acrossTriangle(v0: V3, v1: V3, v2: V3, d1: number, d2: number): number {
  const v10 = sub(v0, v1), v12 = sub(v2, v1);
  if (d1 !== 0 && d2 !== 0) {
    const d12 = len(v12);
    if (d12 * d12 > 0) {
      const u: V3 = [v12[0] / d12, v12[1] / d12, v12[2] / d12];
      let n: [number, number, number] = [v12[1] * v10[2] - v12[2] * v10[1], v12[2] * v10[0] - v12[0] * v10[2], v12[0] * v10[1] - v12[1] * v10[0]];
      const nl = len(n); if (nl > 0) n = [n[0] / nl, n[1] / nl, n[2] / nl];
      const v: V3 = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
      const x0 = v10[0] * u[0] + v10[1] * u[1] + v10[2] * u[2], y0 = Math.abs(v10[0] * v[0] + v10[1] * v[1] + v10[2] * v[2]);
      const a = 0.5 * (1 + (d1 * d1 - d2 * d2) / (d12 * d12)), hh = d1 * d1 - a * a * d12 * d12;
      if (hh > 0) {
        const h = Math.sqrt(hh), sx = a * d12, sy = -h;
        const xi = sx + h * (x0 - sx) / (y0 + h);   // 源和 v0 的连线要穿过 v1–v2 那条边才算数
        if (xi >= 0 && xi <= d12) return hypot(sx - x0, sy - y0);
      }
    }
  }
  return Math.min(d1 + len(v10), d2 + len(sub(v0, v2)));   // 退回 Dijkstra 的近似
}

/** 只沿连着的（transform_convert_mesh_connectivity_distance）：从选中的点沿网格往外推的距离，世界里量。走不到的点不在表里（= 无穷远）。
 *  交回 点 → 距离（选中的 = 0）。 */
export function connectedDistances(m: MeshView, M: readonly number[], picked: ReadonlySet<number>): Map<number, number> {
  const dist = new Map<number, number>();
  const D = (p: number) => dist.get(p) ?? Infinity;
  for (const p of picked) if (m.pointAlive(p)) dist.set(p, 0);
  const W = new Map<number, [number, number, number]>();
  const world = (p: number) => { let w = W.get(p); if (!w) { const q = m.pointAt(p); w = lin(M, q[0], q[1], q[2]); W.set(p, w); } return w; };
  const facesOfEdge = (e: number) => { const [a, b] = m.edgePoints(e); return m.facesOnPair(a, b); };
  /** 挂在这条边上的角（行号升序 = Blender 从 e->l 起绕 radial 一圈）。 */
  const loopsOfEdge = (e: number) => { const s = new Set<number>(); for (const p of m.edgePoints(e)) for (const c of m.cornersOfPoint(p)) if (m.cornerEdge(c) === e) s.add(c); return [...s].sort((x, y) => x - y); };
  const loose = new Map<number, boolean>();
  const isLoose = (e: number) => { let x = loose.get(e); if (x === undefined) { x = facesOfEdge(e).length === 0; loose.set(e, x); } return x; };
  /** bmesh_test_dist_add：v0 没选中时，从 v1（沿边）或 v1、v2（隔着三角形）推一个更近的距离；变近了 = true。 */
  const testAdd = (v0: number, v1: number, v2: number | null): boolean => {
    if (picked.has(v0)) return false;
    if (D(v0) <= D(v1)) return false;
    let d0: number;
    if (v2 !== null) {
      if (D(v0) <= D(v2)) return false;
      d0 = acrossTriangle(world(v0), world(v1), world(v2), D(v1), D(v2));
    } else d0 = D(v1) + len(sub(world(v1), world(v0)));
    if (d0 < D(v0)) { dist.set(v0, d0); return true; }
    return false;
  };
  // 起头：至少一头有距离的边
  let queue: number[] = [];
  const seenEdges = new Set<number>();
  for (const p of dist.keys()) for (const e of m.edgesOfPoint(p)) if (!seenEdges.has(e)) { seenEdges.add(e); queue.push(e); }
  queue.sort((a, b) => a - b);   // Blender 按边表的先后起头
  while (queue.length) {
    const next: number[] = [], queued = new Set<number>();
    const enqueue = (e: number) => { if (!queued.has(e)) { queued.add(e); next.push(e); } };
    while (queue.length) {
      const e = queue.pop()!;   // Blender 的 LINKSTACK = 后进先出
      let [v1, v2] = m.edgePoints(e);
      if (isLoose(e) || D(v1) === Infinity || D(v2) === Infinity) {
        if (D(v1) > D(v2)) [v1, v2] = [v2, v1];   // 从近的推到远的
        if (testAdd(v2, v1, null)) {
          const direct = isLoose(e) || picked.has(v1) || picked.has(v2);
          for (const o of m.edgesOfPoint(v2)) if (o !== e && !queued.has(o) && (direct || isLoose(o))) enqueue(o);
        }
      }
      if (!isLoose(e)) {
        const [a, b] = m.edgePoints(e);
        for (const l of loopsOfEdge(e)) {   // 隔着这条边推到旁边面上的点：从这条边后面那个角起绕一圈（同 Blender l->next->next 起）
          for (let lo = m.nextCorner(m.nextCorner(l)); lo !== l; lo = m.nextCorner(lo)) {
            const vo = m.cornerPoint(lo);
            if (vo === a || vo === b) continue;
            if (testAdd(vo, a, b)) {
              for (const o of m.edgesOfPoint(vo)) {
                const [oa, ob] = m.edgePoints(o), far = oa === vo ? ob : oa;
                if (o !== e && !queued.has(o) && (isLoose(o) || D(far) !== Infinity)) enqueue(o);
              }
            }
          }
        }
      }
    }
    queue = next;
  }
  return dist;
}
