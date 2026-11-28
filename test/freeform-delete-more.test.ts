// test/freeform-delete-more.test.ts —— 删除剩下的几样：只删不清、删松散的、按距离合并「并到没给的点上」、有限溶解、溶解退化的。
// created 2026-11-28 by Claude Fable 5.2（上岸表第 14 件剩下的；user 11-28「有限溶解、溶解退化的面。以及删除相关的其他东西做完」）。
// 照 Blender 4.5.0（bmesh_delete.cc / editmesh_tools.cc / bmesh_decimate_dissolve.cc / bmo_dissolve.cc）。在内存版上跑同一个中层；个数、位置是手算的。
import { describe, it, eq, assert } from "./runner.mjs";
import { openInMemory } from "../src/freeform/kernel/edit-mesh-in-memory.ts";
import type { EditMesh } from "../src/freeform/kernel/edit-mesh.ts";
import { deleteElements, deleteLoose } from "../src/freeform/ops/delete.ts";
import { removeDoubles } from "../src/freeform/ops/merge.ts";
import { dissolveLimit } from "../src/freeform/ops/dissolve-limit.ts";
import { dissolveDegenerate } from "../src/freeform/ops/dissolve-degenerate.ts";

const empty = () => openInMemory({ points: [], edges: [], faces: [], faceCorners: [], corners: [] });
type M = ReturnType<typeof empty>;
function census(m: M): string {
  const s = m.now(), n = (xs: readonly unknown[]) => xs.filter((x) => x !== null).length;
  return `${n(s.points)} points, ${n(s.edges)} edges, ${n(s.faces)} faces`;
}
const liveFaces = (A: EditMesh, m: M) => m.now().faces.flatMap((f, i) => (f !== null && A.faceAlive(i) ? [i] : []));
const liveEdges = (m: M) => m.now().edges.flatMap((e, i) => (e !== null ? [i] : []));
function area(A: EditMesh, m: M): number {
  let s = 0;
  for (const f of liveFaces(A, m)) {
    const P = A.ringPoints(f).map((p) => A.pointAt(p)), n = [0, 0, 0];
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); }
    s += Math.hypot(n[0], n[1], n[2]) / 2;
  }
  return Math.round(s * 1e4) / 1e4;
}
/** nx × ny 格的方格网（每格 1 × 1，朝 +z）；z(i, j) = 那个点的高。 */
function grid(A: EditMesh, nx: number, ny: number, z: (i: number, j: number) => number = () => 0) {
  const xyz: number[] = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) xyz.push(i, j, z(i, j));
  const p = A.addPoints(xyz), P = (i: number, j: number) => p[i + j * (nx + 1)];
  const rings: number[][] = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) rings.push([P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]);
  const { faces } = A.buildFaces(rings);
  return { p, P, faces, E: (a: number, b: number) => A.edgeRowsOfPair(a, b)[0] };
}
/** 一张面：xy 一对一对（z = 0），照先后一圈。 */
function poly(A: EditMesh, xy: readonly number[]) {
  const xyz: number[] = [];
  for (let i = 0; i < xy.length; i += 2) xyz.push(xy[i], xy[i + 1], 0);
  const p = A.addPoints(xyz), { faces } = A.buildFaces([p]);
  return { p, f: faces[0] };
}
function cube(A: EditMesh) {
  const p = A.addPoints([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1]);
  const R = (...i: number[]) => i.map((k) => p[k]);
  A.buildFaces([R(0, 3, 2, 1), R(4, 5, 6, 7), R(0, 1, 5, 4), R(1, 2, 6, 5), R(2, 3, 7, 6), R(3, 0, 4, 7)]);
  return { p };
}
const at = (A: EditMesh, p: number) => A.pointAt(p).map((x) => Math.round(x * 1e4) / 1e4).join(" ");
const DEG = Math.PI / 180;

