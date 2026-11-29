// src/freeform/kernel/face-geometry.ts —— 中层的两个几何函数：一张面的法向、一张面的三角形（第六十一刀丙；设计 ai-docs/20261127-freeform-read-side-design.md 第四节）。
// created 2026-11-27 by Claude Opus 5.5（Catsup小弟）。
// 读的人（显示、能吸的样子、工具）和写的人都问这两个，对着底座的读（MeshView），现算、不留。
//   · faceNormal = 一圈点的 Newell 法向，归一；面积是零 = [0, 0, 0]。
//   · faceTriangles = 三角形照环上的位置（相对这张面的第一个角）三个一组写进 out，交回几个三角形；
//     三角形 = 它自己；四边形 = 看一眼凹的角在哪，挑过凹角的那条对角线（不凹 = 从第一个角起；两个以上的角往外拐 = 扭成 8 字的，当凹的）；凸的多边形 = 从第一个角扇出去；
//     凹的 = 真切（老的 src/format/triangulate.ts，第 67 刀搬家）。面积是零、切不开 = 0 个。凹不凹 = 拿 Newell 法向看每个角往哪拐。
//   · 三角形的绕向 = 这张面的绕向（edited 2026-11-28 by Claude Fable 5.2，上岸表第 10 件）：每个三角形自己的法向和这张面的 Newell 法向同一侧，不是就把后两个对调。
//     以前这一下在显示那一头做，吸附那一份没做；现在只在这里说一次，读三角形的人都不用再看绕向。
//   · 不新开数组：位置读进本文件的一块草稿（越用越大，不缩），凹的那一种除外（切的算法自己开）。
import { triangulateFace } from "../../format/triangulate.ts";
import type { MeshView } from "./edit-mesh.ts";
import { hypot } from "../../../lib/exact-math/index.ts";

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
/** 草稿里前 m 个点的 Newell 法向（没归一）。 */
function newell(m: number, out: Float64Array | number[]): void {
  const P = scratch;
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < m; i++) {
    const a = 3 * i, b = 3 * ((i + 1) % m);
    nx += (P[a + 1] - P[b + 1]) * (P[a + 2] + P[b + 2]); ny += (P[a + 2] - P[b + 2]) * (P[a] + P[b]); nz += (P[a] - P[b]) * (P[a + 1] + P[b + 1]);
  }
  out[0] = nx; out[1] = ny; out[2] = nz;
}
const N = new Float64Array(3);

/** 一张面的法向：一圈点的 Newell 法向归一（米的坐标里算）；不到三个角、面积是零 = [0, 0, 0]。不是活的面 = 抛（MeshView 那一头抛）。 */
export function faceNormal(view: MeshView, f: number): readonly [number, number, number] {
  const m = load(view, f);
  if (m < 3) return [0, 0, 0];
  newell(m, N);
  const l = hypot(N[0], N[1], N[2]);
  return l > 0 ? [N[0] / l, N[1] / l, N[2] / l] : [0, 0, 0];
}

/** 草稿里第 j 个角往里拐（凸）= false，往外拐（凹）= true：前后两条边的叉乘和法向反着。 */
function reflexAt(m: number, j: number, n: Float64Array): boolean {
  const P = scratch, u = 3 * ((j - 1 + m) % m), p = 3 * j, w = 3 * ((j + 1) % m);
  const ax = P[p] - P[u], ay = P[p + 1] - P[u + 1], az = P[p + 2] - P[u + 2], bx = P[w] - P[p], by = P[w + 1] - P[p + 1], bz = P[w + 2] - P[p + 2];
  return (ay * bz - az * by) * n[0] + (az * bx - ax * bz) * n[1] + (ax * by - ay * bx) * n[2] < 0;
}

/** 草稿里的点、法向 n：out 里前 t 个三角形，和 n 反着的把后两个对调。交回 t。 */
function wind(out: Int32Array | number[], t: number, n: Float64Array): number {
  const P = scratch;
  for (let i = 0; i < t; i++) {
    const a = 3 * out[3 * i], b = 3 * out[3 * i + 1], c = 3 * out[3 * i + 2];
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    if ((uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] < 0) { const x = out[3 * i + 1]; out[3 * i + 1] = out[3 * i + 2]; out[3 * i + 2] = x; }
  }
  return t;
}

/** 一张面的三角形：环上的位置（相对这张面的第一个角）三个一组写进 out（out 至少 3 ×（角数 − 2）格），交回三角形个数。
 *  每个三角形的绕向 = 这张面的绕向。面积是零、切不开 = 0。不是活的面 = 抛。normal（第六十一刀丙，名字暂定）= 顺手把 faceNormal 那个数写进去（同一次读进来的点，不再读第二遍）。 */
export function faceTriangles(view: MeshView, f: number, out: Int32Array | number[], normal?: Float64Array): number {
  const m = load(view, f);
  if (normal) { normal[0] = 0; normal[1] = 0; normal[2] = 0; }
  if (m < 3) return 0;
  newell(m, N);
  const l = hypot(N[0], N[1], N[2]);
  if (!(l > 0)) return 0;
  if (normal) { normal[0] = N[0] / l; normal[1] = N[1] / l; normal[2] = N[2] / l; }
  if (m === 3) { out[0] = 0; out[1] = 1; out[2] = 2; return 1; }
  if (m === 4) {
    const r0 = reflexAt(m, 0, N), r1 = reflexAt(m, 1, N), r2 = reflexAt(m, 2, N), r3 = reflexAt(m, 3, N);
    if (+r0 + +r1 + +r2 + +r3 < 2) {   // 两个以上的角往外拐 = 扭成 8 字的，往下当凹的真切（和改之前一样；统筹 11-27 障碍⑤）
      if (r1 || r3) { out[0] = 1; out[1] = 2; out[2] = 3; out[3] = 1; out[4] = 3; out[5] = 0; }   // 凹的角在 1 或 3 = 对角线过它；不凹 = 从第一个角起
      else { out[0] = 0; out[1] = 1; out[2] = 2; out[3] = 0; out[4] = 2; out[5] = 3; }
      return wind(out, 2, N);
    }
  }
  let concave = false;
  for (let j = 0; j < m && !concave; j++) concave = reflexAt(m, j, N);
  if (!concave) { for (let i = 1; i < m - 1; i++) { out[3 * (i - 1)] = 0; out[3 * (i - 1) + 1] = i; out[3 * (i - 1) + 2] = i + 1; } return wind(out, m - 2, N); }
  const pts: { x: number; y: number; z: number }[] = [];
  for (let i = 0; i < m; i++) pts.push({ x: scratch[3 * i], y: scratch[3 * i + 1], z: scratch[3 * i + 2] });
  let t: [number, number, number][];
  try { t = triangulateFace(pts); } catch { return 0; }   // 切不开 = 这一张不出（和改之前一样）
  for (let i = 0; i < t.length; i++) { out[3 * i] = t[i][0]; out[3 * i + 1] = t[i][1]; out[3 * i + 2] = t[i][2]; }
  return wind(out, t.length, N);
}
