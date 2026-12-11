// test/freeform-inset.test.ts —— 插入（各自）和它用的「拆角」（上岸表第 9 件，筑基的验收样板）。
// created 2026-11-28 by Claude Opus 5.5。在内存版上跑同一个中层；数是手算的（不跑 Blender，user 11-28「不和blender对」）。
import { describe, it, eq } from "./runner.mjs";
import { openInMemory } from "../src/freeform/kernel/edit-mesh-in-memory.ts";
import type { EditMesh } from "../src/freeform/kernel/edit-mesh.ts";
import { insetIndividual, insetRegion } from "../src/freeform/ops/inset.ts";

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
  it("给了两遍 = 抛，一格不写（不是活的角不再由中层查：上岸表第 113 件）", () => {
    const m = empty(), A = m.mesh, { faces } = cube(A), c = A.ringCorners(faces[1])[0];
    let n = 0;
    try { A.separateCorners([c, c]); } catch { n++; }
    eq(n, 1, "抛了");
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

/** 一张 n×m 的平板（单位格，z = 0）。交回点（行优先，(n+1)×(m+1) 个）和面（行优先）。 */
function grid(A: EditMesh, n: number, m: number) {
  const xyz: number[] = [];
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) xyz.push(i, j, 0);
  const p = A.addPoints(xyz), P = (i: number, j: number) => p[j * (n + 1) + i], rings: number[][] = [];
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) rings.push([P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]);
  return { p, P, faces: A.buildFaces(rings).faces };
}

describe("区域插入（bmo_inset_region_exec）", () => {
  it("一张孤立的方面：破口那一圈往里插（boundary 默认开），和「各自」一样的形状", () => {
    const m = empty(), A = m.mesh, p = A.addPoints([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]);
    const { faces } = A.buildFaces([p]);
    const rims = insetRegion(A, faces, { thickness: 0.1 });
    eq(rims.length, 4, "四张四边形");
    eq(census(m), "8 points, 12 edges, 5 faces", "点、边、面");
    eq(A.ringPoints(faces[0]).map((q) => at(A, q)).join(" | "), "0.1,0.1,0 | 0.9,0.1,0 | 0.9,0.9,0 | 0.1,0.9,0", "原来那张面缩到里面");
    eq(edgeShape(A, m).doubled, 0, "破口拷的那行重边拆点之后不再重");
  });
  it("2×1 平板两张一起插：中间那条边不插，外面一圈插 0.1", () => {
    const m = empty(), A = m.mesh, { faces } = grid(A, 2, 1);
    const rims = insetRegion(A, faces, { thickness: 0.1 });
    eq(rims.length, 6, "外圈六条边各一张");
    eq(census(m), "12 points, 19 edges, 8 faces", "点、边、面");
    const inner = [...new Set(faces.flatMap((f) => A.ringPoints(f)))].map((q) => at(A, q)).sort().join(" | ");
    eq(inner, "0.1,0.1,0 | 0.1,0.9,0 | 1,0.1,0 | 1,0.9,0 | 1.9,0.1,0 | 1.9,0.9,0", "中间那条边的两头只沿边往里收");
    eq(edgeShape(A, m).doubled, 0, "没有两行的边");
  });
  it("3×3 平板插中间那一格（boundary 不起作用：四条边都挨着没选的面）：外面八张面一点不动，中格缩到 1.1–1.9", () => {
    const m = empty(), A = m.mesh, { faces } = grid(A, 3, 3), mid = faces[4];
    insetRegion(A, [mid], { thickness: 0.1 });
    eq(census(m), "20 points, 32 edges, 13 faces", "多四个点、八条边、四张面");
    eq(A.ringPoints(mid).map((q) => at(A, q)).join(" | "), "1.1,1.1,0 | 1.9,1.1,0 | 1.9,1.9,0 | 1.1,1.9,0", "中格缩进去");
    const outer = [...new Set(faces.filter((f) => f !== mid).flatMap((f) => A.ringPoints(f)))].map((q) => at(A, q));
    eq(outer.filter((x) => x.includes(".")).length, 0, "外面八张面的点全在整数格上（一个没动）");
    eq(outer.length, 16, "外面八张面还是原来那十六个点");
    const s = edgeShape(A, m);
    eq(s.doubled, 0, "没有两行的边");
    eq(s.perEdge.filter((k) => k === 2).length, 20, "原来十二条内边 + 中格新长的八条，每条两张面");
  });
  it("方块顶面区域插 0.25 再抬高 0.5：顶面到 z = 1.5、还封闭", () => {
    const m = empty(), A = m.mesh, { faces } = cube(A);
    insetRegion(A, [faces[1]], { thickness: 0.25, depth: 0.5 });
    eq(census(m), "12 points, 20 edges, 10 faces", "点、边、面");
    eq(A.ringPoints(faces[1]).map((q) => at(A, q)).join(" | "), "0.25,0.25,1.5 | 0.75,0.25,1.5 | 0.75,0.75,1.5 | 0.25,0.75,1.5", "沿法向抬 0.5");
    eq(edgeShape(A, m).perEdge.every((k) => k === 2), true, "每条边两张面");
  });
  it("3×3 平板全选、抬高 + 按边长：中心那个点不挨被插的边，走退一步的平均边长（不抛、抬起来）", () => {
    const m = empty(), A = m.mesh, { P, faces } = grid(A, 3, 3);
    const c0 = P(1, 1);
    insetRegion(A, faces, { thickness: 0.1, depth: 0.2, relative: true });
    eq(r6(A.pointAt(c0)[2]) > 0, true, "里面的点也抬起来了");
    eq(edgeShape(A, m).doubled, 0, "没有两行的边");
  });
  it("boundary 关掉：孤立的方面什么都不插（没有一条边挨着没选的面）", () => {
    const m = empty(), A = m.mesh, p = A.addPoints([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]);
    const { faces } = A.buildFaces([p]);
    eq(insetRegion(A, faces, { thickness: 0.1, boundary: false }).length, 0, "没长面");
    eq(census(m), "4 points, 4 edges, 1 faces", "什么都没动");
  });
});

