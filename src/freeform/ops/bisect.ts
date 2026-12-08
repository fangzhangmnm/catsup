// src/freeform/ops/bisect.ts —— 沿一个坐标面切开（mesh.bisect 的几何那一段）。算法只对着接口（../kernel/edit-mesh.ts）写。
// created 2026-12-08 by Claude Fable 5.2（考古 ai-docs/talks/20261207-mirror-cut-weld-archaeology.md 第五节第 1 条；user 10-28：「镜像你忘了做切割」；
//   11-14：「开：问一次留哪一半……沿面切开，另一半照它重做」；11-23 镜像要什么数据那一页第七节：「沿坐标面切开」是几何的共同地基里的动作）。
// 照 Blender 的 Bisect（BM_mesh_bisect_plane：切开，可以清掉一侧，不补盖子）和老程序的 bisectPlane（凹的面：穿过的地方排好、两两一刀）新写，不 import、不抄老内核。
// 切面 = 这样东西自己坐标架的坐标面：第 axis 个坐标是 0 的那一面（mirror 的镜像面就是这种）。
// 在不在面上 = 那个坐标恰好是 0，没有容差（user 11-14）。切出来的点那个坐标写成恰好是 0。
// 做法（每个图元各看各的；不按位置找一对，叠在同一处的几层、开口的面片、三张面共一条边、没有面的线、单独的点都一样过）：
//   ① 两头分在两侧的边：在面上切一刀（splitEdges），新点那个坐标写成 0。算出来的切点和一头重合（数太小）= 不切，把那一头的那个坐标写成 0。
//   ② 一圈点两侧都有的面：一圈上「从一侧换到另一侧」的地方（一个在面上的点，或者一串连着的在面上的点）成对连起来（splitFaces），
//      切完每张面只在一侧。凹的面有两对以上：沿交线排好，第 1、2 处一刀，第 3、4 处一刀。连的两个点在圈上本来就挨着 = 那条边已经在，不切。
//   ③ clear 给了：那一侧的面、边、点删掉（面上的留着）。不补盖子：切口是开着的边界。
// 交回切了几条边、几张面，清掉了几张面、几条边、几个点，新长的点和刀口的边。
import type { EditMesh } from "../kernel/edit-mesh.ts";

export type BisectAxis = 0 | 1 | 2;
export interface BisectResult {
  /** 被切开的边有几条、被切开的面有几张（一张面切了两刀算一张）。 */
  readonly cutEdges: number; readonly cutFaces: number;
  /** 一头被挪到面上的点（切点和它重合）。 */
  readonly nudged: number;
  /** clear 清掉的。 */
  readonly gone: { readonly faces: number; readonly edges: number; readonly points: number };
  /** 新长的点（切边的那一刀）、刀口的边（切面的那一刀）。clear 之后还活着的。 */
  readonly points: number[]; readonly edges: number[];
}

const sign = (x: number): -1 | 0 | 1 => (x > 0 ? 1 : x < 0 ? -1 : 0);

/** 所有活着的边、面（接口只有「所有点」：从点上问出来）。 */
function allEdgesFaces(A: EditMesh): { edges: number[]; faces: number[] } {
  const es = new Set<number>(), fs = new Set<number>();
  for (const p of A.allPoints()) { for (const e of A.edgesOfPoint(p)) es.add(e); for (const f of A.facesOfPoint(p)) fs.add(f); }
  return { edges: [...es].sort((a, b) => a - b), faces: [...fs].sort((a, b) => a - b) };
}

/** 一圈点上「从一侧换到另一侧」的地方：一串连着的在面上的点（圈上的下标，照先后），两边挨着的不在面上的点分在两侧。 */
function crossings(side: readonly number[]): number[][] {
  const n = side.length, out: number[][] = [];
  let start = -1;
  for (let i = 0; i < n; i++) if (side[i] !== 0 && side[(i + 1) % n] === 0) { start = (i + 1) % n; break; }
  if (start < 0) return out;   // 没有在面上的点，或者整圈都在面上
  for (let done = 0, i = start; done < n; ) {
    if (side[i] !== 0) { i = (i + 1) % n; done++; continue; }
    const run: number[] = [], before = side[(i - 1 + n) % n];
    while (side[i] === 0 && done < n) { run.push(i); i = (i + 1) % n; done++; }
    if (side[i] !== 0 && side[i] !== before) out.push(run);
  }
  return out;
}

