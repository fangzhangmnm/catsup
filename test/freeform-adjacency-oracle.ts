// test/freeform-adjacency-oracle.ts —— 测试用的对照：从表现算邻接（原 src/freeform/kernel/adjacency.ts，大刀第四十刀）。
// 第六十一刀甲（edited 2026-11-27 by Claude Opus 5.5）：产品里不再用它（底座直接读写表、反过来查数两趟建）；搬到测试里，只当「重新从表算一遍」的对照，不进产品。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
// 网格在表里只有六列（lib/mesh）：点的位置、角的点 / 面 / 下一个、面的第一个角、边的两个点。「这个点挨着哪些角」「这条边挨着哪些面」表里没有，这里算。
// 规矩：
//   · 读一次表，交回一个只读的结果；不改表、不留（跨命令留着 = 为了快加数据，要 user 批；一条命令一份）。
//   · 读圈（lib/mesh readMesh）走不回起点 = 交回 unreadable，不抛（上岸表第 100 件起 readMesh 不查，只防死循环）。环顺手留着。
//   · 交回去的东西永远是开的时候的样子，不跟着表变：开的时候把要留的拷一份（角的点、边的两个点、边的「有没有」、边活着没有；环是 readMesh 新算的）。
//   · 懒（统筹 11-26 审地基 B）：开的时候只读环、拷那四样；「点 → 角 / 面」「点对 → 面」这一组、「点对 → 边」「点 → 边」这一组，
//     各自头一回有人问的时候才建，都从开的时候拷的那份建——什么时候问、中间表改没改过，答的都是开的时候的样子。
//   · 边 = 点对（不分先后）。表里同一对点可以有几行（老文件里有过）：edgeRows 交全部、edgeOf 交第一行。面的一条边表里没有那一行 = 照样算邻接（facesOfPair 按点对查），edgeOf = −1。
// 工具要读的（以后选成环、扩选）也问这一个文件，不另写一份。
import type { AssetReader, Guid } from "../src/document-model/asset-workpiece/index.ts";
import { meshTablesOf, readMesh, type FaceRings, type MeshNumbers } from "../lib/mesh/index.ts";

/** 点对的键（不分先后）。行号到 2^26 以内都不撞。 */
export const pairKey = (a: number, b: number): number => (a < b ? a * 2 ** 26 + b : b * 2 ** 26 + a);

export interface Adjacency {
  /** 每张面的角，照环的先后（lib/mesh 交的那一份）。 */
  readonly rings: FaceRings;
  /** 角 → 点（corner.point 那一列，只读）。 */
  readonly cornerPoint: MeshNumbers;
  /** 第 f 张面的角（照先后）。死的面 = 空。 */
  ring(f: number): readonly number[];
  /** 第 f 张面的点（照先后）。 */
  ringPoints(f: number): readonly number[];
  /** 点 → 用到它的角（活着的面上的，照角的行号升序）。 */
  cornersOfPoint(p: number): readonly number[];
  /** 点 → 用到它的面（照面的行号升序，不重复）。 */
  facesOfPoint(p: number): readonly number[];
  /** 点对 → 这对点在表里的边的行（照行号升序）；没有 = 空。 */
  edgeRows(a: number, b: number): readonly number[];
  /** 点对 → 第一行；没有 = −1。 */
  edgeOf(a: number, b: number): number;
  /** 点 → 表里连着它的边的行（照行号升序）。 */
  edgesOfPoint(p: number): readonly number[];
  /** 点对 → 环上走过这对点的面（照面的行号升序，不重复）。 */
  facesOfPair(a: number, b: number): readonly number[];
  /** 边的行 → 它那对点上的面。 */
  facesOfEdge(e: number): readonly number[];
  /** 边的行 → 两个点。 */
  edgePoints(e: number): readonly [number, number];
}

const EMPTY: readonly number[] = Object.freeze([]);
const push = (m: Map<number, number[]>, k: number, v: number): void => { const a = m.get(k); if (a) { if (a[a.length - 1] !== v) a.push(v); } else m.set(k, [v]); };

