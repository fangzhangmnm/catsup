// test/freeform-select.test.ts —— 选成环、扩选 / 缩选、软选择的距离和衰减（上岸表第 14 件剩下的）。
// created 2026-11-28 by Claude Opus 5.5（user 11-28「catsup: 加上选成环、扩选、软选择」）。照 Blender 4.5.0；在内存版上跑同一个算法文件，个数、距离是手算的。
import { describe, it, eq, assert } from "./runner.mjs";
import { openInMemory } from "../src/freeform/kernel/edit-mesh-in-memory.ts";
import type { EditMesh } from "../src/freeform/kernel/edit-mesh.ts";
import { walkEdgeBoundary, walkEdgeLoop, walkEdgeRing, walkFaceLoop } from "../src/freeform/ops/select-walk.ts";
import { selectMoreLess } from "../src/freeform/ops/select-more.ts";
import { connectedDistances, falloff, straightDistances } from "../src/freeform/ops/proportional.ts";

const empty = () => openInMemory({ points: [], edges: [], faces: [], faceCorners: [], corners: [] });
/** nx × ny 格的方格网（每格 1 × 1）。 */
function grid(A: EditMesh, nx: number, ny: number) {
  const xyz: number[] = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) xyz.push(i, j, 0);
  const p = A.addPoints(xyz), P = (i: number, j: number) => p[i + j * (nx + 1)];
  const rings: number[][] = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) rings.push([P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]);
  const { faces } = A.buildFaces(rings);
  return { P, F: (i: number, j: number) => faces[i + j * nx], E: (a: number, b: number) => A.edgeRowsOfPair(a, b)[0] };
}
const sorted = (xs: readonly number[]) => JSON.stringify([...xs].sort((a, b) => a - b));
const J = (x: unknown) => JSON.stringify(x);
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];

describe("选成环（Blender 的走法）", () => {
  it("4 × 4 格中间一条横边：边环 = 那一整行 4 条（走到边界上三条边的点停）", () => {
    const m = empty(), A = m.mesh, g = grid(A, 4, 4), e = g.E(g.P(1, 2), g.P(2, 2));
    eq(sorted(walkEdgeLoop(A, e)), sorted([0, 1, 2, 3].map((i) => g.E(g.P(i, 2), g.P(i + 1, 2)))), "第 2 行的 4 条横边");
  });
  it("同一条边：边圈 = 那一列的 5 条横边", () => {
    const m = empty(), A = m.mesh, g = grid(A, 4, 4), e = g.E(g.P(1, 2), g.P(2, 2));
    eq(sorted(walkEdgeRing(A, e)), sorted([0, 1, 2, 3, 4].map((j) => g.E(g.P(1, j), g.P(2, j)))), "第 1 列的 5 条横边");
  });
  it("同一条边：面环 = 穿过它的那一列 4 张面", () => {
    const m = empty(), A = m.mesh, g = grid(A, 4, 4), e = g.E(g.P(1, 2), g.P(2, 2));
    eq(sorted(walkFaceLoop(A, e)), sorted([0, 1, 2, 3].map((j) => g.F(1, j))), "第 1 列的 4 张面");
  });
  it("边界边：边环 = 那一条边（角上的点只有两条边，停）；整圈边界 = 16 条", () => {
    const m = empty(), A = m.mesh, g = grid(A, 4, 4), e = g.E(g.P(1, 0), g.P(2, 0));
    eq(sorted(walkEdgeLoop(A, e)), sorted([0, 1, 2, 3].map((i) => g.E(g.P(i, 0), g.P(i + 1, 0)))), "底边 4 条（边界上的点有三条边，接着走；角上停）");
    eq(walkEdgeBoundary(A, e).length, 16, "整圈边界");
  });
  it("一圈裸线：边环 = 连着的全部裸线", () => {
    const m = empty(), A = m.mesh, p = A.addPoints([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]);
    const { rows } = A.addEdges([[p[0], p[1]], [p[1], p[2]], [p[2], p[3]], [p[3], p[0]]]);
    eq(sorted(walkEdgeLoop(A, rows[0])), sorted(rows), "四条");
  });
  it("一张三角面旁边：面环起不了（不是四边面）", () => {
    const m = empty(), A = m.mesh, p = A.addPoints([0, 0, 0, 1, 0, 0, 0, 1, 0]);
    A.buildFaces([[p[0], p[1], p[2]]]);
    eq(J(walkFaceLoop(A, A.edgeRowsOfPair(p[0], p[1])[0])), "[]", "空");
  });
});

