// src/freeform/ops/loft.ts —— 放样（Loft）：好几圈边（截面）之间蒙一张光顺的 NURBS 曲面，按刀数在曲面上取点，连成四边形网格。算法只对着接口（../kernel/edit-mesh.ts）写。
// created 2026-12-03 by Claude Opus 5.5（user 12-03「我们做blender的桥接和一个成熟的nurbs放样，桥接的时候多圈也和blender本体对齐。做」）。
// 曲面 = 蒙皮（《The NURBS Book》10.3 节；截面点数一样时就是 9.2.5 节的曲面整体插值），算法在 NURBS 小库（src/utilities/nurbs/）。
//   网格只在每个截面原来的点上、和截面之间的曲线上取点：沿截面的方向不加点，所以只用到「每一列（每圈同一号的点）在 v 方向的插值曲线」，
//   这就是 S(ū_i, v)（曲面在第 i 列的参数上，u 方向的插值在数据参数处正好落在数据上）。所以这里只解每一列，不解 u 方向。
// 截面从哪来、几圈怎么排先后、相邻两圈怎么对齐（翻不翻、闭的从哪个点起）都照 Blender 的桥接（./bridge.ts，Blender 没有放样）：
//   · 选了面 = 挖掉、用外沿（edbm_bridge_tag_boundary_edges）；
//   · 排先后 = BM_mesh_edgeloops_calc_order（不看法向）；
//   · 第一对 = 桥接那一对的全部翻转（含绕向）；之后每一圈只对着前一圈翻、转（不再动前面的）。
// 和成熟的软件（Rhino 的 Loft 这一类）比，现在没有的：截面点数不一样（要先做相容的曲线，小库还没有节点插入）、手动调接缝 / 扭转、
//   「松一点、直一点」这类样式（只有过截面的插值一种）、两头的切向约束。
import type { EditMesh, FaceHow, MeshView } from "../kernel/edit-mesh.ts";
import { curvePoint, effectiveDegree, averageParams, averagedKnots, periodicKnots, interpolateCurve, type ParamMethod } from "../../utilities/nurbs/index.ts";
import { at } from "./position-adjust/shared.ts";
import { calcCenter, calcOrder, findEdgeLoops } from "./edge-loops.ts";
import { bestRotation, loopInput, orientPair, removeInside } from "./bridge.ts";

export interface LoftOptions {
  /** 每两圈之间加几圈（≥ 0，默认 4）。 */
  readonly cuts?: number;
  /** 最后一圈接回第一圈（三圈以上）。 */
  readonly closed?: boolean;
  /** 跨截面方向的次数（默认 3；圈不够时降：两圈 = 1，就是直的）。 */
  readonly degree?: number;
  /** 截面之间的参数怎么取：chord = 弦长（默认），centripetal = 向心。 */
  readonly method?: ParamMethod;
}

export interface LoftResult {
  readonly faces: number[];
  readonly edges: number[];
  readonly points: number[];
  readonly removedFaces: number;
}

export type LoftRefusal = "needTwoLoops" | "closedNeedsThree" | "countsDiffer" | "mixedOpenClosed" | "tooFewPoints" | "pointGivenTwice";
export class LoftRefused extends Error {
  readonly code: LoftRefusal;
  readonly loops: number;
  constructor(code: LoftRefusal, loops: number) { super(`loft: ${code} (${loops} loops)`); this.code = code; this.loops = loops; }
}

/** 边上的第一张面（同桥接：行号最小的）；没有 = −1。 */
function firstFaceOfPair(A: MeshView, a: number, b: number): number {
  const fs = A.facesOnPair(a, b);
  return fs.length ? Math.min(...fs) : -1;
}

/**
 * 放样。edges = 选中的边，faces = 选中的面（可以空）。做不了 = 抛 LoftRefused（抛之前一格没写）。
 * 交回新面、新边、新点。
 */
export function loft(A: EditMesh, edges: readonly number[], faces: readonly number[], o: LoftOptions = {}): LoftResult {
  const closedV = o.closed === true;
  const { tagged, kill } = loopInput(A, edges, faces);
  let loops = findEdgeLoops(A, tagged);
  const K = loops.length;
  if (K < 2) throw new LoftRefused("needTwoLoops", K);
  if (closedV && K < 3) throw new LoftRefused("closedNeedsThree", K);
  const n = loops[0].verts.length, closedU = loops[0].closed;
  if (loops.some((L) => L.verts.length !== n)) throw new LoftRefused("countsDiffer", K);
  if (loops.some((L) => L.closed !== closedU)) throw new LoftRefused("mixedOpenClosed", K);
  removeInside(A, kill, tagged);

  for (const L of loops) calcCenter(A, L);
  if (K > 2) loops = calcOrder(loops, false);
  // 对齐：第一对照桥接整套翻（含绕向），之后每圈只对着前一圈
  orientPair(A, loops[0], loops[1], true);
  if (closedU) bestRotation(A, loops[0], loops[1]);
  for (let k = 2; k < K; k++) {
    orientPair(A, loops[k - 1], loops[k], false);
    if (closedU) bestRotation(A, loops[k - 1], loops[k]);
  }

  return { ...skinSections(A, loops.map((L) => L.verts), closedU, o), removedFaces: kill.size };
}

