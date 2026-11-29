// src/utilities/geometry/ring.ts —— 一圈点的两个几何函数：法向、切成三角形（上岸表第 62 件）。
// created 2026-11-28 by Claude Fable 5.2：从 src/freeform/kernel/face-geometry.ts 搬来（那里 2026-11-27 Claude Opus 5.5 写的），算法没动；
//   改的只有接口：以前吃编辑底座的读接口、自己把点读进草稿，现在点由叫的人给（P 里前 m 个点，三个数一个点，米）。这里不认识表、行号、活不活、元婴。
//   · ringNormal = 一圈点的 Newell 法向，归一；不到三个点、面积是零 = [0, 0, 0]。
//   · ringTriangles = 三角形照环上的位置（相对这一圈的第一个点）三个一组写进 out，交回几个三角形；
//     三角形 = 它自己；四边形 = 看一眼凹的角在哪，挑过凹角的那条对角线（不凹 = 从第一个角起；两个以上的角往外拐 = 扭成 8 字的，当凹的）；凸的多边形 = 从第一个角扇出去；
//     凹的 = 真切（./triangulate.ts：耳切 + 翻边）。面积是零、切不开 = 0 个。凹不凹 = 拿 Newell 法向看每个角往哪拐。
//   · 三角形的绕向 = 这一圈的绕向：每个三角形自己的法向和这一圈的 Newell 法向同一侧，不是就把后两个对调。只在这里说一次，读三角形的人都不用再看绕向。
//   · 不新开数组，凹的那一种除外（切的算法自己开压平的点和三角形的表）。P 只读，不改。
import { triangulateRing } from "./triangulate.ts";
import { hypot } from "../exact-math/index.ts";

/** P 里前 m 个点的 Newell 法向（没归一）。 */
function newell(P: ArrayLike<number>, m: number, out: Float64Array | number[]): void {
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < m; i++) {
    const a = 3 * i, b = 3 * ((i + 1) % m);
    nx += (P[a + 1] - P[b + 1]) * (P[a + 2] + P[b + 2]); ny += (P[a + 2] - P[b + 2]) * (P[a] + P[b]); nz += (P[a] - P[b]) * (P[a + 1] + P[b + 1]);
  }
  out[0] = nx; out[1] = ny; out[2] = nz;
}
const N = new Float64Array(3);

/** 一圈点（P 里前 m 个，三个数一个点）的法向：Newell 法向归一；不到三个点、面积是零 = [0, 0, 0]。 */
export function ringNormal(P: ArrayLike<number>, m: number): readonly [number, number, number] {
  if (m < 3) return [0, 0, 0];
  newell(P, m, N);
  const l = hypot(N[0], N[1], N[2]);
  return l > 0 ? [N[0] / l, N[1] / l, N[2] / l] : [0, 0, 0];
}

/** 第 j 个角往里拐（凸）= false，往外拐（凹）= true：前后两条边的叉乘和法向反着。 */
function reflexAt(P: ArrayLike<number>, m: number, j: number, n: Float64Array): boolean {
  const u = 3 * ((j - 1 + m) % m), p = 3 * j, w = 3 * ((j + 1) % m);
  const ax = P[p] - P[u], ay = P[p + 1] - P[u + 1], az = P[p + 2] - P[u + 2], bx = P[w] - P[p], by = P[w + 1] - P[p + 1], bz = P[w + 2] - P[p + 2];
  return (ay * bz - az * by) * n[0] + (az * bx - ax * bz) * n[1] + (ax * by - ay * bx) * n[2] < 0;
}

/** 法向 n：out 里前 t 个三角形，和 n 反着的把后两个对调。交回 t。 */
function wind(P: ArrayLike<number>, out: Int32Array | number[], t: number, n: Float64Array): number {
  for (let i = 0; i < t; i++) {
    const a = 3 * out[3 * i], b = 3 * out[3 * i + 1], c = 3 * out[3 * i + 2];
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    if ((uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] < 0) { const x = out[3 * i + 1]; out[3 * i + 1] = out[3 * i + 2]; out[3 * i + 2] = x; }
  }
  return t;
}

/** 一圈点（P 里前 m 个，三个数一个点）切成三角形：环上的位置（相对第一个点）三个一组写进 out（out 至少 3 ×（m − 2）格），交回三角形个数。
 *  每个三角形的绕向 = 这一圈的绕向。不到三个点、面积是零、切不开 = 0。normal = 顺手把 ringNormal 那个数写进去（切不开时是 0 0 0）。 */
export function ringTriangles(P: ArrayLike<number>, m: number, out: Int32Array | number[], normal?: Float64Array): number {
  if (normal) { normal[0] = 0; normal[1] = 0; normal[2] = 0; }
  if (m < 3) return 0;
  newell(P, m, N);
  const l = hypot(N[0], N[1], N[2]);
  if (!(l > 0)) return 0;
  if (normal) { normal[0] = N[0] / l; normal[1] = N[1] / l; normal[2] = N[2] / l; }
  if (m === 3) { out[0] = 0; out[1] = 1; out[2] = 2; return 1; }
  if (m === 4) {
    const r0 = reflexAt(P, m, 0, N), r1 = reflexAt(P, m, 1, N), r2 = reflexAt(P, m, 2, N), r3 = reflexAt(P, m, 3, N);
    if (+r0 + +r1 + +r2 + +r3 < 2) {   // 两个以上的角往外拐 = 扭成 8 字的，往下当凹的真切
      if (r1 || r3) { out[0] = 1; out[1] = 2; out[2] = 3; out[3] = 1; out[4] = 3; out[5] = 0; }   // 凹的角在 1 或 3 = 对角线过它；不凹 = 从第一个角起
      else { out[0] = 0; out[1] = 1; out[2] = 2; out[3] = 0; out[4] = 2; out[5] = 3; }
      return wind(P, out, 2, N);
    }
  }
  let concave = false;
  for (let j = 0; j < m && !concave; j++) concave = reflexAt(P, m, j, N);
  if (!concave) { for (let i = 1; i < m - 1; i++) { out[3 * (i - 1)] = 0; out[3 * (i - 1) + 1] = i; out[3 * (i - 1) + 2] = i + 1; } return wind(P, out, m - 2, N); }
  N[0] /= l; N[1] /= l; N[2] /= l;   // 压平用的基要单位法向；后面的 wind 只看符号
  return wind(P, out, triangulateRing(P, m, N, out), N);
}