describe("删除：只删不清（Blender 的 Only Faces / Only Edges & Faces）", () => {
  it("只删面：一张孤立的四边面，面没了，四条边四个点都在", () => {
    const m = empty(), A = m.mesh, { f } = poly(A, [0, 0, 1, 0, 1, 1, 0, 1]);
    deleteElements(A, [f], [], [], true);
    eq(census(m), "4 points, 4 edges, 0 faces", "只少了面");
  });
  it("对照：照常删面，边和点一起清掉", () => {
    const m = empty(), A = m.mesh, { f } = poly(A, [0, 0, 1, 0, 1, 1, 0, 1]);
    deleteElements(A, [f], [], []);
    eq(census(m), "0 points, 0 edges, 0 faces", "");
  });
  it("只删边和面：1 × 2 格删中间那条边，两张面跟着没了，别的边和点都在", () => {
    const m = empty(), A = m.mesh, g = grid(A, 2, 1);
    deleteElements(A, [], [g.E(g.P(1, 0), g.P(1, 1))], [], true);
    eq(census(m), "6 points, 6 edges, 0 faces", "");
  });
  it("只删边：一条没有面的线，两头的点留着（照常删边会把两头孤立的点清掉）", () => {
    const m = empty(), A = m.mesh, p = A.addPoints([0, 0, 0, 1, 0, 0]), e = A.addEdges([[p[0], p[1]]]).rows;
    deleteElements(A, [], e, [], true);
    eq(census(m), "2 points, 0 edges, 0 faces", "只删不清");
    const m2 = empty(), B = m2.mesh, q = B.addPoints([0, 0, 0, 1, 0, 0]), e2 = B.addEdges([[q[0], q[1]]]).rows;
    deleteElements(B, [], e2, []);
    eq(census(m2), "0 points, 0 edges, 0 faces", "照常");
  });
});

describe("删松散的（edbm_delete_loose_exec）", () => {
  it("1 × 2 格 + 一张不挨着的三角面 + 一条线 + 一个点：全给进去，只删后三样", () => {
    const m = empty(), A = m.mesh;
    grid(A, 2, 1);
    const t = A.addPoints([5, 0, 0, 6, 0, 0, 5, 1, 0]); A.buildFaces([t]);
    const w = A.addPoints([8, 0, 0, 9, 0, 0]); A.addEdges([[w[0], w[1]]]);
    A.addPoints([12, 0, 0]);
    eq(census(m), "12 points, 11 edges, 3 faces", "开始");
    const r = deleteLoose(A, liveFaces(A, m), liveEdges(m), A.allPoints());
    eq(`${r.faces} ${r.edges} ${r.points}`, "1 1 1", "松散的面、线、点各一");
    eq(census(m), "6 points, 7 edges, 2 faces", "只剩那两格");
  });
  it("只给点：线上的点不算松散，线留着", () => {
    const m = empty(), A = m.mesh, w = A.addPoints([0, 0, 0, 1, 0, 0, 3, 0, 0]); A.addEdges([[w[0], w[1]]]);
    const r = deleteLoose(A, [], [], A.allPoints());
    eq(r.points, 1, ""); eq(census(m), "2 points, 1 edges, 0 faces", "");
  });
});