describe("扩选 / 缩选（Blender 的 region_extend，Face Step 默认开）", () => {
  it("3 × 3 格选中间一张面：扩 = 九张（共点的面）；不按面走 = 五张（共边的面）", () => {
    const m = empty(), A = m.mesh, g = grid(A, 3, 3), c = new Set([g.F(1, 1)]), none = new Set<number>();
    eq(selectMoreLess(A, { points: none, edges: none, faces: c }, true).faces.length, 9, "九张");
    eq(selectMoreLess(A, { points: none, edges: none, faces: c }, true, false).faces.length, 5, "五张");
  });
  it("5 × 5 格选中间 3 × 3：缩 = 正中一张", () => {
    const m = empty(), A = m.mesh, g = grid(A, 5, 5), none = new Set<number>(), F = new Set<number>();
    for (let j = 1; j <= 3; j++) for (let i = 1; i <= 3; i++) F.add(g.F(i, j));
    eq(J(selectMoreLess(A, { points: none, edges: none, faces: F }, false).faces), J([g.F(2, 2)]), "正中");
  });
  it("4 × 4 格选正中一个点：扩 = 3 × 3 九个点；再缩回 = 那一个点", () => {
    const m = empty(), A = m.mesh, g = grid(A, 4, 4), none = new Set<number>();
    const r = selectMoreLess(A, { points: new Set([g.P(2, 2)]), edges: none, faces: none }, true);
    eq(r.points.length, 9, "九个");
    eq(J(selectMoreLess(A, { points: new Set(r.points), edges: none, faces: none }, false).points), J([g.P(2, 2)]), "正中");
  });
  it("整张网格的点都选着：缩不动（边界外没有面，Blender 同样不缩）", () => {
    const m = empty(), A = m.mesh, g = grid(A, 2, 2), none = new Set<number>();
    const all = new Set<number>(); for (let j = 0; j <= 2; j++) for (let i = 0; i <= 2; i++) all.add(g.P(i, j));
    eq(selectMoreLess(A, { points: all, edges: none, faces: none }, false).points.length, 9, "九个都在");
  });
  it("选着的边只按边算：2 × 2 格正中一条竖边，扩 = 四张面的全部 12 条边", () => {
    const m = empty(), A = m.mesh, g = grid(A, 2, 2), none = new Set<number>();
    const e = g.E(g.P(1, 0), g.P(1, 1));
    const r = selectMoreLess(A, { points: none, edges: new Set([e]), faces: none }, true);
    eq(r.edges.length, 12, "两头的点上的面 = 四张，它们的边 = 12 条");
    eq(J(r.points), "[]", "点不跟着选");
  });
});

describe("软选择（Blender 的比例编辑）", () => {
  it("衰减：平滑在半径一半处 = 0.5；超过半径 = 0；常数 = 1", () => {
    eq(falloff("smooth", 0.5, 1), 0.5, "3 · 0.25 − 2 · 0.125");
    eq(falloff("smooth", 1.5, 1), 0, "半径外");
    eq(falloff("constant", 0.9, 1), 1, "常数");
    eq(falloff("sharp", 0.5, 1), 0.25, "尖 = x²");
    eq(Math.round(falloff("sphere", 0.5, 1) * 1e6) / 1e6, Math.round(Math.sqrt(0.75) * 1e6) / 1e6, "球 = √(2x − x²)");
  });
  it("直线距离：1 × 4 格选左边一列两个点，右边那列离 4 m；矩阵放大两倍 = 8 m", () => {
    const m = empty(), A = m.mesh, g = grid(A, 4, 1), sel = new Set([g.P(0, 0), g.P(0, 1)]);
    eq(straightDistances(A, I, sel, null).get(g.P(4, 0)), 4, "4 m");
    eq(straightDistances(A, [2, 0, 0, 5, 0, 2, 0, 0, 0, 0, 2, 0], sel, null).get(g.P(4, 0)), 8, "8 m（平移不影响）");
  });
  it("按视线投影：从 +x 看，沿 x 的距离不算", () => {
    const m = empty(), A = m.mesh, g = grid(A, 4, 1), sel = new Set([g.P(0, 0)]);
    eq(straightDistances(A, I, sel, [1, 0, 0]).get(g.P(4, 1)), 1, "只剩 y 那 1 m");
  });
  it("只沿连着的：沿边、隔着面按测地线推；不连着的点走不到", () => {
    const m = empty(), A = m.mesh, g = grid(A, 4, 1);
    const far = A.addPoints([0, 0, 0.5]);   // 不连着的一个点
    const sel = new Set([g.P(0, 0)]), d = connectedDistances(A, I, sel);
    eq(Math.round(d.get(g.P(4, 0))! * 1e6) / 1e6, 4, "沿底边 4 m");
    assert(!d.has(far[0]), "孤立的点走不到");
    eq(Math.round(d.get(g.P(1, 1))! * 1e6) / 1e6, Math.round(Math.SQRT2 * 1e6) / 1e6, "隔着面按测地线 = 对角线 √2");
  });
});
