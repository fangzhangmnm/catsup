// src/freeform/ops/position-adjust/curve.ts —— 曲线。照 LoopTools Curve（curve_get_input / curve_vertex_loops / curve_perpendicular_loops /
//   curve_cut_boundaries / curve_calculate_knots / curve_project_knots / curve_calculate_t / curve_calculate_vertices）。
// created 2026-12-02 by Claude Opus 5.5（UX 表第 47 件第一轮）。
// 做的事：穿过每个给的点顺着网格走环（碰到不是三条或四条边的点就停），环上给的点当结点、过结点拉一条样条，环上没给的点挪到样条上。
//   给的点占满了一整个环 = 改沿和它垂直的那些环走（LoopTools 的「整圈选中就找垂直的环」）。
// 和 LoopTools 不一样：
//   ① LoopTools 把行号 0 当成「没有」（Python 里 0 是假），行号 0 的点在投结点那一步被当成找不到邻点；这里不这样。
//   ② 藏起来的东西 LoopTools 不走；新程序的位置调整不认识「藏」（由交过来的人筛），整个网格都走。
//   ③ lock x/y/z 没搬。
// Python 的写法里有几处会让结果跟着「列表在走的时候被删了一项」走，照搬（标了「照搬」）。
import type { EditMesh, MeshView } from "../../kernel/edit-mesh.ts";
import { acos } from "../../../utilities/exact-math/index.ts";
import { applyMoves, at, dot, evalSpline, len, pointNormal, splines, sub, add, scale, usableChain, type AdjustResult, type Moves, type V3 } from "./shared.ts";

