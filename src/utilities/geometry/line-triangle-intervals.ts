// 将投到平面上的三角形覆盖裁到一条直线，输出有序的闭区间。
// GPT-6.2 Sol（Codex，型号由用户在本次会话确认）· 2026-12-21
import { hypot } from "../exact-math/index.ts";
import type { Pt } from "../exact-math/vec3.ts";

export type LineInterval = [number, number];

/** p(t) = t * dir。三角形坐标相对于直线原点，减少平移带来的舍入误差。
 *  projectionNoise = 叫的人算这些坐标时带进来的绝对误差（和坐标同单位）：离直线这么近算在直线上。没有默认值，叫的人照自己的坐标给。 */
export function lineTriangleIntervals(dir: Pt, triangles: Iterable<readonly [Pt, Pt, Pt]>, projectionNoise: number): LineInterval[] {
  const len = hypot(dir.x, dir.y);
  if (!len) return [];
  const dx = dir.x / len, dy = dir.y / len, intervals: LineInterval[] = [];
  for (const [a, b, c] of triangles) {
    const ux = b.x - a.x, uy = b.y - a.y, vx = c.x - a.x, vy = c.y - a.y;
    const area = ux * vy - uy * vx;
    if (Math.abs(area) <= 8 * Number.EPSILON * (Math.abs(ux * vy) + Math.abs(uy * vx))) continue;
    const line = [a, b, c].map((p) => {
      const y = dx * p.y - dy * p.x;
      const error = projectionNoise + 8 * Number.EPSILON * (Math.abs(dx * p.y) + Math.abs(dy * p.x));
      return { x: (dx * p.x + dy * p.y) / len, y: Math.abs(y) <= error ? 0 : y };
    });
    let low = Infinity, high = -Infinity;
    for (let i = 0, j = 2; i < 3; j = i++) {
      const a = line[j], b = line[i];
      if (a.y === 0) { low = Math.min(low, a.x); high = Math.max(high, a.x); }
      if (a.y * b.y < 0) {
        const t = a.x + (b.x - a.x) * (a.y / (a.y - b.y));
        low = Math.min(low, t); high = Math.max(high, t);
      }
    }
    if (low < high) intervals.push([low, high]);
  }
  intervals.sort((a, b) => a[0] - b[0]);
  const merged: LineInterval[] = [];
  for (const range of intervals) {
    const prev = merged.at(-1);
    const gap = prev ? projectionNoise / len + 8 * Number.EPSILON * Math.max(1, Math.abs(prev[1]), Math.abs(range[0])) : 0;
    if (prev && range[0] - prev[1] <= gap) prev[1] = Math.max(prev[1], range[1]);
    else merged.push(range);
  }
  return merged;
}
