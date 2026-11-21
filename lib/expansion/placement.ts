// lib/expansion/placement.ts —— 部件摆放的式子（一份文件里的层池和跨文件的那一层共用；施工单第四十一节第 2 刀抽出来）。
// created 2026-11-19 by Claude Opus 5.5（Catsup小弟）
// 第四刀第三段（2026-11-20，Claude Opus 5.5，Catsup小弟）：从 lib/definition-graph/ 搬到这里（施工单第四节第 6 条），式子没改；定义图从这里 import。
// 和测试里的笨办法 expand.ts 一字不差（pool.ts 原来那一段搬过来，没改式子）。

/** 轴（不用是单位长）+ 角度（度）→ 3×3 旋转，行优先，写进 m[o..o+9]。 */
export function rotation3(a0: number, a1: number, a2: number, deg: number, m: Float64Array, o: number): void {
  const n = Math.hypot(a0, a1, a2);
  const u0 = a0 / n, u1 = a1 / n, u2 = a2 / n;
  const th = (deg * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th), q = 1 - c;
  m[o] = c + u0 * u0 * q; m[o + 1] = u0 * u1 * q - u2 * s; m[o + 2] = u0 * u2 * q + u1 * s;
  m[o + 3] = u1 * u0 * q + u2 * s; m[o + 4] = c + u1 * u1 * q; m[o + 5] = u1 * u2 * q - u0 * s;
  m[o + 6] = u2 * u0 * q - u1 * s; m[o + 7] = u2 * u1 * q + u0 * s; m[o + 8] = c + u2 * u2 * q;
}

/** 世界矩阵 = 上一级的（4×3 行优先，最后一列平移）× 这一格的（旋转 3×3 行优先 r、缩放 s、平移 t）。和 expansion.ts _matrix 同一个式子。 */
export function composeChild(M: Float64Array, a: number, out: Float64Array, b: number, R: Float64Array, r9: number, S: ArrayLike<number>, T: ArrayLike<number>, t3: number): void {
  const s0 = S[t3], s1 = S[t3 + 1], s2 = S[t3 + 2];
  const l0 = R[r9] * s0, l1 = R[r9 + 1] * s1, l2 = R[r9 + 2] * s2, l3 = T[t3];
  const l4 = R[r9 + 3] * s0, l5 = R[r9 + 4] * s1, l6 = R[r9 + 5] * s2, l7 = T[t3 + 1];
  const l8 = R[r9 + 6] * s0, l9 = R[r9 + 7] * s1, l10 = R[r9 + 8] * s2, l11 = T[t3 + 2];
  for (let i = 0; i < 12; i += 4) {
    const x0 = M[a + i], x1 = M[a + i + 1], x2 = M[a + i + 2], x3 = M[a + i + 3];
    out[b + i] = x0 * l0 + x1 * l4 + x2 * l8 + 0;
    out[b + i + 1] = x0 * l1 + x1 * l5 + x2 * l9 + 0;
    out[b + i + 2] = x0 * l2 + x1 * l6 + x2 * l10 + 0;
    out[b + i + 3] = x0 * l3 + x1 * l7 + x2 * l11 + x3;
  }
}
