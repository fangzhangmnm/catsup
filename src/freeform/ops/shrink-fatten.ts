// src/freeform/ops/shrink-fatten.ts —— 膨胀 / 收缩（Blender 的 Shrink / Fatten，Alt+S）：被点名的点各自沿自己的法向走同样远。不建、不删，只挪点。
// created 2026-12-08 by Claude Opus 5.5（user 12-08「alt s没有做」）。算法只对着接口（../kernel/edit-mesh.ts）写。
// 照 Blender 4.5 的 transform_convert_mesh.cc（每个点的法向和等厚的倍数）+ transform_mode_shrink_fatten.cc（每个点走 距离 × 倍数）：
//   · 法向：点挨着给的面 = 这个点上给的面的法向按内角加权（BM_vert_calc_normal_ex，BM_ELEM_SELECT；Blender 在面选择模式下这么取）；
//     不挨着给的面 = 点的法向（eve->no：连着的所有面的法向按内角加权）；一张面都不挨的点 = 位置归一（BM_vert_normal_update 对孤点这么取）；位置也是零 = 不动。
//   · 等厚（Offset Even，默认关）：倍数 = 1 / cos(点的法向和面法向的夹角)，按内角加权平均；挨着给的面 = 只算给的面（BM_vert_calc_shell_factor_ex），不然 = 所有连着的面（BM_vert_calc_shell_factor）。
// 和 Blender 不一样的地方：Blender 看的是选择模式（点 / 边 / 面）；这里没有选择模式，「给了面」就当面选择模式，给的面以外的点照点的法向。
import type { EditMesh } from "../kernel/edit-mesh.ts";
import { hypot } from "../../utilities/exact-math/index.ts";
import { cornerAngle, newell } from "./extrude.ts";

export interface ShrinkFattenInput { readonly faces: readonly number[]; readonly edges: readonly number[]; readonly points: readonly number[] }
type V3 = [number, number, number];
const dot = (a: readonly number[], b: readonly number[]): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v: readonly number[]): V3 | null => { const l = hypot(v[0], v[1], v[2]); return l > 1e-12 ? [v[0] / l, v[1] / l, v[2] / l] : null; };

/** 被挪的点（给的点、边的两头、面的一圈），去重，照第一次出现的先后。 */
export function shrinkFattenPoints(A: EditMesh, input: ShrinkFattenInput): number[] {
  const out = new Set<number>(input.points);
  for (const e of input.edges) for (const p of A.edgePoints(e)) out.add(p);
  for (const f of input.faces) for (const p of A.ringPoints(f)) out.add(p);
  return [...out];
}

/** 每个被挪的点往哪走（本地、单位长）和等厚的倍数；法向算不出来的点不在表里（不动）。 */
export function shrinkFattenDirections(A: EditMesh, input: ShrinkFattenInput): Map<number, { readonly dir: V3; readonly shell: number }> {
  const given = new Set(input.faces), out = new Map<number, { dir: V3; shell: number }>();
  for (const p of shrinkFattenPoints(A, input)) {
    const corners = A.cornersOfPoint(p);
    const own = corners.filter((c) => given.has(A.cornerFace(c)));
    const use = own.length ? own : corners;   // 挨着给的面 = 只看给的面；不然 = 所有连着的面
    const n: V3 = [0, 0, 0];
    for (const c of use) { const fn = unit(newell(A, A.cornerFace(c))) ?? [0, 0, 0], w = cornerAngle(A, c); n[0] += fn[0] * w; n[1] += fn[1] * w; n[2] += fn[2] * w; }
    const dir = use.length ? unit(n) : unit(A.pointAt(p));
    if (!dir) continue;
    let acc = 0, ang = 0;
    for (const c of use) { const w = cornerAngle(A, c), k = Math.abs(dot(dir, unit(newell(A, A.cornerFace(c))) ?? [0, 0, 0])); acc += (k < 1e-8 ? 1 : 1 / k) * w; ang += w; }   // shell_v3v3_normalized_to_dist
    out.set(p, { dir, shell: ang !== 0 ? acc / ang : 1 });
  }
  return out;
}

/** 照给的点、边、面膨胀（distance > 0）/ 收缩（< 0），米。交回挪了的点。 */
export function shrinkFatten(A: EditMesh, input: ShrinkFattenInput, distance: number, even: boolean): number[] {
  const dirs = shrinkFattenDirections(A, input), rows = [...dirs.keys()];
  if (!rows.length || distance === 0) return [];
  const at = new Float64Array(3 * rows.length);
  A.pointsAt(rows, at);
  rows.forEach((p, i) => { const d = dirs.get(p)!, k = distance * (even ? d.shell : 1); at[3 * i] += d.dir[0] * k; at[3 * i + 1] += d.dir[1] * k; at[3 * i + 2] += d.dir[2] * k; });
  A.movePoints(rows, at);
  return rows;
}
