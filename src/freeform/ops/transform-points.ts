// src/freeform/ops/transform-points.ts —— 挪点（mesh.transform_points 的几何那一段）。算法只对着接口（../kernel/edit-mesh.ts）写。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十八刀第 ⑤ 步：第四十六刀留下的「挪点开算法文件并进对照」）。
// 参数（行是不是活的点、有没有重复、xform 是不是 12 个有限的数）由命令那一层查过才进来；这里只做几何。
import type { EditMesh } from "../kernel/edit-mesh.ts";

/** 这几个点各自乘 xform（3×4、行优先、米：[r00 r01 r02 tx, r10 r11 r12 ty, r20 r21 r22 tz]），写回去；别的不动。没有点 = 什么都不做。 */
export function transformPoints(m: EditMesh, rows: readonly number[], x: readonly number[]): void {
  if (!rows.length) return;
  const at = new Float64Array(3 * rows.length), out = new Array<number>(3 * rows.length);
  m.pointsAt(rows, at);
  for (let i = 0; i < rows.length; i++) {
    const px = at[3 * i], py = at[3 * i + 1], pz = at[3 * i + 2];
    out[3 * i] = x[0] * px + x[1] * py + x[2] * pz + x[3];
    out[3 * i + 1] = x[4] * px + x[5] * py + x[6] * pz + x[7];
    out[3 * i + 2] = x[8] * px + x[9] * py + x[10] * pz + x[11];
  }
  m.movePoints(rows, out);
}
