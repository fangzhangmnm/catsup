// experiments/20261218-brep-old-kernel-measure/models.ts —— 量老硬表面内核（src/kernel/kernel.ts）用的两种模型。
// created 2026-12-18 by Claude Opus 5.5（BRep 工单第 2 刀的量）。不进常驻测试，只读 src/kernel。
//
// 两种模型（N = 面数）：
//   cubes(N) = ⌈N/6⌉ 个 1 m 立方体，排成三维格阵，相邻立方体之间隔 1 m（格距 2 m），互不接触。
//   grid(N)  = z = 0 平面上 n × n 个 1 m 方格（n = round(√N)），相邻方格共用边和点。
// 每种模型三份写法：absorb 吃的面（A1 / A2）；addEdges 吃的长线段（A3，只有 grid）；fromBrep 吃的快照（B、C、D 用来快速建同一个模型）。
// 快照的环的绕向、平面参数照「一个立方体 / 一个方格经 absorb 之后 toBrep 出来的样子」平移，不自己推。
import { Kernel, type BrepSnapshot, type Pt3 } from "../../src/kernel/kernel.ts";

export type ModelKind = "cubes" | "grid";
const P = (x: number, y: number, z: number): Pt3 => ({ x, y, z });

/** 立方体的个数和格阵边长（个数 = ⌈N/6⌉，排成 s × s × s，按 x、y、z 的先后填满前若干格）。 */
export function cubeLayout(N: number): { count: number; side: number; origin: (i: number) => Pt3 } {
  const count = Math.max(1, Math.ceil(N / 6));
  const side = Math.ceil(Math.cbrt(count) - 1e-9);
  const origin = (i: number): Pt3 => P(2 * (i % side), 2 * (Math.floor(i / side) % side), 2 * Math.floor(i / (side * side)));
  return { count, side, origin };
}
export function gridSide(N: number): number { return Math.max(1, Math.round(Math.sqrt(N))); }

/** 一个 1 m 立方体的六张面（世界坐标环），左下角在 o。 */
export function cubeRings(o: Pt3): Pt3[][] {
  const { x, y, z } = o;
  const v = (dx: number, dy: number, dz: number): Pt3 => P(x + dx, y + dy, z + dz);
  return [
    [v(0, 0, 0), v(1, 0, 0), v(1, 1, 0), v(0, 1, 0)],
    [v(0, 0, 1), v(1, 0, 1), v(1, 1, 1), v(0, 1, 1)],
    [v(0, 0, 0), v(1, 0, 0), v(1, 0, 1), v(0, 0, 1)],
    [v(0, 1, 0), v(1, 1, 0), v(1, 1, 1), v(0, 1, 1)],
    [v(0, 0, 0), v(0, 1, 0), v(0, 1, 1), v(0, 0, 1)],
    [v(1, 0, 0), v(1, 1, 0), v(1, 1, 1), v(1, 0, 1)],
  ];
}

/** absorb 的输入：每张面一个 [外环]。 */
export function absorbFaces(kind: ModelKind, N: number): Pt3[][][] {
  const out: Pt3[][][] = [];
  if (kind === "cubes") {
    const L = cubeLayout(N);
    for (let i = 0; i < L.count; i++) for (const r of cubeRings(L.origin(i))) out.push([r]);
  } else {
    const n = gridSide(N);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) out.push([[P(i, j, 0), P(i + 1, j, 0), P(i + 1, j + 1, 0), P(i, j + 1, 0)]]);
  }
  return out;
}

/** A3：同一张平面上 n+1 条横线、n+1 条竖线，每条一整条长线段。 */
export function gridLines(n: number): [Pt3, Pt3][] {
  const segs: [Pt3, Pt3][] = [];
  for (let i = 0; i <= n; i++) segs.push([P(0, i, 0), P(n, i, 0)]);
  for (let j = 0; j <= n; j++) segs.push([P(j, 0, 0), P(j, n, 0)]);
  return segs;
}