describe("按距离合并：并到没给的点上（Blender 的 use_unselected）", () => {
  const run = (A: EditMesh, given: readonly number[], dist: number) => { const all = A.allPoints(), g = new Set(given); return removeDoubles(A, all, dist, all.filter((x) => !g.has(x))); };
  it("给的点挨着一个没给的点：并过去，没给的那个不动；两个没给的点挨得再近也不并", () => {
    const m = empty(), A = m.mesh, p = A.addPoints([0, 0, 0, 0.05, 0, 0, 5, 0, 0, 5.05, 0, 0]);
    const r = run(A, [p[1]], 0.1);
    eq(census(m), "3 points, 0 edges, 0 faces", "只并掉给的那一个");
    eq(r.merged, 1, ""); assert(A.pointAlive(p[0]) && !A.pointAlive(p[1]) && A.pointAlive(p[2]) && A.pointAlive(p[3]), "没给的三个都在");
    eq(at(A, p[0]), "0 0 0", "没给的点不动");
  });
  it("给的点行号在前也一样：留下的是没给的那个", () => {
    const m = empty(), A = m.mesh, p = A.addPoints([0, 0, 0, 0.05, 0, 0]);
    run(A, [p[0]], 0.1);
    assert(!A.pointAlive(p[0]) && A.pointAlive(p[1]), "给的并掉、没给的留下"); eq(at(A, p[1]), "0.05 0 0", "");
  });
  it("两张分开的格子把一张挪到贴上另一张：只给一张的点，接缝焊上", () => {
    const m = empty(), A = m.mesh;
    const a = poly(A, [0, 0, 1, 0, 1, 1, 0, 1]), b = poly(A, [1.001, 0, 2, 0, 2, 1, 1.001, 1]);
    const r = run(A, b.p, 0.01);
    eq(r.merged, 2, "接缝上两个点"); eq(census(m), "6 points, 7 edges, 2 faces", "成了 1 × 2 格");
    eq(at(A, a.p[1]), "1 0 0", "没给的那张不动");
  });
});

describe("有限溶解（BM_mesh_decimate_dissolve_ex）", () => {
  it("平的 2 × 2 格：并成一张四边面，边上中间的点也去掉", () => {
    const m = empty(), A = m.mesh; grid(A, 2, 2);
    const r = dissolveLimit(A, liveEdges(m), A.allPoints());
    eq(census(m), "4 points, 4 edges, 1 faces", ""); eq(area(A, m), 4, "面积不变");
    eq(r.joined, 3, "并三次"); eq(r.points, 4, "四边中间的点"); eq(r.faces.join(), liveFaces(A, m).join(), "交回并成的面");
  });
  it("方块：面和面成 90 度，什么都不动", () => {
    const m = empty(), A = m.mesh; cube(A);
    const r = dissolveLimit(A, liveEdges(m), A.allPoints());
    eq(census(m), "8 points, 12 edges, 6 faces", ""); eq(r.joined + r.points, 0, "");
  });
  it("屋脊（两张面折 53 度）：默认 5 度不并；上限 60 度并成一张、屋脊两头的点去掉", () => {
    const roof = () => { const m = empty(); grid(m.mesh, 2, 1, (i) => (i === 1 ? 0.5 : 0)); return m; };
    const m = roof();
    dissolveLimit(m.mesh, liveEdges(m), m.mesh.allPoints());
    eq(census(m), "6 points, 7 edges, 2 faces", "5 度");
    const m2 = roof();
    dissolveLimit(m2.mesh, liveEdges(m2), m2.mesh.allPoints(), { angleLimit: 60 * DEG });
    eq(census(m2), "4 points, 4 edges, 1 faces", "60 度");
  });
  it("分界：中间那条边算分界（接缝 / 棱 / 材质不一样），平的也不并", () => {
    const m = empty(), A = m.mesh, g = grid(A, 2, 1), mid = g.E(g.P(1, 0), g.P(1, 1));
    const r = dissolveLimit(A, liveEdges(m), A.allPoints(), { isDelimiter: (e) => e === mid });
    eq(census(m), "6 points, 7 edges, 2 faces", ""); eq(r.joined, 0, "");
  });
  it("法向分界：一张面翻过来，默认不并；关掉法向分界就并", () => {
    const flipped = () => { const m = empty(), g = grid(m.mesh, 2, 1); m.mesh.flipFaces([g.faces[1]]); return m; };
    const m = flipped();
    eq(dissolveLimit(m.mesh, liveEdges(m), []).joined, 0, "默认");
    const m2 = flipped();
    eq(dissolveLimit(m2.mesh, liveEdges(m2), [], { delimitNormal: false }).joined, 1, "不看法向");
    eq(census(m2), "6 points, 6 edges, 1 faces", "");
  });
  it("全部边界：拐了 53 度的点，默认不去；dissolveBoundaries 不看角度就去", () => {
    const five = () => { const m = empty(), q = poly(m.mesh, [0, 0, 1, -0.5, 2, 0, 2, 2, 0, 2]); return { m, v: q.p[1] }; };
    const a = five();
    eq(dissolveLimit(a.m.mesh, [], [a.v]).points, 0, "默认");
    const b = five();
    eq(dissolveLimit(b.m.mesh, [], [b.v], { dissolveBoundaries: true }).points, 1, "");
    eq(census(b.m), "4 points, 4 edges, 1 faces", ""); eq(area(b.m.mesh, b.m), 4, "");
  });
  it("去掉会把面弄坏的点不去：拐 5.7 度的点，三角形里插着别的点的尖 = 留着；没有那个尖 = 去掉", () => {
    const m = empty(), A = m.mesh, q = poly(A, [0, 0, 2, -0.1, 4, 0, 4, 4, 2, -0.05, 0, 4]);
    eq(dissolveLimit(A, [], [q.p[1]], { angleLimit: 10 * DEG }).points, 0, "尖插在里面");
    eq(census(m), "6 points, 6 edges, 1 faces", "");
    const m2 = empty(), B = m2.mesh, q2 = poly(B, [0, 0, 2, -0.1, 4, 0, 4, 4, 2, 2, 0, 4]);
    eq(dissolveLimit(B, [], [q2.p[1]], { angleLimit: 10 * DEG }).points, 1, "尖离得远");
    eq(census(m2), "5 points, 5 edges, 1 faces", "");
  });
});