/** 蒙皮、取点、建面（两条路共用）：loops = 排好先后、对齐好的截面，每个一串点（个数一样）；closedU = 截面是不是闭的。 */
function skinSections(A: EditMesh, loops: readonly (readonly number[])[], closedU: boolean, o: LoftOptions): { faces: number[]; edges: number[]; points: number[] } {
  const cuts = o.cuts ?? 4, closedV = o.closed === true, K = loops.length, n = loops[0].length;
  // 每一列：K 个截面上的同一号点
  const cols = Array.from({ length: n }, (_, i) => { const c: number[] = []; for (const L of loops) c.push(...at(A, L[i])); return c; });
  const q = effectiveDegree(K, o.degree ?? 3), method = o.method ?? "chord";
  const v = averageParams(cols, closedV, method);
  const V = closedV ? periodicKnots(v, q) : averagedKnots(v, q);
  const curves = cols.map((c) => interpolateCurve(c, { closed: closedV, degree: q, params: v, knots: V }));

  // 一排一排的点：截面原来的点，截面之间按参数均分取 cuts 排新点
  const spans = closedV ? K : K - 1;
  const rows: (readonly number[])[] = [loops[0]];
  const newPoints: number[] = [];
  const spanOfRow: number[] = [];   // 每一排（从第 1 排起）属于哪一段
  for (let s = 0; s < spans; s++) {
    const v0 = v[s], v1 = s + 1 < K ? v[s + 1] : 1 + v[0];
    for (let c = 1; c <= cuts; c++) {
      const vv = v0 + ((v1 - v0) * c) / (cuts + 1), xyz: number[] = [];
      for (let i = 0; i < n; i++) xyz.push(...curvePoint(curves[i], vv));
      const ps = A.addPoints(xyz);
      newPoints.push(...ps);
      rows.push(ps); spanOfRow.push(s);
    }
    rows.push(loops[(s + 1) % K]); spanOfRow.push(s);
  }

  // 每一段「照着」哪张面：同桥接，先看这一段起头那一圈的边上的面，再看结尾那一圈的
  const exampleOf = (s: number, i: number): number => {
    const ni = (i + 1) % n, a = loops[s], b = loops[(s + 1) % K];
    for (const L of [a, b]) { const f = firstFaceOfPair(A, L[i], L[ni]); if (f >= 0) return f; }
    return -1;
  };
  const rings: number[][] = [], how: (FaceHow | undefined)[] = [];
  for (let r = 0; r + 1 < rows.length; r++) {
    const ra = rows[r], rb = rows[r + 1], s = spanOfRow[r];
    for (let i = 0; i < n; i++) {
      const ni = i + 1;
      if (ni >= n && !closedU) break;
      const j = ni % n;
      rings.push([rb[i], rb[j], ra[j], ra[i]]);   // 照桥接建面的先后（[v_b, v_b_next, v_a_next, v_a]）
      const ex = exampleOf(s, i);
      how.push(ex >= 0 ? { from: ex, off: true } : undefined);
    }
  }
  const built = A.buildFaces(rings, how);
  const loopEdgeSet = new Set<number>();
  for (const L of loops) for (let i = 0; i < n; i++) { const j = i + 1; if (j >= n && !closedU) break; const e = A.edgeRowsOfPair(L[i], L[j % n])[0]; if (e !== undefined) loopEdgeSet.add(e); }
  const es = new Set<number>();
  for (const f of built.faces) for (const c of A.ringCorners(f)) { const e = A.cornerEdge(c); if (e >= 0 && !loopEdgeSet.has(e)) es.add(e); }
  return { faces: [...built.faces].sort((x, y) => x - y), edges: [...es].sort((x, y) => x - y), points: newPoints };
}

/**
 * 放样，截面直接给（不猜）：sections = 排好先后的截面，每个一串有先后的点，第 k 个截面的第 i 个点连到第 k + 1 个截面的第 i 个点；
 * sectionsClosed = 截面是闭的（最后一个点接回第一个）。不排先后、不翻、不找起点，照给的建面；面的朝向也照给的先后（同上一个函数的建面先后）。
 * 点之间不要求本来连着边（缺的边建面时补上）。做不了 = 抛 LoftRefused（抛之前一格没写）。
 * 2026-12-03 Claude Opus 5.5：user「放样可以做1留个口子，虽然现在用不着但是口子可以留着」（1 = 命令可以直接给一串有先后的截面，选择没记住先后时由交互来给）。
 */
export function loftThrough(A: EditMesh, sections: readonly (readonly number[])[], sectionsClosed: boolean, o: LoftOptions = {}): LoftResult {
  const K = sections.length;
  if (K < 2) throw new LoftRefused("needTwoLoops", K);
  if (o.closed === true && K < 3) throw new LoftRefused("closedNeedsThree", K);
  const n = sections[0].length;
  if (sections.some((S) => S.length !== n)) throw new LoftRefused("countsDiffer", K);
  if (n < (sectionsClosed ? 3 : 2)) throw new LoftRefused("tooFewPoints", K);
  const seen = new Set<number>();
  for (const S of sections) for (const p of S) { if (seen.has(p)) throw new LoftRefused("pointGivenTwice", K); seen.add(p); }
  return { ...skinSections(A, sections, sectionsClosed, o), removedFaces: 0 };
}
