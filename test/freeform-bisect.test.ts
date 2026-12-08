// test/freeform-bisect.test.ts —— 沿坐标面切开（src/freeform/ops/bisect.ts；mesh.bisect 的几何那一段）。
// created 2026-12-08 by Claude Fable 5.2。在内存版上跑同一个中层。核的都是算出来的：面积守恒（只切不清）、清掉一侧之后面积正好是留下那一侧的、
//   没有点在被清的那一侧、切出来的点那个坐标恰好是 0、没有同一对点两行的边。
// 场景照 user 的小红帽那一类模型挑：闭合的方块、开口的面片、叠在同一处的两层、三张面共一条边、凹的面、没有面的线、单独的点、本来就有点在面上的。
import { describe, it, eq, assert } from "./runner.mjs";
import { openInMemory } from "../src/freeform/kernel/edit-mesh-in-memory.ts";
import type { EditMesh } from "../src/freeform/kernel/edit-mesh.ts";
import { bisectPlane } from "../src/freeform/ops/bisect.ts";

const empty = () => openInMemory({ points: [], edges: [], faces: [], faceCorners: [], corners: [] });
type M = ReturnType<typeof empty>;
const livePoints = (A: EditMesh): number[] => A.allPoints();
const liveFaces = (A: EditMesh, m: M): number[] => m.now().faces.flatMap((f, i) => (f !== null && A.faceAlive(i) ? [i] : []));
const liveEdges = (A: EditMesh, m: M): number[] => m.now().edges.flatMap((e, i) => (e !== null && A.edgeAlive(i) ? [i] : []));
function faceArea(A: EditMesh, f: number): number {
  const P = A.ringPoints(f).map((p) => A.pointAt(p)), n = [0, 0, 0];
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); }
  return Math.hypot(n[0], n[1], n[2]) / 2;
}
const area = (A: EditMesh, m: M): number => Math.round(liveFaces(A, m).reduce((s, f) => s + faceArea(A, f), 0) * 1e9) / 1e9;
/** 每个场景都核：没有同一对点两行的边；每张面只在一侧（面上的点不算）。 */
function sane(A: EditMesh, m: M, axis: 0 | 1 | 2): void {
  const pairs = new Set<string>();
  for (const e of liveEdges(A, m)) { const [a, b] = A.edgePoints(e), k = a < b ? `${a},${b}` : `${b},${a}`; assert(!pairs.has(k), `边 ${k} 两行`); pairs.add(k); }
  for (const f of liveFaces(A, m)) { const xs = A.ringPoints(f).map((p) => A.pointAt(p)[axis]); assert(!(xs.some((x) => x > 0) && xs.some((x) => x < 0)), `面 ${f} 还跨着切面`); }
  for (const e of liveEdges(A, m)) { const [a, b] = A.edgePoints(e); assert(!(A.pointAt(a)[axis] * A.pointAt(b)[axis] < 0), `边 ${e} 还跨着切面`); }
}
/** 居中的方块，边长 2。 */
function cube(A: EditMesh, o: readonly [number, number, number] = [0, 0, 0]) {
  const c = [-1, -1, -1, 1, -1, -1, 1, 1, -1, -1, 1, -1, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1].map((v, i) => v + o[i % 3]);
  const p = A.addPoints(c), R = (...i: number[]) => i.map((k) => p[k]);
  return { p, faces: A.buildFaces([R(0, 3, 2, 1), R(4, 5, 6, 7), R(0, 1, 5, 4), R(1, 2, 6, 5), R(2, 3, 7, 6), R(3, 0, 4, 7)]).faces };
}

