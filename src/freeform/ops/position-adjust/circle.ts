// src/freeform/ops/position-adjust/circle.ts —— 成圆（投到圆）。照 LoopTools Circle（circle_get_input / circle_check_loops / calculate_plane /
//   circle_shift_loop / circle_3d_to_2d / circle_calculate_best_fit / circle_calculate_min_fit / circle_project_regular / circle_project_non_regular /
//   circle_influence_locs / circle_flatten_singles）。
// created 2026-12-02 by Claude Opus 5.5（UX 表第 47 件第一轮）。
// 和 LoopTools 不一样：
//   ① 圆心 = 拟合出来的圆心。LoopTools 拟合出圆心 (x0, y0) 之后没有用它，圆总是摆在这一串点的重心上（circle_project_* 里没加回 x0、y0），
//      点只选了一段弧时圆会偏；这里照拟合的圆心摆。圆心正好就是重心的时候（整圈、点分布均匀）两边一样。
//   ② 平面的法向照 shared.ts 的 bestFitPlane（特征分解）。
//   ③ flatten = false（投到原来的网格上）没搬：只做平的圆。
//   ④ 平面上的两根轴取单位长（LoopTools 的 p、q 不是单位长，半径按 |p| 换算；结果一样）。
import type { EditMesh, MeshView } from "../../kernel/edit-mesh.ts";
import { acos, atan2, cos, hypot, sin } from "../../../utilities/exact-math/index.ts";
import { applyMoves, at, bestFitPlane, chainsOfEdges, cross, dot, len, scale, sub, add, unit, type AdjustResult, type Chain, type Moves, type V3 } from "./shared.ts";

export interface CircleOptions {
  readonly fit: "best" | "inside";
  /** 米；没给 = 拟合出来的半径。 */
  readonly radius?: number;
  readonly regular: boolean;
  /** 弧度，整个圆转多少。 */
  readonly angle: number;
  readonly influence: number;
}

