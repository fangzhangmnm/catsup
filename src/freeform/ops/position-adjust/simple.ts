// src/freeform/ops/position-adjust/simple.ts —— 变成球、光滑点、随机：三条一个点一个点各算各的，照 Blender 源码搬。
// created 2026-12-02 by Claude Opus 5.5（UX 表第 47 件第一轮）。
//   变成球 = transform_mode_tosphere.cc（半径 = 各点到中心的平均距离；每个点沿着从中心出来的方向，长度从原来的往平均半径插 factor）。
//            Blender 的中心是变换的轴心（默认 Median Point = 重心），这里 center 没给 = 重心、给了 = 那一点。
//   光滑点 = bmo_smooth_vert_exec（每个点挪到它所有邻点〔经任何边连着的，不只是给的〕的平均位置，按 factor 插；先全算再一起写；repeat 次）。
//            Blender 的镜像修改器裁剪那一支（clip_dist）没搬：新程序没有修改器。
//   随机   = object_random.cc 的 object_rand_transverts（每个点沿一个随机方向挪 offset × t，t = max(0, uniform + (1 − uniform) × 随机数)；
//            normal > 0 时随机方向往点法向〔反过来的也算〕球面插值）。随机数发生器不是 Blender 的（同一个 seed 出的数和 Blender 不一样），
//            同一个 seed、同一组点永远出同样的结果（马后炮改别的参数时形状不乱跳）。
import type { EditMesh } from "../../kernel/edit-mesh.ts";
import { acos, cos, sin } from "../../../utilities/exact-math/index.ts";
import { applyMoves, at, centroid, dot, len, lerp, pointNormal, scale, sub, add, unit, type AdjustResult, type Moves, type V3 } from "./shared.ts";

export function toSphere(m: EditMesh, points: readonly number[], o: { readonly factor: number; readonly center?: V3 }): AdjustResult {
  const c = o.center ?? centroid(m, points);
  let radius = 0;
  for (const p of points) radius += len(sub(at(m, p), c));
  radius /= Math.max(1, points.length);
  const moves: Moves = new Map();
  for (const p of points) {
    const v = sub(at(m, p), c), r = len(v);
    if (r === 0) continue;   // Blender normalize_v3 交回 0、点留在中心
    moves.set(p, add(c, scale(v, (r * (1 - o.factor) + radius * o.factor) / r)));
  }
  return { moved: applyMoves(m, moves), skipped: 0 };
}

export function smoothPoints(m: EditMesh, points: readonly number[], o: { readonly factor: number; readonly repeat: number; readonly axes: readonly [boolean, boolean, boolean] }): AdjustResult {
  let moved = 0;
  for (let i = 0; i < o.repeat; i++) {
    const moves: Moves = new Map();
    for (const p of points) {
      const es = m.edgesOfPoint(p);
      if (!es.length) continue;
      const s: V3 = [0, 0, 0];
      for (const e of es) { const [a, b] = m.edgePoints(e), q = m.pointAt(a === p ? b : a); s[0] += q[0]; s[1] += q[1]; s[2] += q[2]; }
      const here = at(m, p), to = lerp(here, scale(s, 1 / es.length), o.factor);
      moves.set(p, [o.axes[0] ? to[0] : here[0], o.axes[1] ? to[1] : here[1], o.axes[2] ? to[2] : here[2]]);
    }
    moved = Math.max(moved, applyMoves(m, moves));
  }
  return { moved, skipped: 0 };
}

/** 照 seed 出数（xorshift32，种子先过一遍 splitmix 打散）。只给随机用。 */
function rng(seed: number): () => number {
  let z = (seed >>> 0) + 0x9e3779b9;
  z = Math.imul(z ^ (z >>> 16), 0x85ebca6b); z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35); z ^= z >>> 16;
  let h = z || 1;
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return (h >>> 0) / 4294967296; };
}
/** 球面上均匀的一个单位向量（Blender get_unit_float3 的同一种做法：z 均匀、绕一圈的角均匀）。 */
function unitVector(r: () => number): V3 {
  const z = 2 * r() - 1, t = 2 * Math.PI * r(), s = Math.sqrt(Math.max(0, 1 - z * z));
  return [s * cos(t), s * sin(t), z];
}
/** Blender interp_v3_v3v3_slerp_safe：两个单位向量之间按角度插。 */
function slerp(a: V3, b: V3, t: number): V3 {
  const c = Math.max(-1, Math.min(1, dot(a, b)));
  if (c > 1 - 1e-7) return unit(lerp(a, b, t));
  const w = acos(c), s = sin(w);
  if (s < 1e-9) return unit(lerp(a, b, t));   // 正好反向：Blender 的 safe 版另找一根垂直的轴；这里点法向已经按点积挑了同侧，走不到
  return add(scale(a, sin((1 - t) * w) / s), scale(b, sin(t * w) / s));
}

export function randomize(m: EditMesh, points: readonly number[], o: { readonly offset: number; readonly uniform: number; readonly normal: number; readonly seed: number }): AdjustResult {
  const r = rng(o.seed), moves: Moves = new Map();
  for (const p of points) {   // 点照行号从小到大（命令那一层排好）：同一组点同一个 seed = 同一个结果
    const t = Math.max(0, o.uniform + (1 - o.uniform) * r());
    let v = unitVector(r);
    if (o.normal !== 0) {
      const n = pointNormal(m, p);
      if (len(n) > 0) v = slerp(v, dot(v, n) < 0 ? scale(n, -1) : n, o.normal);
    }
    moves.set(p, add(at(m, p), scale(v, o.offset * t)));
  }
  return { moved: applyMoves(m, moves), skipped: 0 };
}
