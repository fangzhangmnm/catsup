// src/user-space/tools/parts-cloud.ts —— 这一层的几个直接部件里面的几何在世界里的点（量包围盒用）。
// created 2026-12-06 by Claude Opus 5.5（部件引擎工单第 7 刀：做成组件的默认摆放要量包围盒；从变换这一族工具 transform.ts 的 heldOf 里提出来，两处共用一份）。
// 读的是拾取和吸附那一份世界（ctx.world()：occurrence 的表），一个部件 = 路径以它开头的每一行的点，乘上那一行摆在世界里的矩阵。
// 没有几何的部件（空物体、空的网格）= 它的原点一个点。这一层走不通、部件这一刻没有行 = 不在交回的单子里。
import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import type { ToolCtx } from "./tool.ts";

const apply = (m: ArrayLike<number>, p: Pt3): Pt3 => ({ x: m[0] * p.x + m[1] * p.y + m[2] * p.z + m[3], y: m[4] * p.x + m[5] * p.y + m[6] * p.z + m[7], z: m[8] * p.x + m[9] * p.y + m[10] * p.z + m[11] });
const startsWith = (p: readonly string[], head: readonly string[]): boolean => p.length >= head.length && head.every((x, i) => x === p[i]);

/** 一个直接部件：guid、它摆在世界里的矩阵（3 × 4 行优先）、里面的点（世界；没有几何 = 它的原点）。 */
export interface PartCloud { readonly guid: string; readonly W: number[]; readonly points: readonly Pt3[] }

/** 这一层（ctx.layerPath）的这几个直接部件，照给的先后；摆在世界里的矩阵问不到的跳过。 */
export function partsCloud(ctx: ToolCtx, guids: readonly string[]): PartCloud[] {
  const parts: { guid: string; W: number[] }[] = [];
  for (const guid of guids) { const W = ctx.matrixAt([...ctx.layerPath, guid]); if (W) parts.push({ guid, W: Array.from(W) }); }
  if (!parts.length) return [];
  const w = ctx.world(), inside: Pt3[][] = parts.map(() => []), heads = parts.map((p) => [...ctx.layerPath, p.guid]);
  for (let k = 0; k < w.count; k++) {
    const path = w.path(k), j = heads.findIndex((h) => startsWith(path, h));
    if (j < 0) continue;
    const P = w.shape(k).points, m = w.matrix(k);
    for (let i = 0; i < P.count; i++) inside[j].push(apply(m, { x: P.position[3 * i], y: P.position[3 * i + 1], z: P.position[3 * i + 2] }));
  }
  return parts.map((p, j) => ({ guid: p.guid, W: p.W, points: inside[j].length ? inside[j] : [{ x: p.W[3], y: p.W[7], z: p.W[11] }] }));
}