const edgeKey = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`);
/** 一张面的一圈边（照点对）。 */
const faceEdgeKeys = (m: MeshView, f: number): [number, number][] => { const r = m.ringPoints(f); return r.map((p, i) => [p, r[(i + 1) % r.length]] as [number, number]); };

/** LoopTools circle_get_input：给了面 = 面里面的边（两张给的面共用的）不算；只点了点、没连着给的边的点 = 单点，
 *  单点所在的一张没给的面上、不碰这个点的那几条边也拿来连环（选一个点 = 它外面那一圈成圆），单点压到它那一圈的平面上。 */
function circleInput(m: MeshView, points: readonly number[], edges: readonly number[], faces: readonly number[]): { chains: Chain[]; singles: number[][] } {
  const given = new Set(faces), count = new Map<string, number>();
  for (const f of faces) for (const [a, b] of faceEdgeKeys(m, f)) { const k = edgeKey(a, b); count.set(k, (count.get(k) ?? 0) + 1); }
  const pairs: [number, number][] = [];
  for (const e of edges) { const [a, b] = m.edgePoints(e); if ((count.get(edgeKey(a, b)) ?? 1) === 1) pairs.push([a, b]); }
  const onEdge = new Set<number>();
  for (const e of edges) { const [a, b] = m.edgePoints(e); onEdge.add(a); onEdge.add(b); }
  const singles = points.filter((p) => !onEdge.has(p)), singleSet = new Set(singles);
  const toSingle = new Map<number, number[]>();
  if (singles.length) {
    // LoopTools 按面的先后扫没给的面；一张面上碰到第一个单点就收它这一圈、换下一张面
    const seenFaces = new Set<number>(), around: number[] = [];
    for (const s of singles) for (const f of m.facesOfPoint(s)) if (!given.has(f) && !seenFaces.has(f)) { seenFaces.add(f); around.push(f); }
    around.sort((a, b) => a - b);
    for (const f of around) {
      const ring = m.ringPoints(f), v = ring.find((p) => singleSet.has(p));
      if (v === undefined) continue;
      for (const [a, b] of faceEdgeKeys(m, f)) {
        if (a === v || b === v) continue;
        pairs.push([a, b]);
        for (const x of [a, b] as number[]) { const l: number[] = toSingle.get(x) ?? []; if (!l.includes(v)) l.push(v); toSingle.set(x, l); }
      }
    }
  }
  const chains = chainsOfPairs(pairs);
  const singlesOf = chains.map((c) => { const out: number[] = []; for (const p of c.points) for (const s of toSingle.get(p) ?? []) if (!out.includes(s)) out.push(s); return out; });
  return { chains, singles: singlesOf };
}
/** 点对（可能有重复：两张面共用的那条边会被收两次，和 LoopTools 一样不去重）连成串：借 chainsOfEdges 的同一种走法。 */
function chainsOfPairs(pairs: readonly (readonly [number, number])[]): Chain[] {
  const view = { edgePoints: (i: number) => pairs[i] } as unknown as MeshView;
  return chainsOfEdges(view, pairs.map((_, i) => i));
}

/** LoopTools circle_check_loops：至少三个点、不全在一条直线上（相邻两段的夹角都在 1e-6 弧度以内 = 一条线）。 */
function notCollinear(m: MeshView, loop: readonly number[]): boolean {
  if (loop.length < 3) return false;
  let l0 = at(m, loop[0]), l1 = at(m, loop[1]);
  for (const v of loop.slice(2)) {
    const ln = at(m, v);
    const same = (a: V3, b: V3) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
    if (same(l0, l1) || same(l1, ln)) { l0 = l1; l1 = ln; continue; }
    const d1 = sub(l1, l0), d2 = sub(ln, l1), c = dot(d1, d2) / (len(d1) * len(d2)), ang = acos(Math.max(-1, Math.min(1, c)));
    if (ang < 1e-6) { l0 = l1; l1 = ln; continue; }
    return true;
  }
  return false;
}

/** 二维的最贴圆（LoopTools circle_calculate_best_fit：非线性最小二乘，Gauss–Newton 最多 500 步，从 (0, 0)、半径 1 起）。 */
function bestFitCircle(xy: readonly [number, number][]): [number, number, number] {
  let x0 = 0, y0 = 0, r = 1;
  for (let it = 0; it < 500; it++) {
    const J = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], k2 = [0, 0, 0];
    for (const [x, y] of xy) {
      const d = Math.sqrt(x * x - 2 * x0 * x + y * y - 2 * y0 * y + x0 * x0 + y0 * y0) || 1e-300;
      const j = [(x0 - x) / d, (y0 - y) / d, -1], k = -(hypot(x - x0, y - y0) - r);
      for (let a = 0; a < 3; a++) { k2[a] += j[a] * k; for (let b = 0; b < 3; b++) J[a][b] += j[a] * j[b]; }
    }
    const inv = invert3(J) ?? J;   // LoopTools：逆不了就照原样用（try: invert except: pass）
    const dx = inv[0][0] * k2[0] + inv[0][1] * k2[1] + inv[0][2] * k2[2], dy = inv[1][0] * k2[0] + inv[1][1] * k2[1] + inv[1][2] * k2[2], dr = inv[2][0] * k2[0] + inv[2][1] * k2[1] + inv[2][2] * k2[2];
    x0 += dx; y0 += dy; r += dr;
    if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6 && Math.abs(dr) < 1e-6) break;
  }
  return [x0, y0, r];
}
function invert3(a: number[][]): number[][] | null {
  const [[a0, a1, a2], [b0, b1, b2], [c0, c1, c2]] = a;
  const d = a0 * (b1 * c2 - b2 * c1) - a1 * (b0 * c2 - b2 * c0) + a2 * (b0 * c1 - b1 * c0);
  if (d === 0 || !Number.isFinite(d)) return null;
  return [[(b1 * c2 - b2 * c1) / d, (a2 * c1 - a1 * c2) / d, (a1 * b2 - a2 * b1) / d], [(b2 * c0 - b0 * c2) / d, (a0 * c2 - a2 * c0) / d, (a2 * b0 - a0 * b2) / d], [(b0 * c1 - b1 * c0) / d, (a1 * c0 - a0 * c1) / d, (a0 * b1 - a1 * b0) / d]];
}

export function makeCircle(m: EditMesh, points: readonly number[], edges: readonly number[], faces: readonly number[], o: CircleOptions): AdjustResult {
  // 选中的冲刷照 Blender：给的面的边也算给了（LoopTools 读的是冲刷过的边的选中），给的边的两头也算给了的点
  const es = new Set(edges);
  for (const f of faces) { const r = m.ringPoints(f); r.forEach((p, k) => { for (const e of m.edgeRowsOfPair(p, r[(k + 1) % r.length])) es.add(e); }); }
  const { chains, singles } = circleInput(m, points, [...es].sort((a, b) => a - b), faces);
  const moves: Moves = new Map();
  let skipped = 0;
  chains.forEach((c0, i) => {
    if (!notCollinear(m, c0.points)) { skipped++; return; }
    const { center: com, normal } = bestFitPlane(c0.points.map((p) => at(m, p)));
    let loop = c0.points;
    if (c0.closed) {   // circle_shift_loop：离重心最近的点当第一个（一样近取前面的）
      let best = 0, bd = Infinity;
      loop.forEach((p, k) => { const d = len(sub(at(m, p), com)); if (d < bd) { bd = d; best = k; } });
      loop = [...loop.slice(best), ...loop.slice(0, best)];
    }
    // 平面上的两根轴（LoopTools 的取法：法向 + (1, 0, 0) 去掉法向的分量；太短改用 + (0, 1, 0)）
    let p = sub(add(normal, [1, 0, 0]), scale(normal, dot(add(normal, [1, 0, 0]), normal)));
    if (dot(p, p) < 1e-6) p = sub(add(normal, [0, 1, 0]), scale(normal, dot(add(normal, [0, 1, 0]), normal)));
    p = unit(p);
    const q = cross(p, normal);
    const xy = loop.map((v) => { const d = sub(at(m, v), com); return [dot(p, d), dot(q, d)] as [number, number]; });
    let [x0, y0, r] = o.fit === "best" ? bestFitCircle(xy) : (() => {   // circle_calculate_min_fit：包围盒中心、到最近点的距离
      const xs = xy.map((u) => u[0]), ys = xy.map((u) => u[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
      return [cx, cy, Math.min(...xy.map(([x, y]) => hypot(x - cx, y - cy)))] as [number, number, number];
    })();
    if (o.radius !== undefined) r = o.radius;
    let target: [number, number][];
    if (o.regular) {   // circle_project_regular：第一个点的角度起，绕的方向看前两个点，等分 2π
      const [ax, ay] = [xy[0][0] - x0, xy[0][1] - y0], [bx, by] = [xy[1][0] - x0, xy[1][1] - y0];
      const offset = atan2(ay, ax), ccw = ax * by - ay * bx >= 0 ? 1 : -1;
      target = xy.map((_, k) => { const t = offset + ccw * (k / xy.length) * 2 * Math.PI + o.angle; return [x0 + cos(t) * r, y0 + sin(t) * r]; });
    } else {   // circle_project_non_regular：每个点照自己的方向推到半径上，再转 angle
      const ca = cos(o.angle), sa = sin(o.angle);
      target = xy.map(([x, y]) => { const dx = x - x0, dy = y - y0, rx = dx * ca - dy * sa, ry = dx * sa + dy * ca, l = hypot(rx, ry) || 1; return [x0 + (rx / l) * r, y0 + (ry / l) * r]; });
    }
    // circle_influence_locs：在平面上按力度插（所以力度 0 也会压平）
    loop.forEach((v, k) => {
      const x = target[k][0] * o.influence + xy[k][0] * (1 - o.influence), y = target[k][1] * o.influence + xy[k][1] * (1 - o.influence);
      moves.set(v, add(com, add(scale(p, x), scale(q, y))));
    });
    for (const s of singles[i]) { const v = at(m, s); moves.set(s, sub(v, scale(normal, dot(sub(v, com), normal)))); }   // circle_flatten_singles
  });
  return { moved: applyMoves(m, moves), skipped };
}