type Loop = { points: number[]; closed: boolean };
const key = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`);
const pyIndex = <T>(xs: readonly T[], i: number): T => xs[i < 0 ? i + xs.length : i];

interface Topo { vertEdges: Map<number, string[]>; edgeFaces: Map<string, number[]>; ends: Map<string, [number, number]> }
/** LoopTools 的 dict_vert_edges / dict_edge_faces，只建要走到的那一片（顺着点问 MeshView，问过的记住）。 */
function topo(m: MeshView): Topo & { edgesOf(p: number): string[]; facesOf(k: string): number[] } {
  const vertEdges = new Map<number, string[]>(), edgeFaces = new Map<string, number[]>(), ends = new Map<string, [number, number]>();
  return {
    vertEdges, edgeFaces, ends,
    edgesOf(p) {
      let l = vertEdges.get(p);
      if (!l) {
        l = [...m.edgesOfPoint(p)].sort((a, b) => a - b).map((e) => { const [a, b] = m.edgePoints(e), k = key(a, b); ends.set(k, a < b ? [a, b] : [b, a]); return k; });
        vertEdges.set(p, l);
      }
      return l;
    },
    facesOf(k) {
      let l = edgeFaces.get(k);
      if (!l) { const [a, b] = ends.get(k)!; l = [...m.facesOnPair(a, b)].sort((x, y) => x - y); edgeFaces.set(k, l); }
      return l;
    },
  };
}

/** curve_vertex_loops：穿过这个点、顺着每条边两头走的环。 */
function vertexLoops(t: ReturnType<typeof topo>, start: number): Loop[] {
  const used: string[] = [], loops: Loop[] = [];
  for (const edge of t.edgesOf(start)) {
    if (used.includes(edge)) continue;
    let loop: number[] = [], closed = false;
    for (const v of t.ends.get(edge)!) {
      let active = t.facesOf(edge), nv = v, growing = true;
      while (growing) {
        growing = false;
        const ne = t.edgesOf(nv);
        loop.push(nv);
        if (loop.length > 1) used.push(key(loop[loop.length - 1], loop[loop.length - 2]));
        if (ne.length < 3 || ne.length > 4) break;   // 极点
        for (const e of ne) {
          if (used.includes(e)) continue;
          if (t.facesOf(e).some((f) => active.includes(f))) continue;
          active = t.facesOf(e);
          const [a, b] = t.ends.get(e)!;
          nv = a !== nv ? a : b;
          if (nv === loop[0]) closed = true; else growing = true;
          break;
        }
      }
      if (closed) break;
      loop = loop.reverse();
    }
    loops.push({ points: loop, closed });
  }
  return loops;
}

/** curve_perpendicular_loops：整圈选中的环上每个点、和它垂直的那些环，修成一样长、同一个方向。 */
function perpendicularLoops(t: ReturnType<typeof topo>, start: readonly number[], sel: ReadonlySet<number>): Loop[] {
  const perp: { points: number[]; closed: boolean; at: number }[] = [];
  for (const sv of start) for (const l of vertexLoops(t, sv)) {
    if (l.points.every((v) => sel.has(v))) continue;
    perp.push({ points: l.points, closed: l.closed, at: l.points.indexOf(sv) });
  }
  const open = perp.map((l, i) => [l.points.length, i] as [number, number]).filter((_, i) => !perp[i].closed);
  if (!open.length) return perp.map((l) => ({ points: l.points, closed: l.closed }));
  const shortest = open.reduce((a, b) => (b[0] < a[0] || (b[0] === a[0] && b[1] < a[1]) ? b : a));
  const sStart = perp[shortest[1]].at, before = sStart, after = shortest[0] - sStart - 1, biggerBefore = before > after;
  return perp.map((l) => {
    let pts = [...l.points], a = l.at;
    if (biggerBefore ? a < pts.length / 2 : a > pts.length / 2) { pts.reverse(); a = pts.length - a - 1; }
    if (l.closed) {
      const shift = sStart - a;
      if (a + shift > 0 && a + shift < pts.length) { const r = (((-shift) % pts.length) + pts.length) % pts.length; pts = [...pts.slice(r), ...pts.slice(0, r)]; }   // Python loop[-shift:] + loop[:-shift]（|shift| < 长度时就是转 −shift 格）
      a += shift;
      if (a < 0) a += pts.length; else if (a > pts.length - 1) a -= pts.length;
    }
    return { points: pts.slice(Math.max(0, a - before), Math.min(pts.length, a + after + 1)), closed: false };
  });
}

/** curve_cut_boundaries：每个环只留第一个给的点到最后一个给的点那一段（闭合的：那一段短过半圈才留，留下的不闭合）。 */
function cutBoundaries(loops: readonly Loop[], sel: ReadonlySet<number>): Loop[] {
  const out: Loop[] = [];
  for (const { points: loop, closed } of loops) {
    const first = loop.findIndex((v) => sel.has(v)), lastFromEnd = [...loop].reverse().findIndex((v) => sel.has(v));
    if (first < 0) continue;
    const seg = lastFromEnd === 0 ? loop.slice(first) : loop.slice(first, loop.length - lastFromEnd);
    if (closed) { if (seg.length < loop.length / 2) out.push({ points: seg, closed: false }); continue; }
    out.push({ points: seg, closed });
  }
  return out;
}

function curveInput(m: MeshView, sel: readonly number[], boundaries: boolean): Loop[] {
  const t = topo(m), selSet = new Set(sel), unsorted = [...sel], correct: Loop[] = [];
  while (unsorted.length) {
    const loops = vertexLoops(t, unsorted[0]);
    unsorted.shift();
    let perp: number[] | null = null;
    // 照搬：Python 在 for 里 pop 掉一项，下一项会被跳过
    for (let i = 0; i < loops.length; i++) {
      const l = loops[i], n = l.points.filter((v) => selSet.has(v)).length;
      if (n < 2) { loops.splice(i, 1); continue; }   // （Python 的 i 不回退：下一个被跳过，所以这里也不 i--）
      if (n === l.points.length) { perp = l.points; break; }
    }
    if (perp) {
      for (const v of perp) { const k = unsorted.indexOf(v); if (k >= 0) unsorted.splice(k, 1); }
      correct.push(...perpendicularLoops(t, perp, selSet));
    } else correct.push(...loops.map((l) => ({ points: l.points, closed: l.closed })));
  }
  return boundaries ? cutBoundaries(correct, selSet) : correct;
}

/** curve_calculate_knots：环上给的点当结点；闭合的环上结点之间空太多（超过半圈）就把样条在那里断开、补两个结点。 */
function calculateKnots(loop: Loop, sel: ReadonlySet<number>): { knots: number[]; points: number[] } {
  const L = loop.points;
  let knots = L.filter((v) => sel.has(v)), points = [...L];
  if (loop.closed) {
    const offset = Math.trunc(L.length / 4), kpos = knots.map((k) => L.indexOf(k)), kdif: number[] = [];
    for (let i = 0; i + 1 < kpos.length; i++) kdif.push(kpos[i + 1] - kpos[i]);
    kdif.push(L.length - kpos[kpos.length - 1] + kpos[0]);
    const kadd: number[] = [];
    for (const k of kdif) if (k > 2 * offset) kadd.push(kdif.indexOf(k));   // 照搬：index() 取第一个一样大的
    const kins: [number, number][] = [];
    let krot: number | false = false;
    for (const k of kadd) {
      let kp = L.indexOf(knots[k]) + offset;
      if (kp > L.length - 1) kp -= L.length;
      kins.push([knots[k], L[kp]]);
      let kp2 = k + 1;
      if (kp2 > knots.length - 1) kp2 -= knots.length;
      kp2 = L.indexOf(knots[kp2]) - offset;
      if (kp2 < 0) kp2 += L.length;
      kins.push([L[kp], L[kp2]]);
      krot = L[kp2];
    }
    for (const [after, ins] of kins) knots.splice(knots.indexOf(after) + 1, 0, ins);
    if (krot === false) {
      knots.push(knots[0]);
      points = [...L.slice(L.indexOf(knots[0])), ...L.slice(0, L.indexOf(knots[0]) + 1)];
    } else {
      const r = knots.indexOf(krot);
      knots = [...knots.slice(r), ...knots.slice(0, r)];
      const i0 = L.indexOf(knots[0]), i1 = L.indexOf(knots[knots.length - 1]);
      points = i0 > i1 ? [...L.slice(i0), ...L.slice(0, i1 + 1)] : L.slice(i0, i1 + 1);
    }
  } else {
    if (!knots.includes(L[0])) knots.unshift(L[0]);
    if (!knots.includes(L[L.length - 1])) knots.push(L[L.length - 1]);
  }
  return { knots, points };
}

/** curve_project_knots：给的结点投到它两侧最近的不是结点的点连成的线上（不闭合的首尾不投）。 */
function projectKnots(m: MeshView, sel: ReadonlySet<number>, knots: readonly number[], points: readonly number[], closed: boolean): V3[] {
  const out: V3[] = closed ? [] : [at(m, knots[0])];
  const body = closed ? knots : knots.slice(1, -1);
  for (const k of body) {
    if (!sel.has(k)) { out.push(at(m, k)); continue; }
    const pi = points.indexOf(k);
    let left: number | undefined, right: number | undefined;
    for (let i = pi - 1; i > -points.length; i--) { const v = pyIndex(points, i); if (!knots.includes(v)) { left = v; break; } }
    for (let i = pi + 1; i < 2 * points.length; i++) { const v = points[i > points.length - 1 ? i - points.length : i]; if (!knots.includes(v)) { right = v; break; } }
    if (left !== undefined && right !== undefined && left !== right) {
      const A = at(m, left), d = sub(at(m, right), A), w = sub(at(m, k), A), dd = dot(d, d);
      out.push(dd > 0 ? add(A, scale(d, dot(w, d) / dd)) : at(m, k));
    } else out.push(at(m, k));
  }
  if (!closed) out.push(at(m, knots[knots.length - 1]));
  return out;
}

function calculateT(m: MeshView, knots: readonly number[], points: readonly number[], pknots: readonly V3[], regular: boolean, closed: boolean): { tk: number[]; tp: number[] } {
  const tp: number[] = [];
  let total = 0, prev: V3 | null = null;
  for (const p of points) {
    const ki = knots.indexOf(p), loc = ki >= 0 ? pknots[ki] : at(m, p);
    if (prev) total += len(sub(loc, prev));
    tp.push(total); prev = loc;
  }
  const tk: number[] = [];
  for (const p of points) if (knots.includes(p)) tk.push(tp[points.indexOf(p)]);
  if (closed) tk[tk.length - 1] = tp[tp.length - 1];
  if (regular) {
    const avg = tp[tp.length - 1] / (tp.length - 1);
    for (let i = 1; i < tp.length - 1; i++) tp[i] = i * avg;
    for (let i = 0; i < knots.length; i++) tk[i] = tp[points.indexOf(knots[i])];
    if (closed) tk[tk.length - 1] = tp[tp.length - 1];
  }
  return { tk, tp };
}

export interface CurveOptions {
  readonly interpolation: "cubic" | "linear";
  readonly regular: boolean;
  readonly boundaries: boolean;
  /** none = 都挪；extrude = 只许往点法向那一侧挪（只鼓出来）；indent = 只许往里挪。 */
  readonly restriction: "none" | "extrude" | "indent";
  readonly influence: number;
}

export function curve(m: EditMesh, points: readonly number[], o: CurveOptions): AdjustResult {
  const sel = new Set(points), loops = curveInput(m, points, o.boundaries), moves: Moves = new Map();
  let skipped = 0;
  for (const loop of loops) {
    if (!usableChain(m, loop)) { skipped++; continue; }
    const { knots, points: pts } = calculateKnots(loop, sel);
    const pk = projectKnots(m, sel, knots, pts, loop.closed);
    const { tk, tp } = calculateT(m, knots, pts, pk, o.regular, loop.closed);
    const sp = splines(o.interpolation, (p) => at(m, p), tk, knots);
    if (!sp.segs.length) { skipped++; continue; }
    const fresh = new Map<number, V3>();
    for (const p of pts) if (!knots.includes(p)) fresh.set(p, evalSpline(sp, tp[pts.indexOf(p)]));
    if (o.restriction === "none") { for (const [p, v] of fresh) moves.set(p, v); continue; }
    for (const p of pts) {
      const nw = fresh.get(p);
      if (!nw) { moves.set(p, at(m, p)); continue; }
      const d = sub(nw, at(m, p));
      if (len(d) < 1e-6) { moves.set(p, nw); continue; }
      const n = pointNormal(m, p), c = len(n) > 0 ? dot(d, n) / (len(d) * len(n)) : 0, ang = acos(Math.max(-1, Math.min(1, c)));
      if (o.restriction === "extrude" ? ang < Math.PI / 2 + 1e-6 : ang > Math.PI / 2 - 1e-6) moves.set(p, nw);
    }
  }
  return { moved: applyMoves(m, moves, o.influence), skipped };
}
