// tools/convert-legacy/placement.ts —— 老摆放的 3×4 矩阵拆成第三稿的位置 / 旋转 / 缩放（契约第三稿第二节；施工单第十六节第 3 条）。
// 第三稿的约定（paths.ts CONVENTIONS）：先缩放、再旋转、再平移，p' = T + R·(S·p)；
//   旋转 = 轴 + 角（度），0 < 角 ≤ 180，轴里绝对值最大的那个分量是 1 或 −1（不归一化）；正好 180 时第一个不为零的分量是正的；没有旋转 = 不写。
//   缩放 = 三个不为零的数，只有第一个可以是负的（镜像）；没有缩放 = 不写。位置 = 1 微米格的整数（新文件的格子）；在原点 = 不写。没有切变。
// 老矩阵是行优先的 3×4（src/scene/xform.ts：x' = m0·x + m1·y + m2·z + m3，下面两行同样）。
// 拆不开的（有切变、某一轴缩成零、数不是有限的）= 抛：这一份文件不转，报告里点名是哪个物体（施工单第十六节第 3 条）。
// 核对不在这里：verify.ts 自己从轴角和缩放把矩阵乘回去，和老矩阵逐个数比（差 ≤ 1e-9）、位置比（差 ≤ 1 µm）。
// created 2026-11-17 by Claude Opus 5.5（Catsup小弟，第二段丙）

export interface Placement {
  /** 1 微米格的整数（x, y, z）；在原点 = null。 */
  readonly position: readonly [number, number, number] | null;
  readonly rotation: { readonly axis: readonly [number, number, number]; readonly angle: number } | null;
  readonly scale: readonly [number, number, number] | null;
}

/** 两根轴不垂直到这个程度（夹角的余弦）就算切变。老文件里的旋转是浮点算出来的，余弦在 1e-15 上下。 */
export const SHEAR_COS = 1e-9;
/** 旋转、缩放离「没有」这么近就不写（乘回去的差远小于核对的 1e-9）。 */
export const NONE_EPS = 1e-12;
const I32_MAX = 2147483647;

/** 对称取整到 1 微米格（和自由建模的点同一种取整：绝对值四舍五入再带回符号）。 */
const um = (x: number): number => { const q = Math.round(Math.abs(x) * 1e6); return x < 0 ? -q : q; };

export function decompose(m: readonly number[]): Placement {
  if (m.length !== 12 || !m.every(Number.isFinite)) throw new Error(`the placement matrix is not 12 finite numbers`);
  const col = (j: number): [number, number, number] => [m[j], m[4 + j], m[8 + j]];
  const c = [col(0), col(1), col(2)];
  const dot = (a: readonly number[], b: readonly number[]): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const len = c.map((v) => Math.hypot(v[0], v[1], v[2]));
  for (let j = 0; j < 3; j++) if (!(len[j] > 1e-12)) throw new Error(`the ${"xyz"[j]} axis is scaled to zero`);
  for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) {
    const cos = dot(c[i], c[j]) / (len[i] * len[j]);
    if (Math.abs(cos) > SHEAR_COS) throw new Error(`has shear: its ${"xyz"[i]} and ${"xyz"[j]} axes are not perpendicular (cos = ${cos.toExponential(3)})`);
  }
  const cross = [c[1][1] * c[2][2] - c[1][2] * c[2][1], c[1][2] * c[2][0] - c[1][0] * c[2][2], c[1][0] * c[2][1] - c[1][1] * c[2][0]];
  const sign = dot(c[0], cross) < 0 ? -1 : 1;
  const s: [number, number, number] = [sign * len[0], len[1], len[2]];
  // R 的第 j 列 = c_j / s_j；R[r][j]
  const R = (r: number, j: number): number => c[j][r] / s[j];
  let ident = true;
  for (let r = 0; r < 3; r++) for (let j = 0; j < 3; j++) if (Math.abs(R(r, j) - (r === j ? 1 : 0)) > NONE_EPS) ident = false;
  let rotation: Placement["rotation"] = null;
  if (!ident) {
    // 四元数（Shepperd 的取法：挑最大的那一项开方，哪个角度都不丢精度），w ≥ 0 → 角在 [0, 180]
    const tr = R(0, 0) + R(1, 1) + R(2, 2);
    let w: number, x: number, y: number, z: number;
    if (tr > 0) { const S = Math.sqrt(tr + 1) * 2; w = S / 4; x = (R(2, 1) - R(1, 2)) / S; y = (R(0, 2) - R(2, 0)) / S; z = (R(1, 0) - R(0, 1)) / S; }
    else if (R(0, 0) > R(1, 1) && R(0, 0) > R(2, 2)) { const S = Math.sqrt(1 + R(0, 0) - R(1, 1) - R(2, 2)) * 2; w = (R(2, 1) - R(1, 2)) / S; x = S / 4; y = (R(0, 1) + R(1, 0)) / S; z = (R(0, 2) + R(2, 0)) / S; }
    else if (R(1, 1) > R(2, 2)) { const S = Math.sqrt(1 + R(1, 1) - R(0, 0) - R(2, 2)) * 2; w = (R(0, 2) - R(2, 0)) / S; x = (R(0, 1) + R(1, 0)) / S; y = S / 4; z = (R(1, 2) + R(2, 1)) / S; }
    else { const S = Math.sqrt(1 + R(2, 2) - R(0, 0) - R(1, 1)) * 2; w = (R(1, 0) - R(0, 1)) / S; x = (R(0, 2) + R(2, 0)) / S; y = (R(1, 2) + R(2, 1)) / S; z = S / 4; }
    if (w < 0) { w = -w; x = -x; y = -y; z = -z; }
    const v = Math.hypot(x, y, z);
    if (!(v > 0)) throw new Error("the rotation has no axis (internal)");
    const big = Math.max(Math.abs(x), Math.abs(y), Math.abs(z));
    let axis: [number, number, number] = [x / big, y / big, z / big];
    let angle = (2 * Math.atan2(v, w) * 180) / Math.PI;
    // 正好 180 度（浮点算出来的 w 往往不是精确的 0，所以按算出来的角判）：绕 a 转 180 = 绕 −a 转 180，取第一个不为零的分量是正的那个
    if (angle >= 180) {
      angle = 180;
      const first = axis.find((a) => a !== 0)!;
      if (first < 0) axis = [-axis[0], -axis[1], -axis[2]];
    }
    // −0 不写进文件（轴的分量是 0 就是 0）
    axis = axis.map((a) => (a === 0 ? 0 : a)) as [number, number, number];
    if (!(angle > 0 && angle <= 180)) throw new Error(`rotation angle ${angle} is outside (0, 180] (internal)`);
    rotation = { axis, angle };
  }
  const scale = s.every((x) => Math.abs(x - 1) <= NONE_EPS) ? null : s;
  const p: [number, number, number] = [um(m[3]), um(m[7]), um(m[11])];
  for (const q of p) if (Math.abs(q) > I32_MAX) throw new Error(`its position ${q} µm is beyond the 32-bit 1 µm grid (±2147 m)`);
  const position = p.every((q) => q === 0) ? null : p;
  return { position, rotation, scale };
}