describe("沿坐标面切开", () => {
  it("居中的方块：只切，面积不变，多一圈点", () => {
    const m = empty(), A = m.mesh; cube(A);
    const r = bisectPlane(A, 0, null);
    eq(r.cutEdges, 4, "四条边被切"); eq(r.cutFaces, 4, "四张面被切"); eq(area(A, m), 24, "面积不变"); sane(A, m, 0);
    for (const p of r.points) eq(A.pointAt(p)[0], 0, "切出来的点恰好在面上");
    eq(livePoints(A).length, 12, "8 + 4 个点"); eq(liveFaces(A, m).length, 10, "6 + 4 张面");
  });
  it("居中的方块：清掉负的一侧，留下开口的半个（不补盖子）", () => {
    const m = empty(), A = m.mesh; cube(A);
    const r = bisectPlane(A, 0, -1);
    eq(area(A, m), 12, "半个方块的面积：一张整面 4 + 四张半面 8"); sane(A, m, 0);
    assert(livePoints(A).every((p) => A.pointAt(p)[0] >= 0), "没有点在负的一侧");
    eq(livePoints(A).length, 8, "留下 4 + 面上 4"); eq(liveFaces(A, m).length, 5, "五张面"); eq(r.gone.faces, 5, "清掉五张"); eq(r.gone.points, 4, "清掉四个点");
  });
  it("三根轴各切一次：每一刀之后面积都不变", () => {
    const m = empty(), A = m.mesh; cube(A, [0.3, -0.2, 0.1]);
    for (const k of [0, 1, 2] as const) { bisectPlane(A, k, null); eq(area(A, m), 24, `切第 ${k} 根轴之后面积`); sane(A, m, k); }
  });
  it("不跨切面的：什么都不变", () => {
    const m = empty(), A = m.mesh; cube(A, [5, 0, 0]);
    const r = bisectPlane(A, 0, null);
    eq(r.cutEdges + r.cutFaces + r.nudged, 0, "没切"); eq(livePoints(A).length, 8, "点数"); eq(liveFaces(A, m).length, 6, "面数");
  });
  it("开口的面片、叠在同一处的两层：各切各的，不按位置配对", () => {
    const m = empty(), A = m.mesh;
    for (let layer = 0; layer < 2; layer++) A.buildFaces([A.addPoints([-1, 0, 0, 1, 0, 0, 1, 2, 0, -1, 2, 0])]);
    const r = bisectPlane(A, 0, 1);
    eq(r.cutFaces, 2, "两层都切"); eq(liveFaces(A, m).length, 2, "两层各留一半"); eq(area(A, m), 4, "两张 1 × 2"); eq(livePoints(A).length, 8, "两层的点不并"); sane(A, m, 0);
  });
  it("三张面共一条边（非流形），那条边跨着切面", () => {
    const m = empty(), A = m.mesh, s = A.addPoints([-1, 0, 0, 1, 0, 0]);
    for (const [y, z] of [[1, 0], [0, 1], [-1, -1]]) { const t = A.addPoints([-1, y, z, 1, y, z]); A.buildFaces([[s[0], s[1], t[1], t[0]]]); }
    const before = area(A, m), r = bisectPlane(A, 0, null);
    eq(r.cutFaces, 3, "三张面都切"); eq(area(A, m), before, "面积不变"); sane(A, m, 0);
    eq(r.points.filter((p) => A.facesOfPoint(p).length === 6).length, 1, "共用的那条边上的切点六张面共用");
  });
  it("凹的面（U 形）穿过四处：切成三张，面积不变", () => {
    const m = empty(), A = m.mesh;
    // U 形：两条腿朝 +x 伸过 x = 0，底在 x < 0
    const p = A.addPoints([-2, 0, 0, 2, 0, 0, 2, 1, 0, -1, 1, 0, -1, 2, 0, 2, 2, 0, 2, 3, 0, -2, 3, 0]);
    A.buildFaces([p]);
    const before = area(A, m), r = bisectPlane(A, 0, null);
    eq(r.cutEdges, 4, "四条边被切"); eq(liveFaces(A, m).length, 3, "一张底、两条腿"); eq(area(A, m), before, "面积不变"); sane(A, m, 0);
    bisectPlane(A, 0, 1);
    eq(liveFaces(A, m).length, 1, "清掉正的一侧：只剩底"); eq(area(A, m), 2 * 3 - 1 * 1, "底的面积");
  });
  it("没有面的线、单独的点：跨着的线切开，那一侧的清掉", () => {
    const m = empty(), A = m.mesh, w = A.addPoints([-1, 0, 0, 1, 0, 0, -3, 0, 0, 3, 5, 0, 0, 7, 7]);
    A.addEdges([[w[0], w[1]]]);
    const r = bisectPlane(A, 0, -1);
    eq(r.cutEdges, 1, "线被切"); eq(liveEdges(A, m).length, 1, "留下正的那一段");
    eq(livePoints(A).map((p) => A.pointAt(p)[0]).sort().join(), "0,0,1,3", "负的一侧的点清掉；面上的单独的点留着");
  });
  it("本来就有点在面上的：不重复切", () => {
    const m = empty(), A = m.mesh, p = A.addPoints([-1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, -1, 1, 0]);
    A.buildFaces([p]);
    const r = bisectPlane(A, 0, null);
    eq(r.cutEdges, 0, "没有边要切"); eq(r.cutFaces, 1, "面沿两个面上的点连起来"); eq(liveFaces(A, m).length, 2, "两张"); eq(area(A, m), 2, "面积不变"); sane(A, m, 0);
    const again = bisectPlane(A, 0, null);
    eq(again.cutEdges + again.cutFaces, 0, "再切一次什么都不做");
  });
});
