// src/controller/protractor-geom.ts —— 量角器的纯几何：绕轴的有向角、转到和坐标轴平行时吸住（大刀第四十刀，拉出的第二步「转朝向」用）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。从老的 src/editor/protractor-geom.ts（0.11 尺规纪元 ⑥，2026-10-24，Claude Fable 5.1）原样拷来
//   angleAbout、axisAlignAngle 两个函数和 axisAlignAngle 的默认窗 PROT_SNAP_DEG（统筹 11-26：拷，不搬；照 ids.ts、unit-systems.ts 的办法）。
//   老文件一个字不动、老程序照旧用它；老的那一份老程序清掉时删。和老的只差一处：坐标架的类型（老的引 src/scene/xform.ts 的 Frame）
//   这里写成只要 x / y / z 三根轴的结构类型，函数只读这三根，不多引一个文件。
import { add3, cross3, dot3, normalize3, scale3, sub3, type Pt3 } from "../utilities/exact-math/vec3.ts";
import { atan2, cos, hypot, sin } from "../utilities/exact-math/index.ts";

type Frame = { readonly x: Pt3; readonly y: Pt3; readonly z: Pt3 };

/** 与旋转工具同一套手感：15° 一档，离档 ≤ 1.5° 吸上去；参考点离圆心至少 1 cm。 */
export const PROT_SNAP_DEG = 1.5;   // PROT_SNAP_DEG = 和坐标轴平行的角度窗（「具体的东西」）；15° 档归 increments.ts gridSnap、一律取整（2026-11-12 起没有窗）
/** 点 q 相对参考方向（center→ref）绕 axis 的有向角（弧度，右手）。 */
export function angleAbout(center: Pt3, axis: Pt3, ref: Pt3, q: Pt3): number {
  const a = sub3(ref, center), b = sub3(q, center);
  return atan2(dot3(cross3(a, b), axis), dot3(a, b));
}

/**
 * 轴向咬合（user 2026-10-24「旋转的时候坐标轴方向也有snap」）：参考方向转到与上下文某轴（±x / ±y / ±z 投到转动平面）平行时吸住。
 * 返回吸住后的角与那根轴；离最近轴向 > snapDeg → null。
 */
export function axisAlignAngle(center: Pt3, axis: Pt3, ref: Pt3, frame: Frame, ang: number, snapDeg = PROT_SNAP_DEG): { ang: number; axis: "x" | "y" | "z" } | null {
  const n = normalize3(axis);
  let best: { ang: number; axis: "x" | "y" | "z" } | null = null, bestDiff = (snapDeg * Math.PI) / 180;
  for (const [name, d0] of [["x", frame.x], ["y", frame.y], ["z", frame.z]] as const) {
    for (const sgn of [1, -1]) {
      const d = scale3(d0, sgn);
      const proj = sub3(d, scale3(n, dot3(d, n)));
      if (hypot(proj.x, proj.y, proj.z) < 1e-6) continue;   // 轴与转轴平行：转动平面里没有它
      const target = angleAbout(center, n, ref, add3(center, proj));
      let diff = target - ang;
      diff = atan2(sin(diff), cos(diff));   // 归到 (−π, π]
      if (Math.abs(diff) < bestDiff) { bestDiff = Math.abs(diff); best = { ang: ang + diff, axis: name }; }
    }
  }
  return best;
}