/** 读一份自由建模的几何算邻接。一张几何的表都没有 = 空的邻接（rings 全空）。 */
export function adjacencyOf(r: AssetReader, g: Guid): { readonly kind: "ok"; readonly adj: Adjacency } | { readonly kind: "unreadable"; readonly detail: string } {
  const t = meshTablesOf(r, g);
  if (!t.domains().includes("point") && !t.domains().includes("face")) return { kind: "ok", adj: emptyAdjacency() };
  let rings: FaceRings;
  try { rings = readMesh(t); } catch (e) { return { kind: "unreadable", detail: e instanceof Error ? e.message : String(e) }; }   // 只防死循环（上岸表第 100 件）
  const { start, corners } = rings, nF = start.length - 1;
  // 留着的拷一份：表的 column() / has() 只保到下一次加行（src/document-model/undo arrays 的有效期），原子在同一条命令里会加行、删行
  const cp = t.domains().includes("corner") ? Int32Array.from(t.column("corner", "point")) : new Int32Array(0);
  const nE = t.domains().includes("edge") ? t.rows("edge") : 0, ep = nE ? Int32Array.from(t.column("edge", "point")) : new Int32Array(0);
  const edgeLive = new Uint8Array(nE), eh = nE ? t.has("edge", "point") : null;
  for (let e = 0; e < nE; e++) edgeLive[e] = t.alive("edge", e) && (!eh || eh[e] !== 0) ? 1 : 0;   // 「有没有」一行一个
  // 角这一组：头一回问才建
  let cornerMaps: { readonly byPoint: Map<number, number[]>; readonly facesByPoint: Map<number, number[]>; readonly facesByPair: Map<number, number[]> } | null = null;
  const C = () => {
    if (cornerMaps) return cornerMaps;
    const byPoint = new Map<number, number[]>(), facesByPoint = new Map<number, number[]>(), facesByPair = new Map<number, number[]>();
    for (let f = 0; f < nF; f++) {
      const s = start[f], e = start[f + 1];
      for (let i = s; i < e; i++) {
        const c = corners[i], p = cp[c], q = cp[corners[i + 1 < e ? i + 1 : s]];
        push(byPoint, p, c);
        push(facesByPoint, p, f);
        push(facesByPair, pairKey(p, q), f);
      }
    }
    for (const a of byPoint.values()) a.sort((x, y) => x - y);
    for (const a of facesByPoint.values()) { a.sort((x, y) => x - y); dedupe(a); }
    for (const a of facesByPair.values()) dedupe(a);   // 面照行号升序推进去的，已经有序
    return (cornerMaps = { byPoint, facesByPoint, facesByPair });
  };
  // 边这一组：头一回问才建
  let edgeMaps: { readonly edgesByPair: Map<number, number[]>; readonly edgesByPoint: Map<number, number[]> } | null = null;
  const E = () => {
    if (edgeMaps) return edgeMaps;
    const edgesByPair = new Map<number, number[]>(), edgesByPoint = new Map<number, number[]>();
    for (let e = 0; e < nE; e++) {
      if (!edgeLive[e]) continue;
      const a = ep[2 * e], b = ep[2 * e + 1];
      push(edgesByPair, pairKey(a, b), e); push(edgesByPoint, a, e); if (b !== a) push(edgesByPoint, b, e);
    }
    return (edgeMaps = { edgesByPair, edgesByPoint });
  };
  const ringOf = (f: number): number[] => (f >= 0 && f < nF ? Array.from(corners.subarray(start[f], start[f + 1])) : []);
  const adj: Adjacency = {
    rings, cornerPoint: cp,
    ring: ringOf,
    ringPoints: (f) => ringOf(f).map((c) => cp[c]),
    cornersOfPoint: (p) => C().byPoint.get(p) ?? EMPTY,
    facesOfPoint: (p) => C().facesByPoint.get(p) ?? EMPTY,
    edgeRows: (a, b) => E().edgesByPair.get(pairKey(a, b)) ?? EMPTY,
    edgeOf: (a, b) => E().edgesByPair.get(pairKey(a, b))?.[0] ?? -1,
    edgesOfPoint: (p) => E().edgesByPoint.get(p) ?? EMPTY,
    facesOfPair: (a, b) => C().facesByPair.get(pairKey(a, b)) ?? EMPTY,
    facesOfEdge: (e) => C().facesByPair.get(pairKey(ep[2 * e], ep[2 * e + 1])) ?? EMPTY,
    edgePoints: (e) => [ep[2 * e], ep[2 * e + 1]],
  };
  return { kind: "ok", adj };
}

function dedupe(a: number[]): void { let w = 0; for (let i = 0; i < a.length; i++) if (i === 0 || a[i] !== a[i - 1]) a[w++] = a[i]; a.length = w; }

function emptyAdjacency(): Adjacency {
  const none = (): readonly number[] => EMPTY;
  return {
    rings: { start: new Int32Array(1), corners: new Int32Array(0) }, cornerPoint: [],
    ring: none, ringPoints: none, cornersOfPoint: none, facesOfPoint: none, edgeRows: none, edgeOf: () => -1, edgesOfPoint: none, facesOfPair: none, facesOfEdge: none,
    edgePoints: () => { throw new Error("adjacency: no edges"); },
  };
}
