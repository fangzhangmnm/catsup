// src/utilities/exact-math/plane-basis.ts —— 平面里的整数正交基：三个格点定的平面，交法向和面内两个互相垂直的整数向量。
// 投影 = 坐标的差和 u、v 点乘，得到的是精确的整数，共线、绕向、相交都不变；两轴的比例可以不同，量长度时各除以自己的长（定义页 N15）。
// 从 src/utilities/geometry/triangulate.ts 提出来，算法没动（BRep 工单第 28 刀）。created 2026-12-23 by Claude Code
import { normalize3 } from "./vec3.ts";

export type GridVector = readonly [bigint, bigint, bigint];

export const crossGrid = ([a, b, c]: GridVector, [x, y, z]: GridVector): GridVector =>
  [b * z - c * y, c * x - a * z, a * y - b * x];
export const dotGrid = ([a, b, c]: GridVector, [x, y, z]: GridVector): bigint => a * x + b * y + c * z;
export const inDouble = ([x, y, z]: GridVector): { x: number; y: number; z: number } => ({ x: Number(x), y: Number(y), z: Number(z) });
/** 数组里两个三元组的差；to、from 是第一个数的下标。 */
export function gridDifference(p: ArrayLike<number>, to: number, from: number): GridVector {
  return [BigInt(p[to] - p[from]), BigInt(p[to + 1] - p[from + 1]), BigInt(p[to + 2] - p[from + 2])];
}

function gcd(a: bigint, b: bigint): bigint {
  while (b !== 0n) [a, b] = [b, a % b];
  return a < 0n ? -a : a;
}
function primitive([x, y, z]: GridVector): GridVector {
  const d = gcd(gcd(x, y), z);
  return d ? [x / d, y / d, z / d] : [0n, 0n, 0n];
}

/**
 * plane 从 offset 起的九个数 = 平面上的三个格点。法向 n = 按右手从第一点看后两点；(u, v, n) 右手。三个向量各自约到最简。
 * 三点共线（定不出平面）= null。
 */
export function planeGridBasis(plane: ArrayLike<number>, offset: number): { readonly n: GridVector; readonly u: GridVector; readonly v: GridVector } | null {
  const n = primitive(crossGrid(gridDifference(plane, offset + 3, offset), gridDifference(plane, offset + 6, offset)));
  if (n.every((x) => x === 0n)) return null;
  // 最不平行的轴起基，与 vec3.ts 的 planeBasis 取向相同。
  const unit = normalize3(inDouble(n));
  const ax = Math.abs(unit.x), ay = Math.abs(unit.y), az = Math.abs(unit.z);
  const seed: GridVector = ax <= ay && ax <= az ? [1n, 0n, 0n] : ay <= az ? [0n, 1n, 0n] : [0n, 0n, 1n];
  const u = primitive(crossGrid(n, seed));
  return { n, u, v: primitive(crossGrid(n, u)) };
}
