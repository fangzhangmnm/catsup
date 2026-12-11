// src/freeform/ops/merge.ts —— 合并点（Blender「合并」菜单的几种：到一个位置、塌缩、按距离）。算法只对着接口（../kernel/edit-mesh.ts）写。
// created 2026-11-28 by Claude Fable 5.2（上岸表第 14 件前一半；user 11-28「catsup 合并点、溶解重写」）。旧的 src/mesh/ops/merge.ts 没沿用。
// 照 Blender 4.5.0 bmo_removedoubles.cc（源码拷在 ~/jupyter/third-party/blender-source/bmesh-operators/）；函数名后注 Blender 原名。
// 三种都只是「算出谁焊到谁」，真正的焊是中层的 weldPoints（= bmo_weld_verts_exec，上岸表第 11 件核过）。
// 和 Blender 不一样的（照实写）：
//   · 塌缩时每一片留哪个点：Blender 留走到的最后一条边的第一个点（看遍历的先后，没有意义）；这里留行号最小的。位置一样（都在中心）。
//   · 按距离合并时谁先当目标：Blender 照 KD 树里的先后（看树怎么建）；这里照行号从小到大。距离一样（小于等于 dist 就并）。
//   · 没搬：贴图坐标跟着塌（collapse_uvs）、把角上的值平均（pointmerge_facedata / average_vert_facedata）——网格现在没有角上的连续的列。
// 照搬下来 Blender 也有的：塌缩的中心 = 每条选中的边的两头加起来平均，所以一个点连着几条选中的边就算几次（不是点的平均）。
import type { EditMesh, GoneFace, WeldGroup } from "../kernel/edit-mesh.ts";

export interface MergeResult {
  /** 每一组留下的点。 */
  readonly points: number[];
  /** 并掉了几个点。 */
  readonly merged: number;
  /** 焊的时候没了的面（塌成不够三个角、和别的面重叠……）。 */
  readonly goneFaces: readonly GoneFace[];
}
const asc = (xs: Iterable<number>): number[] => [...new Set(xs)].sort((a, b) => a - b);

/** 合并到一个位置（bmo_pointmerge_exec）：points 全焊成其中行号最小的那个点，落在 co（米）。
 *  菜单上的「到中心 / 到游标 / 到第一个 / 到最后一个」只是 co 不一样，由叫的人算好。不到两个点 = 只把那个点挪过去（同 Blender）。 */
export function pointMerge(A: EditMesh, points: readonly number[], co: readonly [number, number, number]): MergeResult {
  const ps = asc(points);
  if (!ps.length) return { points: [], merged: 0, goneFaces: [] };
  const r = ps.length > 1 ? A.weldPoints([{ points: ps, to: "first" }]) : { points: [ps[0]], goneFaces: [] };
  A.movePoints([ps[0]], [co[0], co[1], co[2]]);
  return { points: r.points, merged: ps.length - 1, goneFaces: r.goneFaces };
}

/** 这些点的平均位置（「到中心」）。 */
export function centerOf(A: EditMesh, points: readonly number[]): [number, number, number] {
  const at = new Float64Array(3 * points.length), c: [number, number, number] = [0, 0, 0];
  A.pointsAt(points, at);
  for (let i = 0; i < points.length; i++) for (let k = 0; k < 3; k++) c[k] += at[3 * i + k] / points.length;
  return c;
}

