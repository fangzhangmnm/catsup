// src/document-model/expansion/placement.ts —— 部件摆放的式子，和读摆放的那一处（大刀第十刀第 1 节）。
// created 2026-11-19 by Claude Opus 5.5（Catsup小弟）
// 第四刀第三段（2026-11-20，Claude Opus 5.5，Catsup小弟）：从 lib/definition-graph/ 搬到这里（施工单第四节第 6 条），式子没改。
// 大刀第十刀（2026-11-23，Claude Opus 5.5，Catsup小弟）：新的线自己一份 parseTransform（照 lib/workpiece/parts.ts 那一份抄，读法一个字不改；
//   两边不互相 import，上一代那一份跟着 lib/workpiece 在第十二刀一起删）。
//   读摆放只经这里：一项部件和它摆的那个 asset 自己的 transform → 用哪一份（placementValue）→ 旋转、缩放、平移（placementOf）。
//   别处不许直接读 override 里的 transform（以后摆放搬进表，只改这个文件）。
//   大刀第三十二刀之后的小刀（2026-11-26，Claude Opus 5.5，Catsup小弟）：rotation3 的 hypot / cos / sin 改用数学小库（src/utilities/exact-math），各台机器算出来逐位一样。
//   自由建模的命令 2026-11-28 已经不借老内核，但 src/freeform 里还有约一百处直接用 Math 的开方、三角函数（没走数学小库），
//   所以命令算出来的位置在不同机器上仍不保证逐位一样；改用数学小库 = 上岸表第 52 件。（edited 2026-11-28 by Claude Opus 5.5）
import type { Json } from "../undo/index.ts";
import { version, type Version } from "../../backward-compatibility/index.ts";
import { cos, hypot, sin } from "../../utilities/exact-math/index.ts";

/** 摆放的那个 property 的名字。 */
export const TRANSFORM = "transform";
/** property transform 的定义：名字 → 现在的号。 */
export const TRANSFORM_DEFINITION: Readonly<Record<string, Version>> = Object.freeze({ [TRANSFORM]: version(1, 0, 0) });

export type Vec3 = [number, number, number];
export interface Transform { position?: Vec3; rotation?: { axis: Vec3; angle: number }; scale?: Vec3 }

const isObj = (v: unknown): v is { readonly [k: string]: Json } => !!v && typeof v === "object" && !Array.isArray(v);
const vec3 = (v: unknown): v is Vec3 => Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === "number" && Number.isFinite(x));
/** 认得出 = 交回各样；认不出 = null。
 *  这个块里多出来的、这个程序不认识的键不算认不出（文件协议收尾，2026-12-04；user 12-04：「内核里面带着不认识的键，可以」）：读认识的三样，别的键留在原处不看；
 *  rotation 里面同样只读 axis、angle。认识的键的值样子不对才算认不出。 */
export function parseTransform(v: Json): Transform | null {
  if (!isObj(v)) return null;
  const out: Transform = {};
  for (const [k, x] of Object.entries(v)) {
    if (k === "position" || k === "scale") { if (!vec3(x)) return null; out[k] = [x[0], x[1], x[2]]; }
    else if (k === "rotation") {
      if (!isObj(x) || !vec3(x.axis) || typeof x.angle !== "number" || !Number.isFinite(x.angle)) return null;
      out.rotation = { axis: [x.axis[0], x.axis[1], x.axis[2]], angle: x.angle };
    }
  }
  return out;
}

/** 一项部件（根 = null）的摆放用哪一份：它的 override 里有 transform 这个键 = 用盖的（整个为单位，认不出也算盖了）；没有 = 它摆的那个 asset 自己的。 */
export function placementValue(override: { readonly [name: string]: Json } | undefined | null, own: Json | undefined): Json | undefined {
  return override && Object.prototype.hasOwnProperty.call(override, TRANSFORM) ? override[TRANSFORM] : own;
}

/** 一项部件和它摆的那个 asset 自己的 transform → 旋转（3×3 行优先）、缩放、平移。认不出 = 当没写：不动。 */
export function placementOf(override: { readonly [name: string]: Json } | undefined | null, own: Json | undefined, R: Float64Array, S: Float64Array, T: Float64Array): void {
  R.fill(0); R[0] = R[4] = R[8] = 1; S.fill(1); T.fill(0);
  const v = placementValue(override, own);
  const t = v === undefined ? null : parseTransform(v);
  if (!t) return;
  if (t.position) { T[0] = t.position[0]; T[1] = t.position[1]; T[2] = t.position[2]; }
  if (t.scale) { S[0] = t.scale[0]; S[1] = t.scale[1]; S[2] = t.scale[2]; }
  if (t.rotation) rotation3(t.rotation.axis[0], t.rotation.axis[1], t.rotation.axis[2], t.rotation.angle, R, 0);
}

/** 轴（不用是单位长）+ 角度（度）→ 3×3 旋转，行优先，写进 m[o..o+9]。 */
export function rotation3(a0: number, a1: number, a2: number, deg: number, m: Float64Array, o: number): void {
  const n = hypot(a0, a1, a2);
  const u0 = a0 / n, u1 = a1 / n, u2 = a2 / n;
  const th = (deg * Math.PI) / 180, c = cos(th), s = sin(th), q = 1 - c;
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
