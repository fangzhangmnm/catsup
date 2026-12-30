// src/model-exchange/matrix.ts —— 3×4 矩阵（行优先，最后一列是平移）和它拆成的平移、旋转、缩放。模型进出工单第 1 刀。created 2026-12-29 by Claude Code。

import { asin, atan2, cos, hypot, sin } from "../utilities/exact-math/index.ts";

/** 12 个数，行优先：`[m00 m01 m02 tx, m10 m11 m12 ty, m20 m21 m22 tz]`。 */
export type Matrix34 = readonly number[];
export const IDENTITY: Matrix34 = Object.freeze([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);

/** 先做 b 再做 a。 */
export function multiply(a: Matrix34, b: Matrix34): number[] {
  const out = new Array<number>(12);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++)
    out[4 * i + j] = a[4 * i]! * b[j]! + a[4 * i + 1]! * b[4 + j]! + a[4 * i + 2]! * b[8 + j]! + (j === 3 ? a[4 * i + 3]! : 0);
  return out;
}
export function determinant(m: Matrix34): number {
  return m[0]! * (m[5]! * m[10]! - m[6]! * m[9]!) - m[1]! * (m[4]! * m[10]! - m[6]! * m[8]!) + m[2]! * (m[4]! * m[9]! - m[5]! * m[8]!);
}
/** 法向跟着走的那个 3×3（余子式矩阵 = 逆的转置 × 行列式，行优先九个数）；行列式是负的时候已经把符号翻回来，变出来的法向仍朝外。 */
export function normalMatrix(m: Matrix34): number[] {
  const [a, b, c, , d, e, f, , g, h, i] = m as number[], s = determinant(m) < 0 ? -1 : 1;
  return [e! * i! - f! * h!, f! * g! - d! * i!, d! * h! - e! * g!, c! * h! - b! * i!, a! * i! - c! * g!, b! * g! - a! * h!, b! * f! - c! * e!, c! * d! - a! * f!, a! * e! - b! * d!].map((x) => x * s);
}

export interface Trs { readonly translation: readonly number[]; /** 3×3，行优先，行列式 +1。 */ readonly rotation: readonly number[]; readonly scale: readonly number[] }
/** 两根轴的夹角差多少（余弦）以内算直角：文本格式里的矩阵只写六七位有效数字。 */
const SKEW = 1e-5;
/** 拆成平移、旋转、缩放。左右手翻了 = X 的缩放是负的。有斜切、有一根轴缩成零 = null。 */
export function decompose(m: Matrix34): Trs | null {
  const s = [0, 1, 2].map((j) => hypot(m[j]!, m[4 + j]!, m[8 + j]!));
  if (!s.every((x) => x > 0 && Number.isFinite(x))) return null;
  if (determinant(m) < 0) s[0] = -s[0]!;
  const r = [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => m[4 * i + j]! / s[j]!));
  for (const [a, b] of [[0, 1], [0, 2], [1, 2]] as const) if (Math.abs(r[a]! * r[b]! + r[3 + a]! * r[3 + b]! + r[6 + a]! * r[6 + b]!) > SKEW) return null;
  return { translation: [m[3]!, m[7]!, m[11]!], rotation: r, scale: s };
}
export function compose(translation: readonly number[], r: readonly number[], s: readonly number[]): number[] {
  return [0, 1, 2].flatMap((i) => [r[3 * i]! * s[0]!, r[3 * i + 1]! * s[1]!, r[3 * i + 2]! * s[2]!, translation[i]!]);
}

/** 旋转 → 四元数 x y z w。 */
export function quaternionOf(r: readonly number[]): [number, number, number, number] {
  const [a, b, c, d, e, f, g, h, i] = r as [number, number, number, number, number, number, number, number, number], t = a + e + i;
  let q: [number, number, number, number];
  if (t > 0) { const s = 2 * Math.sqrt(t + 1); q = [(h - f) / s, (c - g) / s, (d - b) / s, s / 4]; }
  else if (a > e && a > i) { const s = 2 * Math.sqrt(1 + a - e - i); q = [s / 4, (b + d) / s, (c + g) / s, (h - f) / s]; }
  else if (e > i) { const s = 2 * Math.sqrt(1 + e - a - i); q = [(b + d) / s, s / 4, (f + h) / s, (c - g) / s]; }
  else { const s = 2 * Math.sqrt(1 + i - a - e); q = [(c + g) / s, (f + h) / s, s / 4, (d - b) / s]; }
  const l = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]);
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
}
/** 旋转 → 绕哪根轴转多少度（0 到 180）。 */
export function axisAngleOf(r: readonly number[]): { readonly axis: readonly [number, number, number]; readonly degrees: number } {
  const q = quaternionOf(r), s = q[3] < 0 ? -1 : 1, l = hypot(q[0], q[1], q[2]);
  return l < 1e-12 ? { axis: [0, 0, 1], degrees: 0 } : { axis: [s * q[0] / l, s * q[1] / l, s * q[2] / l], degrees: 2 * atan2(l, s * q[3]) * 180 / Math.PI };
}
export function rotationOfQuaternion(q: readonly number[]): number[] {
  const l = Math.sqrt(q[0]! * q[0]! + q[1]! * q[1]! + q[2]! * q[2]! + q[3]! * q[3]!) || 1, x = q[0]! / l, y = q[1]! / l, z = q[2]! / l, w = q[3]! / l;
  return [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)];
}
/** 旋转 → 先绕 X、再绕 Y、再绕 Z 的三个角（度）。 */
export function eulerXyzOf(r: readonly number[]): [number, number, number] {
  const deg = 180 / Math.PI, sy = Math.max(-1, Math.min(1, -r[6]!));
  if (Math.abs(sy) > 1 - 1e-12) return [atan2(-r[5]!, r[4]!) * deg, asin(sy) * deg, 0];
  return [atan2(r[7]!, r[8]!) * deg, asin(sy) * deg, atan2(r[3]!, r[0]!) * deg];
}
/** 三个角（度）→ 旋转。order = 先绕哪根、再绕哪根、最后绕哪根。 */
export function rotationOfEuler(deg: readonly number[], order = "xyz"): number[] {
  let r = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  for (const axis of order) {
    const i = "xyz".indexOf(axis), a = (deg[i]! * Math.PI) / 180, c = cos(a), s = sin(a);
    const one = i === 0 ? [1, 0, 0, 0, c, -s, 0, s, c] : i === 1 ? [c, 0, s, 0, 1, 0, -s, 0, c] : [c, -s, 0, s, c, 0, 0, 0, 1];
    r = [0, 1, 2].flatMap((y) => [0, 1, 2].map((x) => one[3 * y]! * r[x]! + one[3 * y + 1]! * r[3 + x]! + one[3 * y + 2]! * r[6 + x]!));
  }
  return r;
}