/** 分别合并（命令 mesh.merge 的 group connected；算法上叫 edge collapse = 边坍缩，Blender bmo_collapse_exec，溶解退化的也拿它塌边，所以函数名留算法的叫法）：选中的边一片一片（靠选中的边连着的算一片）各自缩成一个点，落在那一片的中心。 */
export function collapseEdges(A: EditMesh, edges: readonly number[]): MergeResult {
  const es = asc(edges), mark = new Set(es), seen = new Set<number>();
  const groups: WeldGroup[] = [], centers: number[] = [];
  for (const e0 of es) {
    if (seen.has(e0)) continue;
    // 一片：从这条边的一头起，只沿选中的边走（BMW_VERT_SHELL，限制在 EDGE_MARK 上）
    const island: number[] = [], stack = [A.edgePoints(e0)[0]], pts = new Set<number>(stack);
    while (stack.length) {
      const p = stack.pop()!;
      for (const e of A.edgesOfPoint(p)) {
        if (!mark.has(e) || seen.has(e)) continue;
        seen.add(e); island.push(e);
        for (const q of A.edgePoints(e)) if (!pts.has(q)) { pts.add(q); stack.push(q); }
      }
    }
    const c = [0, 0, 0];
    for (const e of island) for (const p of A.edgePoints(e)) { const at = A.pointAt(p); for (let k = 0; k < 3; k++) c[k] += at[k]; }
    for (let k = 0; k < 3; k++) c[k] /= 2 * island.length;
    groups.push({ points: asc(pts), to: "first" }); centers.push(c[0], c[1], c[2]);
  }
  if (!groups.length) return { points: [], merged: 0, goneFaces: [] };
  const r = A.weldPoints(groups);
  A.movePoints(r.points, centers);
  return { points: r.points, merged: groups.reduce((n, g) => n + g.points.length - 1, 0), goneFaces: r.goneFaces };
}

/** 按距离合并（bmo_remove_doubles_exec → bmesh_find_doubles_common → 焊）：points 里互相离得不超过 dist（米）的并成一个，落在留下的那个点原来的位置。
 *  keep（Blender 的 keep_verts）里的点只当目标、自己不会被并掉。onlyOntoKeep = 不在 keep 里的点只并到 keep 里的点上，它们之间不互相并（Blender 没有；2026-12-07）。照行号从小到大：一个还没被并掉的点把它周围 dist 以内、还没有着落的点都收过来。 */
export function removeDoubles(A: EditMesh, points: readonly number[], dist: number, keep: readonly number[] = [], onlyOntoKeep = false): MergeResult {
  const ps = asc(points), n = ps.length, kept = new Set(keep);
  if (n < 2) return { points: [], merged: 0, goneFaces: [] };
  const at = new Float64Array(3 * n);
  A.pointsAt(ps, at);
  // duplicates[i]：−1 = 还没有着落；i = 自己是目标；别的 = 并到那一个（BLI_kdtree_3d_calc_duplicates_fast）
  const dup = ps.map((p, i) => (kept.has(p) ? i : -1));
  const byX = ps.map((_, i) => i).sort((i, j) => at[3 * i] - at[3 * j]), rank = new Int32Array(n);
  byX.forEach((i, r) => { rank[i] = r; });
  const d2 = dist * dist;
  for (let i = 0; i < n; i++) {
    if (dup[i] !== -1 && dup[i] !== i) continue;
    if (onlyOntoKeep && dup[i] !== i) continue;   // 只有 keep 里的点收别人：不在 keep 里的点之间不互相并（2026-12-07）
    let found = false;
    const take = (j: number): void => {
      if (j === i || dup[j] !== -1) return;
      const dx = at[3 * j] - at[3 * i], dy = at[3 * j + 1] - at[3 * i + 1], dz = at[3 * j + 2] - at[3 * i + 2];
      if (dx * dx + dy * dy + dz * dz <= d2) { dup[j] = i; found = true; }
    };
    for (let r = rank[i] - 1; r >= 0 && at[3 * i] - at[3 * byX[r]] <= dist; r--) take(byX[r]);
    for (let r = rank[i] + 1; r < n && at[3 * byX[r]] - at[3 * i] <= dist; r++) take(byX[r]);
    if (found && dup[i] === -1) dup[i] = i;
  }
  const members = new Map<number, number[]>();
  dup.forEach((t, i) => { if (t !== -1 && t !== i) { const l = members.get(t); if (l) l.push(ps[i]); else members.set(t, [ps[i]]); } });
  if (!members.size) return { points: [], merged: 0, goneFaces: [] };
  const groups: WeldGroup[] = [...members].map(([t, l]) => ({ points: [ps[t], ...l], to: "first" as const }));
  const r = A.weldPoints(groups);
  return { points: r.points, merged: groups.reduce((s, g) => s + g.points.length - 1, 0), goneFaces: r.goneFaces };
}