describe("插到最小就停住（clampOverlap，2026-12-11）", () => {
  it("各自：2 × 1 的长方形要插 5 米 = 停在短边一半的 0.98（0.49），说一句停在多宽；关着 = 照给的插过头", () => {
    const m = empty(), A = m.mesh, p = A.addPoints([0, 0, 0, 2, 0, 0, 2, 1, 0, 0, 1, 0]);
    const { faces } = A.buildFaces([p]);
    const rep = { clampedTo: null as number | null };
    insetIndividual(A, faces, { thickness: 5, clampOverlap: true }, rep);
    eq(r6(rep.clampedTo ?? -1), 0.49, "停在 0.49");
    eq(A.ringPoints(faces[0]).map((q) => at(A, q)).join(" | "), "0.49,0.49,0 | 1.51,0.49,0 | 1.51,0.51,0 | 0.49,0.51,0", "里圈缩成一条细长条，没翻过来");
    const m2 = empty(), B = m2.mesh, p2 = B.addPoints([0, 0, 0, 2, 0, 0, 2, 1, 0, 0, 1, 0]), f2 = B.buildFaces([p2]).faces, rep2 = { clampedTo: null as number | null };
    insetIndividual(B, f2, { thickness: 0.2, clampOverlap: true }, rep2);
    eq(rep2.clampedTo, null, "没到最小 = 不停、不说");
    const m3 = empty(), C = m3.mesh, p3 = C.addPoints([0, 0, 0, 2, 0, 0, 2, 1, 0, 0, 1, 0]), f3 = C.buildFaces([p3]).faces;
    insetIndividual(C, f3, { thickness: 0.6 });
    eq(at(C, C.ringPoints(f3[0])[0]), "0.6,0.6,0", "关着 = 照 Blender，插过头");
  });
  it("区域：方块顶面要插 3 米 = 停在 0.49；侧面不动", () => {
    const m = empty(), A = m.mesh, { faces } = cube(A), rep = { clampedTo: null as number | null };
    insetRegion(A, [faces[1]], { thickness: 3, clampOverlap: true }, rep);
    eq(r6(rep.clampedTo ?? -1), 0.49, "停在 0.49");
    eq(A.ringPoints(faces[1]).map((q) => at(A, q)).sort().join(" | "), "0.49,0.49,1 | 0.49,0.51,1 | 0.51,0.49,1 | 0.51,0.51,1", "里圈是一个 2 厘米的小方块");
  });
});