const planeKey = (n: Pt3, d: number): string => `${Math.round(n.x * 1e9)},${Math.round(n.y * 1e9)},${Math.round(n.z * 1e9)},${Math.round(d * 1e6)}`;

/** 一个单元（一个立方体 / 一个方格）经 absorb 之后的快照：平移复用它的环的绕向和平面法向。 */
function unitSnapshot(kind: ModelKind): BrepSnapshot {
  const k = new Kernel();
  k.absorb(kind === "cubes" ? cubeRings(P(0, 0, 0)).map((r) => [r]) : [[[P(0, 0, 0), P(1, 0, 0), P(1, 1, 0), P(0, 1, 0)]]], []);
  return k.toBrep();
}

/** fromBrep 吃的快照（和 absorb 建出来的是同一个模型：同样的点、边、面，同一张几何平面上的面共用一张平面）。 */
export function snapshotOf(kind: ModelKind, N: number): BrepSnapshot {
  const unit = unitSnapshot(kind);
  const vertices: Pt3[] = [];
  const edges: [number, number][] = [];
  const planes: { n: Pt3; d: number }[] = [];
  const planeIdx = new Map<string, number>();
  const faces: { plane: number; outer: number[]; holes: number[][] }[] = [];
  const planeAt = (n: Pt3, d: number): number => {
    const key = planeKey(n, d);
    let i = planeIdx.get(key);
    if (i === undefined) { i = planes.length; planes.push({ n, d }); planeIdx.set(key, i); }
    return i;
  };
  if (kind === "cubes") {
    const L = cubeLayout(N);
    for (let c = 0; c < L.count; c++) {
      const t = L.origin(c), base = vertices.length;
      for (const p of unit.vertices) vertices.push(P(p.x + t.x, p.y + t.y, p.z + t.z));
      for (const [a, b] of unit.edges) edges.push([a + base, b + base]);
      for (const f of unit.faces) {
        const pl = unit.planes[f.plane];
        faces.push({ plane: planeAt(pl.n, pl.d + pl.n.x * t.x + pl.n.y * t.y + pl.n.z * t.z), outer: f.outer.map((v) => v + base), holes: f.holes.map((h) => h.map((v) => v + base)) });
      }
    }
  } else {
    const n = gridSide(N);
    // 单元方格的外环绕向：unit.faces[0].outer 是四个点的下标，照它在单元里的坐标顺序映射到 (i, j) 方格的四个角。
    const uf = unit.faces[0];
    const corner = uf.outer.map((v) => unit.vertices[v]);   // 每个是 (0|1, 0|1, 0)
    const vid = (i: number, j: number): number => i * (n + 1) + j;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) vertices.push(P(i, j, 0));
    const eIdx = new Map<number, number>();
    const edgeKey = (a: number, b: number): number => (a < b ? a * 4194304 + b : b * 4194304 + a);
    const addE = (a: number, b: number): void => { const k = edgeKey(a, b); if (!eIdx.has(k)) { eIdx.set(k, edges.length); edges.push([a, b]); } };
    for (let i = 0; i <= n; i++) for (let j = 0; j < n; j++) { addE(vid(i, j), vid(i, j + 1)); addE(vid(j, i), vid(j + 1, i)); }
    const pl = unit.planes[uf.plane];
    const p0 = planeAt(pl.n, pl.d);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) faces.push({ plane: p0, outer: corner.map((c) => vid(i + Math.round(c.x), j + Math.round(c.y))), holes: [] });
  }
  return { coplanarTol: unit.coplanarTol, vertices, edges, planes, faces };
}

/** 内核里点、边、面、平面（被面引用的）的个数。 */
export function countsOf(k: Kernel): { verts: number; edges: number; faces: number; planes: number } {
  const planes = new Set(k.faces().map((f) => f.planeId)).size;
  return { verts: k.vertices().length, edges: k.edges().length, faces: k.faces().length, planes };
}
