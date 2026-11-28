// test/freeform-inset.test.ts —— 插入（各自）和它用的「拆角」（上岸表第 9 件，筑基的验收样板）。
// created 2026-11-28 by Claude Opus 5.5。在内存版上跑同一个中层；数是手算的（不跑 Blender，user 11-28「不和blender对」）。
import { describe, it, eq } from "./runner.mjs";
import { openInMemory } from "../src/freeform/kernel/edit-mesh-in-memory.ts";
import type { EditMesh } from "../src/freeform/kernel/edit-mesh.ts";
import { insetIndividual } from "../src/freeform/ops/inset.ts";

const empty = () => openInMemory({ points: [], edges: [], faces: [], faceCorners: [], corners: [] });
function census(m: ReturnType<typeof empty>): string {
  const s = m.now(), n = (xs: readonly unknown[]) => xs.filter((x) => x !== null).length;
  return `${n(s.points)} points, ${n(s.edges)} edges, ${n(s.faces)} faces`;
}
const r6 = (x: number) => Math.round(x * 1e6) / 1e6 + 0;
const at = (A: EditMesh, p: number) => A.pointAt(p).map(r6).join(",");
/** 每条活着的边上挂几个角、同一对点有没有两行。 */
function edgeShape(A: EditMesh, m: ReturnType<typeof empty>): { perEdge: number[]; doubled: number } {
  const s = m.now(), pairs = new Map<string, number>(), perEdge: number[] = [];
  s.edges.forEach((e, i) => {
    if (e === null || !A.edgeAlive(i)) return;
    const [a, b] = A.edgePoints(i), k = a < b ? `${a},${b}` : `${b},${a}`;
    pairs.set(k, (pairs.get(k) ?? 0) + 1);
    perEdge.push(A.facesOnPair(a, b).length);
  });
  return { perEdge, doubled: [...pairs.values()].filter((v) => v > 1).length };
}
/** 一个方块：八个点、六张朝外的面。交回点和面（顶面 = faces[1]）。 */
function cube(A: EditMesh) {
  const p = A.addPoints([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1]);
  const R = (...i: number[]) => i.map((k) => p[k]);
  const { faces } = A.buildFaces([R(0, 3, 2, 1), R(4, 5, 6, 7), R(0, 1, 5, 4), R(1, 2, 6, 5), R(2, 3, 7, 6), R(3, 0, 4, 7)]);
  return { p, faces };
}

describe("拆角（BM_face_loop_separate）", () => {
  it("孤立的面：点上只有这两条边 = 不动，交回原来的点", () => {
    const m = empty(), A = m.mesh, p = A.addPoints([0, 0, 0, 1, 0, 0, 1, 1, 0]);
    const { corners } = A.buildFaces([p]);
    eq(A.separateCorners(corners[0]).join(), p.join(), "三个角都交回原来的点");
    eq(census(m), "3 points, 3 edges, 1 faces", "什么都没加");
  });
  it("方块顶面的一个角：两条边各拆一行、一个新点；这个角换到新点，邻面不动", () => {
    const m = empty(), A = m.mesh, { p, faces } = cube(A);
    const c = A.ringCorners(faces[1])[0];
    const [q] = A.separateCorners([c]);
    eq(q !== p[4] && A.cornerPoint(c) === q, true, "角换到新点");
    eq(at(A, q), "0,0,1", "新点在原来的位置");
    eq(census(m), "9 points, 14 edges, 6 faces", "多一个点、两条边");
    eq(edgeShape(A, m).doubled, 0, "没有同一对点两行的边");
  });
  it("给了两遍、不是活的角 = 抛，一格不写", () => {
    const m = empty(), A = m.mesh, { faces } = cube(A), c = A.ringCorners(faces[1])[0];
    let n = 0;
    try { A.separateCorners([c, c]); } catch { n++; }
    try { A.separateCorners([c, 9999]); } catch { n++; }
    eq(n, 2, "两次都抛");
    eq(census(m), "8 points, 12 edges, 6 faces", "没写");
  });
});

