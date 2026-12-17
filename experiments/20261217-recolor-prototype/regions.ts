// experiments/20261217-recolor-prototype/regions.ts —— 照人画的几笔把一张压平的画分成几样东西：标记往外长，遇到描线停。created 2026-12-17 by Claude Opus 5.5（绘制工单第 77 刀，拆图）
// 颜色一样的两样东西（白头发、白皮肤、白外套）只能靠中间那条线和人说的「这里是什么」分开，所以这里不照颜色归类；块里面的亮暗几档是另一步。
import { lab } from "./palette.ts";
/** 一笔：哪一样东西、折线的点 [x, y, x, y, …]；一个点 = 点一下。 */
export interface Stroke { readonly part: number; readonly pts: readonly number[] }
/** line = 穿过描线有多贵；step = 穿过颜色跳变有多贵；near = 贴着描线走有多贵（封小缺口）；walk = 走一格的底价；
 *  unlike = 走进「不像这样东西自己那几笔压着的颜色」的地方有多贵（0 = 不看颜色）。一样东西的亮部和暗部可以是差得很远的两种颜色，各画一笔就都算它的。 */
export interface GrowParams { line: number; step: number; near: number; walk: number; unlike: number }
export const GROW_DEFAULTS: GrowParams = { line: 60, step: 12, near: 0.25, walk: 0.02, unlike: 3 };

/** 描线的强弱：这一格比它两侧都暗多少（四个方向、隔 1 到 3 格，取最大）。阴影的边只有一侧亮，所以是 0。 */
export function lineStrength(L: Float32Array, w: number, h: number): Float32Array {
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0;
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]] as const) for (let r = 1; r <= 3; r++) {
      const ax = x - dx * r, ay = y - dy * r, bx = x + dx * r, by = y + dy * r; if (ax < 0 || bx >= w || Math.min(ay, by) < 0 || Math.max(ay, by) >= h) continue;
      m = Math.max(m, Math.min(L[ay * w + ax]!, L[by * w + bx]!) - L[y * w + x]!); }
    out[y * w + x] = m; }
  return out;
}

/** part = 每个 texel 归哪一样；margin = 第二近的那一样比它贵多少（0 = 两可），给人看哪里认不准。 */
export function growParts(px: Uint8ClampedArray, w: number, h: number, strokes: readonly Stroke[], q: GrowParams = GROW_DEFAULTS): { part: Int8Array; margin: Float32Array } {
  const n = w * h, L = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n);
  for (let i = 0; i < n; i++) { const c = lab(px[i * 4]!, px[i * 4 + 1]!, px[i * 4 + 2]!); L[i] = c[0]; A[i] = c[1]; B[i] = c[2]; }
  const line = lineStrength(L, w, h), enter = new Float32Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let around = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h) around = Math.max(around, line[Y * w + X]!); } enter[y * w + x] = q.walk + q.line * line[y * w + x]! ** 1.5 + q.near * around; }
  // 每个 texel 记最近的两样（不同的东西）各多远：一次 Dijkstra，每格最多定两次
  const d1 = new Float32Array(n).fill(Infinity), d2 = new Float32Array(n).fill(Infinity), p1 = new Int8Array(n).fill(-1), p2 = new Int8Array(n).fill(-1);
  // 每一笔压着的格；每样东西自己的颜色（相近的只留一个）
  const under = strokes.map((s) => { const at: number[] = []; for (let k = 0; k < Math.max(2, s.pts.length - 2); k += 2) { const x0 = s.pts[k]!, y0 = s.pts[k + 1]!, x1 = s.pts[k + 2] ?? x0, y1 = s.pts[k + 3] ?? y0, m = Math.max(1, Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let t = 0; t <= m; t++) at.push(Math.round(y0 + (y1 - y0) * t / m) * w + Math.round(x0 + (x1 - x0) * t / m)); } return at; });
  const own: number[][] = [], odd = new Map<number, Float32Array>(), gap = (i: number, j: number) => Math.hypot(L[i]! - L[j]!, A[i]! - A[j]!, B[i]! - B[j]!);
  strokes.forEach((s, k) => { const mine = (own[s.part] ??= []); for (const i of under[k]!) if (line[i]! < 0.03 && !mine.some((j) => gap(i, j) < 0.02)) mine.push(i); });
  const unlike = (p: number, i: number) => { const mine = own[p]!; if (!q.unlike || !mine.length) return 0; let t = odd.get(p); if (!t) odd.set(p, t = new Float32Array(n).fill(-1)); if (t[i]! < 0) { let m = 1; for (const j of mine) m = Math.min(m, gap(i, j)); t[i] = q.unlike * Math.max(0, m - 0.02); } return t[i]!; };
  const hd: number[] = [], hi: number[] = [], hp: number[] = [];
  const swap = (a: number, b: number) => { for (const H of [hd, hi, hp]) { const t = H[a]!; H[a] = H[b]!; H[b] = t; } };
  const push = (d: number, i: number, p: number) => { let k = hd.push(d) - 1; hi.push(i); hp.push(p); while (k) { const u = (k - 1) >> 1; if (hd[u]! <= hd[k]!) break; swap(u, k); k = u; } };
  const pop = () => { const r = [hd[0]!, hi[0]!, hp[0]!] as const; swap(0, hd.length - 1); hd.pop(); hi.pop(); hp.pop(); for (let k = 0; ;) { let c = 2 * k + 1; if (c >= hd.length) break; if (c + 1 < hd.length && hd[c + 1]! < hd[c]!) c++; if (hd[k]! <= hd[c]!) break; swap(k, c); k = c; } return r; };
  const offer = (dd: number, i: number, p: number) => { const d = Math.fround(dd); if (p === p1[i]) { if (d < d1[i]!) { d1[i] = d; push(d, i, p); } } else if (d < d1[i]!) { d2[i] = d1[i]!; p2[i] = p1[i]!; d1[i] = d; p1[i] = p; push(d, i, p); } else if (d < d2[i]!) { d2[i] = d; p2[i] = p; push(d, i, p); } };
  strokes.forEach((s, k) => { for (const i of under[k]!) offer(0, i, s.part); });
  while (hd.length) { const [d, i, p] = pop(); if (!(p === p1[i] && d === d1[i] || p === p2[i] && d === d2[i])) continue; const x = i % w;
    for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n) offer(d + enter[j]! + unlike(p, j) + q.step * Math.hypot(L[i]! - L[j]!, A[i]! - A[j]!, B[i]! - B[j]!) ** 1.5, j, p); }
  const margin = new Float32Array(n); for (let i = 0; i < n; i++) margin[i] = d2[i]! - d1[i]!;
  return { part: p1, margin };
}
