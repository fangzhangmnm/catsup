// src/freeform/ops/position-adjust/space-relax.ts —— 等距、松弛。照 LoopTools Space（space_calculate_t / space_calculate_verts）和
//   Relax（relax_calculate_knots / relax_calculate_t / relax_calculate_verts），输入都是给的边连成的串（get_connected_input 的 selected）。
// created 2026-12-02 by Claude Opus 5.5（UX 表第 47 件第一轮）。
// 和 LoopTools 不一样：input = "all"（顺带把平行的、没选的环也一起做）没搬，只做给的边；lock x/y/z 没搬。
import type { EditMesh, MeshView } from "../../kernel/edit-mesh.ts";
import { applyMoves, at, chainsOfEdges, evalSpline, len, scale, splines, sub, add, usableChain, type AdjustResult, type Moves } from "./shared.ts";

export type Interpolation = "cubic" | "linear";

/** 等距：每一串照弧长等分（闭合的首尾接上算一圈），点挪到过原来这些点的样条上对应的地方。 */
export function spaceEvenly(m: EditMesh, edges: readonly number[], o: { readonly interpolation: Interpolation; readonly influence: number }): AdjustResult {
  const moves: Moves = new Map(), pos = (p: number) => at(m, p);
  let skipped = 0;
  for (const c of chainsOfEdges(m, edges)) {
    if (!usableChain(m, c)) { skipped++; continue; }
    const loop = c.closed ? [...c.points, c.points[0]] : c.points;
    const tknots: number[] = [];
    let total = 0;
    loop.forEach((p, i) => { if (i) total += len(sub(pos(p), pos(loop[i - 1]))); tknots.push(total); });
    const step = total / (loop.length - 1), sp = splines(o.interpolation, pos, tknots, loop);
    loop.slice(0, -1).forEach((p, i) => moves.set(p, evalSpline(sp, i * step)));   // LoopTools 传 loop[0][:-1]：闭合的去掉接回来的那个首点；不闭合的最后一个点不动（它的参数正好是全长）
  }
  return { moved: applyMoves(m, moves, o.influence), skipped };
}

/** relax_calculate_knots：一串点隔一个当结点、隔一个当要挪的点，两种分法各做一遍（闭合的奇数串先在两头各补一个）。 */
function relaxKnots(loops: readonly { points: number[]; closed: boolean }[]): { knots: number[][]; points: number[][] } {
  const all_k: number[][] = [], all_p: number[][] = [];
  for (const { points: loop0, closed } of loops) {
    let loop = [...loop0];
    const knots: number[][] = [[], []], pts: number[][] = [[], []];
    const ext = closed ? (loop.length % 2 === 1 ? [false, true, 0, 1, 0, 1] : [true, false, 0, 1, 1, 2]) : [false, false, 0, 1, 1, 2];
    for (let j = 0; j < 2; j++) {
      if (ext[j]) loop = [loop[loop.length - 1], ...loop, loop[0]];
      for (let i = ext[2 + 2 * j] as number; i < loop.length; i += 2) knots[j].push(loop[i]);
      for (let i = ext[3 + 2 * j] as number; i < loop.length; i += 2) {
        if (loop[i] === loop[loop.length - 1] && !closed) continue;
        if (!pts[j].length) pts[j].push(loop[i]);
        else if (loop[i] !== pts[j][0]) pts[j].push(loop[i]);
      }
      if (closed && knots[j][0] !== knots[j][knots[j].length - 1]) knots[j].push(knots[j][0]);
    }
    if (!pts[1].length) { knots.pop(); pts.pop(); }
    all_k.push(...knots); all_p.push(...pts);
  }
  return { knots: all_k, points: all_p };
}
/** relax_calculate_t：结点、点交替排，按弧长算参数；regular = 点的参数取两侧结点的正中。 */
function relaxT(m: MeshView, knots: readonly number[], points: readonly number[], regular: boolean): { tk: number[]; tp: number[] } {
  const amount = knots.length + points.length, mix: [boolean, number][] = [];
  for (let j = 0; j < amount; j++) {
    if (j % 2 === 0) mix.push([true, knots[Math.round(j / 2)]]);   // Python round 是银行家舍入；j 是偶数，j / 2 是整数，一样
    else if (j === amount - 1) mix.push([true, knots[knots.length - 1]]);
    else mix.push([false, points[Math.floor(j / 2)]]);
  }
  let total = 0, prev: number[] | null = null;
  const tk: number[] = [], tp: number[] = [];
  for (const [isKnot, v] of mix) {
    const loc = at(m, v);
    if (prev) total += len(sub(loc, prev));
    (isKnot ? tk : tp).push(total);
    prev = loc;
  }
  if (regular) return { tk, tp: points.map((_, p) => (tk[p] + tk[p + 1]) / 2) };
  return { tk, tp };
}

/** 松弛：每一遍把隔一个的点挪到「过两侧结点的样条上对应的地方」和原来位置的正中，两种分法交替；做 iterations 遍。 */
export function relax(m: EditMesh, edges: readonly number[], o: { readonly interpolation: Interpolation; readonly iterations: number; readonly regular: boolean }): AdjustResult {
  const loops = chainsOfEdges(m, edges), ok = loops.filter((c) => usableChain(m, c));
  const { knots, points } = relaxKnots(ok);
  let moved = 0;
  for (let it = 0; it < o.iterations; it++) {
    const pos = (p: number) => at(m, p), moves: Moves = new Map();
    // LoopTools 先把所有串的样条都算好（用这一遍开头的位置），再一起算新位置、一起挪
    const ts = knots.map((k, i) => relaxT(m, k, points[i], o.regular)), sps = knots.map((k, i) => splines(o.interpolation, pos, ts[i].tk, k));
    knots.forEach((_, i) => {
      points[i].forEach((p, pi) => {
        const to = evalSpline(sps[i], ts[i].tp[pi]);
        moves.set(p, scale(add(pos(p), to), 0.5));   // relax_calculate_verts：(原来的 + 样条上的) / 2；同一个点出现在两种分法里时后一种的盖掉前一种（字典照先后写）
      });
    });
    moved = Math.max(moved, applyMoves(m, moves));   // 交代挪了几个点：取写得最多的那一遍
  }
  return { moved, skipped: loops.length - ok.length };
}
