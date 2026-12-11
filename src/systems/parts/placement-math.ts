// src/systems/parts/placement-math.ts —— 部件引擎的摆放算术：把一个变换折进部件的摆放；换主人时摆放怎么补才在世界里不动。
// created 2026-12-05 by Claude Opus 5.5（部件引擎工单第 3 刀；工单 ai-docs/20261204-part-engine-workorder.md）。
// 纯算术，不读文档、不写。摆放的式子照 src/document-model/expansion/placement.ts：一份摆放 = 平移 p、旋转 R（轴 + 角度，度）、缩放 S（沿自己的三根轴），
//   在主人的坐标里 x ↦ p + R·diag(S)·x。没有切变这一格（存不了切变）。
//
// 折一个变换（part.transform）照 Blender 物体模式的挪、转、缩，三步的先后 = 先缩、再转、再挪，都绕同一个中心 c（在主人的坐标里）：
//   p' = c + Q·K·(p − c) + t
//   R' = Q·R                                    （给了旋转才换；没给 = 原样，不重新折一遍）
//   S'_i = S_i · σ_i·|K·r_i|                     （r_i = R 的第 i 根轴；σ_i = r_i·K·r_i 的正负，等于 0 算正；给了缩放才换）
//   K = 缩放：沿主人的轴 = diag(k)；给了缩放的朝向 F（scaleOrientation）= F·diag(k)·Fᵀ。
//   缩放沿的轴和部件自己的轴斜着、倍数又不一样时，真的结果带切变，存不了：交回 "shear"，由命令拦下说原因
//   （部件引擎工单第 6 刀，2026-12-05；user 10-26「如果发生斜切能不能在发生的时候护栏住，然后提示报错？」「不应该静默break」。第 3 刀照 Blender 把切变丢掉的做法退掉了）。
// 改原点（part.set_origin）：定义的原点挪到它现在坐标里的 o（里面的东西都减 o）之后，摆着它的一份摆放要在世界里不动：p' = p + R·diag(S)·o，旋转和缩放原样。
// 抄进另一个主人（part.duplicate 的 dest，第 9 刀）：顺着路线一层一层折——往上一层 = 那一层的摆放 × 这一份（overParent），往下一层 = 那一层的摆放的逆 × 这一份（underParent）。
// 换主人（part.create_parent）：新的摆放 = 新父亲的摆放的逆 × 原来的摆放；带切变（新父亲缩放不均匀又和孩子斜着）、新父亲缩放有 0 = 做不到，交回 null。
import { atan2, cos, hypot, sin } from "../../utilities/exact-math/index.ts";

export type Vec3 = readonly [number, number, number];
/** 3×3，行优先。 */
export type Mat3 = readonly [number, number, number, number, number, number, number, number, number];
export interface Placement { readonly p: Vec3; readonly R: Mat3; readonly S: Vec3 }

export const IDENTITY: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];

/** 轴（不用是单位长，不许是 0）+ 角度（度）→ 旋转。和 placement.ts 的 rotation3 同一个式子。 */
export function rotationOf(axis: Vec3, deg: number): Mat3 {
  const n = hypot(axis[0], axis[1], axis[2]);
  const u0 = axis[0] / n, u1 = axis[1] / n, u2 = axis[2] / n;
  const th = (deg * Math.PI) / 180, c = cos(th), s = sin(th), q = 1 - c;
  return [
    c + u0 * u0 * q, u0 * u1 * q - u2 * s, u0 * u2 * q + u1 * s,
    u1 * u0 * q + u2 * s, c + u1 * u1 * q, u1 * u2 * q - u0 * s,
    u2 * u0 * q - u1 * s, u2 * u1 * q + u0 * s, c + u2 * u2 * q,
  ];
}
/** 旋转 → 轴（单位长）+ 角度（度，0 到 180）。转了 0 度 = 轴 [0, 0, 1]。经四元数（Shepperd），180 度附近也稳。 */
export function axisAngleOf(m: Mat3): { axis: [number, number, number]; angle: number } {
  const [a, b, c, d, e, f, g, h, i] = m, tr = a + e + i;
  let w: number, x: number, y: number, z: number;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; w = s / 4; x = (h - f) / s; y = (c - g) / s; z = (d - b) / s; }
  else if (a > e && a > i) { const s = Math.sqrt(1 + a - e - i) * 2; w = (h - f) / s; x = s / 4; y = (b + d) / s; z = (c + g) / s; }
  else if (e > i) { const s = Math.sqrt(1 + e - a - i) * 2; w = (c - g) / s; x = (b + d) / s; y = s / 4; z = (f + h) / s; }
  else { const s = Math.sqrt(1 + i - a - e) * 2; w = (d - b) / s; x = (c + g) / s; y = (f + h) / s; z = s / 4; }
  if (w < 0) { w = -w; x = -x; y = -y; z = -z; }
  const v = hypot(x, y, z);
  if (v < 1e-15) return { axis: [0, 0, 1], angle: 0 };
  return { axis: [x / v, y / v, z / v], angle: (2 * atan2(v, w) * 180) / Math.PI };
}

