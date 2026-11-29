// src/freeform/kernel/face-geometry.ts —— 中层的两个几何函数：一张面的法向、一张面的三角形（第六十一刀丙；设计 ai-docs/20261127-freeform-read-side-design.md 第四节）。
// created 2026-11-27 by Claude Opus 5.5（Catsup小弟）。
// 2026-11-28 edited by Claude Fable 5.2（上岸表第 62 件）：这里只剩一层薄的——照底座的读（MeshView）把一张面的一圈点读进草稿，交给几何算法小库（src/utilities/geometry）。
//   法向怎么算、怎么切、绕向怎么摆，都在小库里说（src/utilities/geometry/ring.ts），这里不再有算法。挤出、手柄这些调的人照旧问这两个。
//   · 不新开数组：位置读进本文件的一块草稿（越用越大，不缩）。
import { ringNormal, ringTriangles } from "../../utilities/geometry/index.ts";
import type { MeshView } from "./edit-mesh.ts";

let scratch = new Float64Array(3 * 16), ringBuf = new Int32Array(16);
/** 这张面一圈点的位置（米）读进草稿，交回角数（成批的读：ringPointsInto + pointsAt，第六十一刀丙）。不是活的面 = 抛（同改之前）。 */
function load(view: MeshView, f: number): number {
  if (!view.faceAlive(f)) throw new Error(`faceGeometry: ${f} is not a live face`);
  let m = view.ringPointsInto(f, ringBuf);
  if (m > ringBuf.length) { ringBuf = new Int32Array(Math.max(m, 2 * ringBuf.length)); m = view.ringPointsInto(f, ringBuf); }
  if (scratch.length < 3 * m) scratch = new Float64Array(3 * Math.max(m, 2 * (scratch.length / 3)));
  view.pointsAt(ringBuf.subarray(0, m), scratch);
  return m;
}

/** 一张面的法向：一圈点的 Newell 法向归一（米的坐标里算）；不到三个角、面积是零 = [0, 0, 0]。不是活的面 = 抛（MeshView 那一头抛）。 */
export function faceNormal(view: MeshView, f: number): readonly [number, number, number] {
  const m = load(view, f);   // 先读：load 可能把草稿换成更大的一块，所以 scratch 要在它之后取
  return ringNormal(scratch, m);
}

/** 一张面的三角形：环上的位置（相对这张面的第一个角）三个一组写进 out（out 至少 3 ×（角数 − 2）格），交回三角形个数。
 *  每个三角形的绕向 = 这张面的绕向。面积是零、切不开 = 0。不是活的面 = 抛。normal = 顺手把 faceNormal 那个数写进去（同一次读进来的点，不再读第二遍）。 */
export function faceTriangles(view: MeshView, f: number, out: Int32Array | number[], normal?: Float64Array): number {
  const m = load(view, f);   // 同上：先读，再取 scratch
  return ringTriangles(scratch, m, out, normal);
}