describe("溶解退化的（bmo_dissolve_degenerate_exec）", () => {
  it("零长的边：四边面一个角上多一个挨着的点，塌成一个", () => {
    const m = empty(), A = m.mesh, q = poly(A, [0, 0, 1, 0, 1, 0.00001, 1, 1, 0, 1]);
    const r = dissolveDegenerate(A, liveEdges(m));
    eq(census(m), "4 points, 4 edges, 1 faces", ""); eq(`${r.collapsed} ${r.merged} ${r.ears}`, "1 1 0", "");
    eq(area(A, m), 1, ""); assert(A.pointAlive(q.p[1]), "留行号小的");
  });
  it("没有退化的：方块什么都不动", () => {
    const m = empty(), A = m.mesh; cube(A);
    const r = dissolveDegenerate(A, liveEdges(m));
    eq(census(m), "8 points, 12 edges, 6 faces", ""); eq(r.collapsed + r.ears, 0, "");
  });
  it("压扁的尖（两条边一样长）：从面上切下来，面剩五边形，尖剩一条没有面的线", () => {
    const m = empty(), A = m.mesh; poly(A, [0, 0, 2, 0, 2, 2, 1.00001, 2, 1, 3, 0.99999, 2, 0, 2]);
    const r = dissolveDegenerate(A, liveEdges(m));
    eq(r.ears, 1, "切一个尖"); eq(census(m), "6 points, 6 edges, 1 faces", "");
    eq(area(A, m), 4, "面积不变"); eq(A.ringPoints(liveFaces(A, m)[0]).length, 5, "五边形");
  });
  it("压扁的尖（一长一短）：先在长的那条上加点再切", () => {
    const m = empty(), A = m.mesh; poly(A, [0, 0, 2, 0, 2, 2, 1.00001, 2, 1, 3, 0.99999, 2.5, 0, 2.5]);
    const r = dissolveDegenerate(A, liveEdges(m));
    eq(r.ears, 1, ""); eq(census(m), "7 points, 7 edges, 1 faces", "");
    eq(area(A, m), 4.5, "面积不变"); eq(A.ringPoints(liveFaces(A, m)[0]).length, 6, "六边形");
  });
  it("压成一条线的三角面：面没了，剩两条首尾相接的线", () => {
    const m = empty(), A = m.mesh; poly(A, [0, 0, 1, 0, 0.5, 0.00001]);
    dissolveDegenerate(A, liveEdges(m));
    eq(census(m), "3 points, 2 edges, 0 faces", "");
  });
});