export const mul = (A: Mat3, B: Mat3): Mat3 => [
  A[0] * B[0] + A[1] * B[3] + A[2] * B[6], A[0] * B[1] + A[1] * B[4] + A[2] * B[7], A[0] * B[2] + A[1] * B[5] + A[2] * B[8],
  A[3] * B[0] + A[4] * B[3] + A[5] * B[6], A[3] * B[1] + A[4] * B[4] + A[5] * B[7], A[3] * B[2] + A[4] * B[5] + A[5] * B[8],
  A[6] * B[0] + A[7] * B[3] + A[8] * B[6], A[6] * B[1] + A[7] * B[4] + A[8] * B[7], A[6] * B[2] + A[7] * B[5] + A[8] * B[8],
];
export const apply = (A: Mat3, v: Vec3): Vec3 => [A[0] * v[0] + A[1] * v[1] + A[2] * v[2], A[3] * v[0] + A[4] * v[1] + A[5] * v[2], A[6] * v[0] + A[7] * v[1] + A[8] * v[2]];
const transpose = (A: Mat3): Mat3 => [A[0], A[3], A[6], A[1], A[4], A[7], A[2], A[5], A[8]];
const column = (A: Mat3, j: number): Vec3 => [A[j], A[3 + j], A[6 + j]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** 一个要折进去的变换：中心 c，先缩 k（沿主人的轴）、再转 Q、再挪 t。没给的那一样 = null（不动）。 */
export interface Fold { readonly center: Vec3; readonly scale: Vec3 | null; /** 缩放沿的三根轴（列）；null = 主人的轴。 */ readonly scaleFrame?: Mat3 | null; readonly rotation: Mat3 | null; readonly move: Vec3 | null }

/** 折进一份摆放。交回新的平移、新的旋转（没给旋转 = null，原样留着）、新的缩放（没给缩放 = null，原样留着）。
 *  缩放会让这份摆放带切变（部件的某根轴被缩放拉歪了）= "shear"。 */
export function fold(pl: Placement, f: Fold): { p: [number, number, number]; R: Mat3 | null; S: [number, number, number] | null } | "shear" {
  const k = f.scale ?? [1, 1, 1], Q = f.rotation ?? IDENTITY, t = f.move ?? [0, 0, 0], c = f.center;
  const D: Mat3 = [k[0], 0, 0, 0, k[1], 0, 0, 0, k[2]];
  const K: Mat3 = f.scale && f.scaleFrame ? mul(mul(f.scaleFrame, D), transpose(f.scaleFrame)) : D;
  const d = apply(K, [pl.p[0] - c[0], pl.p[1] - c[1], pl.p[2] - c[2]]);
  const qd = apply(Q, d);
  const p: [number, number, number] = [c[0] + qd[0] + t[0], c[1] + qd[1] + t[1], c[2] + qd[2] + t[2]];
  let S: [number, number, number] | null = null;
  if (f.scale) {
    S = [0, 0, 0];
    const tol = 1e-9 * Math.max(Math.abs(k[0]), Math.abs(k[1]), Math.abs(k[2]));
    for (let i = 0; i < 3; i++) {
      const r = column(pl.R, i), kr = apply(K, r), along = dot(r, kr);   // r 是单位长：K·r 沿 r 的那一份
      if (hypot(kr[0] - along * r[0], kr[1] - along * r[1], kr[2] - along * r[2]) > tol) return "shear";   // 这根轴被拉歪了
      S[i] = pl.S[i] * along;
    }
  }
  return { p, R: f.rotation ? mul(Q, pl.R) : null, S };
}

/** 定义的原点挪到它现在坐标里的 o 之后，摆着它的这一份摆放的新平移（世界里不动）：p + R·diag(S)·o。 */
export function originMoved(pl: Placement, o: Vec3): [number, number, number] {
  const d = apply(pl.R, [pl.S[0] * o[0], pl.S[1] * o[1], pl.S[2] * o[2]]);
  return [pl.p[0] + d[0], pl.p[1] + d[1], pl.p[2] + d[2]];
}

/** 一份摆放 x ↦ P·x 的逆，再乘一份摆放 L：交回 P⁻¹·L 拆成平移、旋转、缩放。
 *  P 没有缩放（或者缩放是 1, 1, 1）= 只转、只挪：缩放原样、旋转 = Qᵀ·R，不经开方。
 *  别的：拆列；带切变（列不正交）、P 的缩放有 0、L 的缩放有 0、拆出来的旋转是镜像 = null。 */
export function underParent(P: Placement, L: Placement): { p: [number, number, number]; R: Mat3; S: [number, number, number] } | null {
  const Qt = transpose(P.R), off: Vec3 = [L.p[0] - P.p[0], L.p[1] - P.p[1], L.p[2] - P.p[2]];
  const rigid = P.S[0] === 1 && P.S[1] === 1 && P.S[2] === 1;
  if (rigid) { const q = apply(Qt, off); return { p: [q[0], q[1], q[2]], R: mul(Qt, L.R), S: [L.S[0], L.S[1], L.S[2]] }; }
  if (P.S.some((x) => x === 0) || L.S.some((x) => x === 0)) return null;
  const inv: Vec3 = [1 / P.S[0], 1 / P.S[1], 1 / P.S[2]];
  const q = apply(Qt, off), p: [number, number, number] = [q[0] * inv[0], q[1] * inv[1], q[2] * inv[2]];
  // 线性部分 M = diag(1/k)·Qᵀ·R·diag(S)：第 j 列 = diag(1/k)·Qᵀ·r_j·S_j
  const QtR = mul(Qt, L.R);
  const split = splitColumns([0, 1, 2].map((j) => { const r = column(QtR, j); return [r[0] * inv[0] * L.S[j], r[1] * inv[1] * L.S[j], r[2] * inv[2] * L.S[j]] as Vec3; }), L.S);
  return split && { p, R: split.R, S: split.S };
}

/** 一个线性部分的三列（第 j 列 = 一根单位长的轴 × LS[j] 再被拉过）拆成旋转和缩放：缩放的正负跟 LS。列不正交（切变）、拆出来的旋转是镜像 = null。 */
function splitColumns(ms: readonly Vec3[], LS: Vec3): { R: Mat3; S: [number, number, number] } | null {
  const cols: Vec3[] = [], S: [number, number, number] = [0, 0, 0];
  for (let j = 0; j < 3; j++) {
    const m = ms[j], len = hypot(m[0], m[1], m[2]), s = LS[j] < 0 ? -1 : 1;
    S[j] = s * len; cols.push([m[0] / S[j], m[1] / S[j], m[2] / S[j]]);
  }
  for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) if (Math.abs(dot(cols[a], cols[b])) > 1e-9) return null;   // 切变
  const R: Mat3 = [cols[0][0], cols[1][0], cols[2][0], cols[0][1], cols[1][1], cols[2][1], cols[0][2], cols[1][2], cols[2][2]];
  const det = R[0] * (R[4] * R[8] - R[5] * R[7]) - R[1] * (R[3] * R[8] - R[5] * R[6]) + R[2] * (R[3] * R[7] - R[4] * R[6]);
  if (det < 0) return null;   // 缩放带负号：拆出来是镜像，存不了
  return { R, S };
}

