// attr/sample.ts —— 「之间」的混法 + 在一张带角值的多边形上取某个位置的值（两个内核共用；全仓按位置取值的代码只此一份，守卫 test/corner-columns.test.ts）。
// created 2026-11-14 by Claude Opus 5.5（筑基第一步刀 1：从 mesh/columns.ts 的 sampleAt / closestOnTriangle 原样搬来，加 outside 这一个明写的参数）。
// · 混法（mixCorners）：连续 = 按权重相加（从第一项起头、照来源的先后一项一项加，不从 0 加——0 + (−0) 会丢掉 −0 的那一位），插出来的数取整到 1/quantum；
//   离散 = 取权重最大的那个角（一样大取角号小的），逐位照抄。
// · 取样（samplePolygon）：三角形由调用方给（自由网格 = 显示时用的那套，format/triangulate.ts triangulateFace；硬表面 = 它显示时切的那套）。
//   先在每个三角形上找离这个位置最近的点（夹在三角形里），取最近的那个三角形；位置在多边形外面时：
//     clamp  = 用夹过的那个点的重心坐标（自由网格；多边形可以不平，外面没有定义）；
//     extend = 用这个位置投到那个三角形的平面上、不夹的重心坐标（顺延；硬表面的面是平的，顺延有定义）。三角形退化（三点共线 / 重合）退回夹的。
//   没有三角形 = 取不到，返回 false（调用方填 fill、报告「取不到」）。
import type { Pt3 } from "../kernel/geom.ts";
import type { ColumnDef } from "./column-def.ts";

/** 位置在多边形外面时怎么办（由几何的种类给）。 */
export type Outside = "clamp" | "extend";
/** 一个三角形 = 三个角号（在 pts / values 里第几个角）。 */
export type Tri = readonly [number, number, number];

/** 取整到格子（quantum 没有 = 不取整）。 */
export const quantize = (x: number, quantum: number | undefined): number => (quantum ? Math.round(x * quantum) / quantum : x);

/**
 * 「之间」：几个来源角按权重混成一个角的值，写进 out[o …]（arity 个数）。weights 和 corners 一一对应、至少一个；values = 各角的值（角号 × arity）。
 * 连续：按权重相加，从第一项起头、照给的先后加；取整到格子。离散：权重最大的那个角（一样大取角号小的），逐位照抄。
 */
export function mixCorners(def: Pick<ColumnDef, "continuous" | "quantum">, weights: readonly number[], corners: readonly number[], values: ArrayLike<number>, arity: number, out: Float32Array, o: number): void {
  if (!def.continuous) {
    const w = weights.map((x, i): [number, number] => [x, corners[i]]);
    w.sort((x, y) => y[0] - x[0] || x[1] - y[1]);
    const j = w[0][1];
    for (let k = 0; k < arity; k++) out[o + k] = values[j * arity + k];
    return;
  }
  for (let k = 0; k < arity; k++) {
    let x = weights[0] * values[corners[0] * arity + k];
    for (let i = 1; i < weights.length; i++) x += weights[i] * values[corners[i] * arity + k];
    out[o + k] = quantize(x, def.quantum);
  }
}

/**
 * 在一张带角值的多边形上取位置 p 的值，写进 out[o …]。tris = 三角形（角号）；pts = 各角的位置（x y z × 角）；values = 各角的值（角号 × arity）。
 * 返回 false = 取不到（没有三角形）。
 */
export function samplePolygon(tris: readonly Tri[], pts: Float64Array, values: ArrayLike<number>, arity: number, p: Pt3, def: Pick<ColumnDef, "continuous" | "quantum">, outside: Outside, out: Float32Array, o: number): boolean {
  let best = Infinity, bt = -1, bu = 0, bv = 0, bw = 0;
  for (let t = 0; t < tris.length; t++) {
    const [a, b, c] = tris[t];
    const r = closestOnTriangle(p, pts, a, b, c);
    if (r.d2 < best) { best = r.d2; bt = t; bu = r.u; bv = r.v; bw = r.w; }
  }
  if (bt < 0) return false;
  const [a, b, c] = tris[bt];
  if (outside === "extend") { const e = planeBarycentric(p, pts, a, b, c); if (e) { bu = e.u; bv = e.v; bw = e.w; } }
  mixCorners(def, [bu, bv, bw], [a, b, c], values, arity, out, o);
  return true;
}

/** 点到三角形 (a, b, c) 的最近点：重心坐标 (u, v, w)（和 = 1、都 ≥ 0）+ 距离平方。Ericson《Real-Time Collision Detection》5.1.5。 */
function closestOnTriangle(p: Pt3, P: Float64Array, ia: number, ib: number, ic: number): { u: number; v: number; w: number; d2: number } {
  const ax = P[3 * ia], ay = P[3 * ia + 1], az = P[3 * ia + 2], bx = P[3 * ib], by = P[3 * ib + 1], bz = P[3 * ib + 2], cx = P[3 * ic], cy = P[3 * ic + 1], cz = P[3 * ic + 2];
  const abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az, apx = p.x - ax, apy = p.y - ay, apz = p.z - az;
  const at = (u: number, v: number, w: number): { u: number; v: number; w: number; d2: number } => {
    const qx = u * ax + v * bx + w * cx - p.x, qy = u * ay + v * by + w * cy - p.y, qz = u * az + v * bz + w * cz - p.z;
    return { u, v, w, d2: qx * qx + qy * qy + qz * qz };
  };
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) return at(1, 0, 0);
  const bpx = p.x - bx, bpy = p.y - by, bpz = p.z - bz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return at(0, 1, 0);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const t = d1 / (d1 - d3); return at(1 - t, t, 0); }
  const cpx = p.x - cx, cpy = p.y - cy, cpz = p.z - cz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return at(0, 0, 1);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const t = d2 / (d2 - d6); return at(1 - t, 0, t); }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const t = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return at(0, 1 - t, t); }
  const den = 1 / (va + vb + vc), sv = vb * den, sw = vc * den;
  return at(1 - sv - sw, sv, sw);
}

/** p 投到三角形 (a, b, c) 的平面上、不夹的重心坐标（可以有负的）。三角形退化（三点共线 / 重合）= null。 */
function planeBarycentric(p: Pt3, P: Float64Array, ia: number, ib: number, ic: number): { u: number; v: number; w: number } | null {
  const ax = P[3 * ia], ay = P[3 * ia + 1], az = P[3 * ia + 2];
  const e0x = P[3 * ib] - ax, e0y = P[3 * ib + 1] - ay, e0z = P[3 * ib + 2] - az, e1x = P[3 * ic] - ax, e1y = P[3 * ic + 1] - ay, e1z = P[3 * ic + 2] - az;
  const qx = p.x - ax, qy = p.y - ay, qz = p.z - az;
  const d00 = e0x * e0x + e0y * e0y + e0z * e0z, d01 = e0x * e1x + e0y * e1y + e0z * e1z, d11 = e1x * e1x + e1y * e1y + e1z * e1z;
  const d20 = qx * e0x + qy * e0y + qz * e0z, d21 = qx * e1x + qy * e1y + qz * e1z;
  const den = d00 * d11 - d01 * d01;
  if (!(den > 1e-12 * d00 * d11)) return null;
  const v = (d11 * d20 - d01 * d21) / den, w = (d00 * d21 - d01 * d20) / den;
  return { u: 1 - v - w, v, w };
}