describe("插入（各自，bmo_inset_individual）", () => {
  it("孤立的单位正方形收 0.1：里面一张小方面 + 四张四边形；里面的四个角在 0.1 / 0.9", () => {
    const m = empty(), A = m.mesh, p = A.addPoints([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]);
    const { faces } = A.buildFaces([p]);
    const rims = insetIndividual(A, faces, { thickness: 0.1 });
    eq(rims.length, 4, "四张四边形");
    eq(census(m), "8 points, 12 edges, 5 faces", "点、边、面");
    eq(A.ringPoints(faces[0]).map((q) => at(A, q)).join(" | "), "0.1,0.1,0 | 0.9,0.1,0 | 0.9,0.9,0 | 0.1,0.9,0", "原来那张面缩到里面");
    eq(A.ringPoints(faces[0]).join(), p.join(), "孤立的面：原来的点留在里面那一圈（外面那一圈是拷贝出来的新点）");
    const s = edgeShape(A, m);
    eq(s.doubled, 0, "没有两行的边");
    eq(s.perEdge.filter((k) => k === 2).length, 8, "里外之间八条边各挂两张面");
  });
  it("等宽关掉：直角处只沿平分线走 0.1（不补长），角到 0.0707", () => {
    const m = empty(), A = m.mesh, p = A.addPoints([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]);
    const { faces } = A.buildFaces([p]);
    insetIndividual(A, faces, { thickness: 0.1, even: false });
    eq(at(A, A.ringPoints(faces[0])[0]), "0.070711,0.070711,0", "√2 / 20");
  });
  it("抬高 0.2、按边长 0.1（边长 1 = 不变）", () => {
    const m = empty(), A = m.mesh, p = A.addPoints([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]);
    const { faces } = A.buildFaces([p]);
    insetIndividual(A, faces, { thickness: 0.1, depth: 0.2, relative: true });
    eq(at(A, A.ringPoints(faces[0])[2]), "0.9,0.9,0.2", "沿法向 +Z 抬 0.2");
  });
  it("方块顶面：封闭的还封闭（每条边两张面），多四个点、八条边、四张面", () => {
    const m = empty(), A = m.mesh, { faces } = cube(A);
    insetIndividual(A, [faces[1]], { thickness: 0.25 });
    eq(census(m), "12 points, 20 edges, 10 faces", "点、边、面");
    const s = edgeShape(A, m);
    eq(s.doubled, 0, "没有两行的边");
    eq(s.perEdge.every((k) => k === 2), true, "每条边两张面");
    eq(A.ringPoints(faces[1]).map((q) => at(A, q)).join(" | "), "0.25,0.25,1 | 0.75,0.25,1 | 0.75,0.75,1 | 0.25,0.75,1", "顶面缩到里面");
  });
  it("两张挨着的面一起各自插：中间那条边两边都插开，留在外面", () => {
    const m = empty(), A = m.mesh, p = A.addPoints([0, 0, 0, 1, 0, 0, 2, 0, 0, 2, 1, 0, 1, 1, 0, 0, 1, 0]);
    const { faces } = A.buildFaces([[p[0], p[1], p[4], p[5]], [p[1], p[2], p[3], p[4]]]);
    const rims = insetIndividual(A, faces, { thickness: 0.1 });
    eq(rims.length, 8, "两张面各四张四边形");
    eq(census(m), "14 points, 23 edges, 10 faces", "点、边、面");
    eq(A.facesOnPair(p[1], p[4]).length, 2, "中间那条边两边各挂一张四边形");
    eq(edgeShape(A, m).doubled, 0, "没有两行的边");
  });
  it("一张面上挂着一条没有面的线：线留在外面那一圈的点上", () => {
    const m = empty(), A = m.mesh, p = A.addPoints([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, -1, -1, 0]);
    const { faces } = A.buildFaces([p.slice(0, 4)]);
    A.addEdges([[p[0], p[4]]]);
    insetIndividual(A, faces, { thickness: 0.1 });
    eq(A.edgeRowsOfPair(p[0], p[4]).length, 1, "线还连着原来的点");
    eq(at(A, p[0]), "0,0,0", "那个点没动（剥出去收进里面的是新点）");
    eq(A.facesOfPoint(p[0]).length, 2, "它在外面那一圈上，挨两张四边形");
  });
});