export function bisectPlane(A: EditMesh, axis: BisectAxis, clear: 1 | -1 | null): BisectResult {
  const coord = (p: number): number => A.pointAt(p)[axis];
  // ---- ① 切边
  const { edges: allE } = allEdgesFaces(A);
  const cuts: { edge: number; t: number }[] = [], nudge = new Set<number>();
  for (const e of allE) {
    const [a, b] = A.edgePoints(e), xa = coord(a), xb = coord(b);
    if (sign(xa) * sign(xb) >= 0) continue;
    const t = xa / (xa - xb);
    if (t > 0 && t < 1) cuts.push({ edge: e, t }); else nudge.add(Math.abs(xa) <= Math.abs(xb) ? a : b);
  }
  const onPlane = (rows: readonly number[]): void => {
    if (!rows.length) return;
    const xyz = new Float64Array(3 * rows.length);
    A.pointsAt(rows, xyz);
    for (let i = 0; i < rows.length; i++) xyz[3 * i + axis] = 0;
    A.movePoints(rows, xyz);
  };
  onPlane([...nudge]);
  const born = cuts.length ? A.splitEdges(cuts) : [];
  onPlane(born);

  // ---- ② 切面
  const { faces: allF } = allEdgesFaces(A);
  const cutEdges: number[] = [];
  let cutFaces = 0;
  for (const f0 of allF) {
    const ring0 = A.ringPoints(f0), side0 = ring0.map((p) => sign(coord(p)));
    if (!(side0.includes(1) && side0.includes(-1))) continue;
    const runs = crossings(side0);
    if (runs.length < 2) continue;
    // 沿交线排：方向 = 面的法向（一圈点算的）叉切面的法向；两处的不用排
    let order = runs.map((_, i) => i);
    const P = ring0.map((p) => A.pointAt(p));
    if (runs.length > 2) {
      let nx = 0, ny = 0, nz = 0;
      for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
      const n = [nx, ny, nz], k = [0, 0, 0]; k[axis] = 1;
      const d = [n[1] * k[2] - n[2] * k[1], n[2] * k[0] - n[0] * k[2], n[0] * k[1] - n[1] * k[0]];
      const at = (run: readonly number[]): number => { const p = P[run[0]]; return p[0] * d[0] + p[1] * d[1] + p[2] * d[2]; };
      order = order.sort((i, j) => at(runs[i]) - at(runs[j]) || i - j);
    }
    // 一对一对连：每一处取靠着对方的那一头（一串在面上的点两头里离对方近的）
    const pairs: [number, number][] = [];
    const near = (run: readonly number[], other: readonly number[]): number => {
      const q = P[other[0]], d2 = (i: number): number => { const x = P[i][0] - q[0], y = P[i][1] - q[1], z = P[i][2] - q[2]; return x * x + y * y + z * z; };
      return d2(run[0]) <= d2(run[run.length - 1]) ? run[0] : run[run.length - 1];
    };
    for (let i = 0; i + 1 < order.length; i += 2) {
      const r1 = runs[order[i]], r2 = runs[order[i + 1]], a = near(r1, r2), b = near(r2, [a]);
      pairs.push([ring0[a], ring0[b]]);
    }
    // 一刀一刀切：前一刀之后这张面分成两张，后一刀的两个点在哪一张的圈上就切哪一张
    const pieces = [f0];
    let did = false;
    for (const [a, b] of pairs) {
      for (const f of pieces) {
        const ring = A.ringPoints(f), ia = ring.indexOf(a), ib = ring.indexOf(b);
        if (ia < 0 || ib < 0 || a === b) continue;
        const gap = Math.abs(ia - ib);
        if (gap === 1 || gap === ring.length - 1) break;   // 圈上挨着：那条边已经在
        if (ring.indexOf(a, ia + 1) >= 0 || ring.indexOf(b, ib + 1) >= 0) break;   // 圈上同一个点出现两次：分不清从哪里切，不切这一刀
        const r = A.splitFaces([{ face: f, a, b }]);
        pieces.push(...r.faces); cutEdges.push(...r.edges); did = true;
        break;
      }
    }
    if (did) cutFaces++;
  }

  // ---- ③ 清掉一侧
  const gone = { faces: 0, edges: 0, points: 0 };
  if (clear !== null) {
    const over = (p: number): boolean => sign(coord(p)) === clear;
    const { edges: es, faces: fs } = allEdgesFaces(A);
    const delF = fs.filter((f) => A.ringPoints(f).some(over));
    if (delF.length) A.deleteFaces(delF);
    const delE = es.filter((e) => A.edgeAlive(e) && A.edgePoints(e).some(over));
    if (delE.length) A.deleteEdges(delE);
    const delP = A.allPoints().filter(over);
    if (delP.length) A.deletePoints(delP);
    gone.faces = delF.length; gone.edges = delE.length; gone.points = delP.length;
  }
  return { cutEdges: cuts.length, cutFaces, nudged: nudge.size, gone, points: born.filter((p) => A.pointAlive(p)), edges: cutEdges.filter((e) => A.edgeAlive(e)) };
}