/** 一份摆放 P 乘一份摆放 L：交回 P·L 拆成平移、旋转、缩放（L 在 P 摆的那一层里 → 在 P 的主人那一层里；part.duplicate 的 dest 往上走一层用，第 9 刀）。
 *  P 没有缩放 = 只转、只挪：缩放原样、旋转 = Q·R，不经开方。别的：拆列；带切变、缩放有 0、拆出来是镜像 = null。 */
export function overParent(P: Placement, L: Placement): { p: [number, number, number]; R: Mat3; S: [number, number, number] } | null {
  const d = apply(P.R, [P.S[0] * L.p[0], P.S[1] * L.p[1], P.S[2] * L.p[2]]), p: [number, number, number] = [P.p[0] + d[0], P.p[1] + d[1], P.p[2] + d[2]];
  if (P.S[0] === 1 && P.S[1] === 1 && P.S[2] === 1) return { p, R: mul(P.R, L.R), S: [L.S[0], L.S[1], L.S[2]] };
  if (P.S.some((x) => x === 0) || L.S.some((x) => x === 0)) return null;
  // 线性部分 M = Q·diag(k)·R·diag(S)：第 j 列 = Q·(diag(k)·r_j)·S_j
  const split = splitColumns([0, 1, 2].map((j) => { const r = column(L.R, j), m = apply(P.R, [P.S[0] * r[0], P.S[1] * r[1], P.S[2] * r[2]]); return [m[0] * L.S[j], m[1] * L.S[j], m[2] * L.S[j]] as Vec3; }), L.S);
  return split && { p, R: split.R, S: split.S };
}
