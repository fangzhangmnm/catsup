// test/freeform-merge-dissolve.test.ts —— 合并点、溶解（照 Blender 的 bmo_removedoubles.cc / bmo_dissolve.cc；上岸表第 14 件前一半）。
// created 2026-11-28 by Claude Fable 5.2。在内存版上跑同一个中层（写在表上的那一份由公共乱走对拍）；个数是手算的，平面的场景都核面积不变。
import { describe, it, eq, assert } from "./runner.mjs";
import { openInMemory } from "../src/freeform/kernel/edit-mesh-in-memory.ts";
import type { EditMesh } from "../src/freeform/kernel/edit-mesh.ts";
import { centerOf, collapseEdges, pointMerge, removeDoubles } from "../src/freeform/ops/merge.ts";
import { dissolveEdges, dissolveFaces, dissolveVerts } from "../src/freeform/ops/dissolve.ts";

const empty = () => openInMemory({ points: [], edges: [], faces: [], faceCorners: [], corners: [] });
type M = ReturnType<typeof empty>;
function census(m: M): string {
  const s = m.now(), n = (xs: readonly unknown[]) => xs.filter((x) => x !== null).length;
  return `${n(s.points)} points, ${n(s.edges)} edges, ${n(s.faces)} faces`;
}
const liveFaces = (A: EditMesh, m: M) => m.now().faces.flatMap((f, i) => (f !== null && A.faceAlive(i) ? [i] : []));
function area(A: EditMesh, m: M): number {
  let s = 0;
  for (const f of liveFaces(A, m)) {
    const P = A.ringPoints(f).map((p) => A.pointAt(p)), n = [0, 0, 0];
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); }
    s += Math.hypot(n[0], n[1], n[2]) / 2;
  }
  return Math.round(s * 1e9) / 1e9;
}
/** 没有同一对点两行的边；平面场景里每张面朝 +z。 */
function sane(A: EditMesh, m: M, up = true): void {
  const pairs = new Set<string>();
  m.now().edges.forEach((e, i) => {
    if (e === null || !A.edgeAlive(i)) return;
    const [a, b] = A.edgePoints(i), k = a < b ? `${a},${b}` : `${b},${a}`;
    assert(!pairs.has(k), `边 ${k} 两行`); pairs.add(k);
  });
  if (up) for (const f of liveFaces(A, m)) {
    const P = A.ringPoints(f).map((p) => A.pointAt(p));
    let z = 0;
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; z += (a[0] - b[0]) * (a[1] + b[1]); }
    assert(z > 0, `面 ${f} 朝下了`);
  }
}
/** nx × ny 格的方格网（每格 1 × 1，朝 +z）。P(i, j) = 第 i 列第 j 行的点；F(i, j) = 那一格的面；E(a, b) = 两个点之间的边。 */
function grid(A: EditMesh, nx: number, ny: number, skip: (i: number, j: number) => boolean = () => false) {
  const xyz: number[] = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) xyz.push(i, j, 0);
  const p = A.addPoints(xyz), P = (i: number, j: number) => p[i + j * (nx + 1)];
  const cells: [number, number][] = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (!skip(i, j)) cells.push([i, j]);
  const { faces } = A.buildFaces(cells.map(([i, j]) => [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]));
  const F = (i: number, j: number) => faces[cells.findIndex(([a, b]) => a === i && b === j)];
  return { p, P, F, faces, E: (a: number, b: number) => A.edgeRowsOfPair(a, b)[0] };
}
function cube(A: EditMesh) {
  const p = A.addPoints([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1]);
  const R = (...i: number[]) => i.map((k) => p[k]);
  const { faces } = A.buildFaces([R(0, 3, 2, 1), R(4, 5, 6, 7), R(0, 1, 5, 4), R(1, 2, 6, 5), R(2, 3, 7, 6), R(3, 0, 4, 7)]);
  return { p, faces };
}
const at = (A: EditMesh, p: number) => A.pointAt(p).map((x) => Math.round(x * 1e6) / 1e6).join(" ");

describe("合并点（bmo_pointmerge / bmo_collapse / bmo_remove_doubles）", () => {
  it("到中心：方块一条边的两头并成一个，两张四边面成三角形", () => {
    const m = empty(), A = m.mesh, { p } = cube(A);
    const r = pointMerge(A, [p[5], p[4]], centerOf(A, [p[5], p[4]]));
    eq(census(m), "7 points, 11 edges, 6 faces", "少一个点、一条边");
    eq(r.points.join(), String(p[4]), "留行号小的那个"); eq(r.merged, 1, "");
    eq(at(A, p[4]), "0.5 0 1", "落在中点"); eq(r.goneFaces.length, 0, "没有面没了"); sane(A, m, false);
  });
  it("方块顶上四个点并到一个位置：成四棱锥，顶面没了", () => {
    const m = empty(), A = m.mesh, { p, faces } = cube(A);
    const r = pointMerge(A, [p[4], p[5], p[6], p[7]], [0.5, 0.5, 2]);
    eq(census(m), "5 points, 8 edges, 5 faces", "四棱锥");
    eq(r.goneFaces.map((g) => `${g.face}:${g.why}`).join(), `${faces[1]}:collapsed`, "顶面塌了");
    eq(at(A, p[4]), "0.5 0.5 2", "落在给的位置"); sane(A, m, false);
  });
  it("塌缩：两片各自缩到自己的中心", () => {
    const m = empty(), A = m.mesh, g = grid(A, 3, 1);
    const r = collapseEdges(A, [g.E(g.P(0, 0), g.P(0, 1)), g.E(g.P(3, 0), g.P(3, 1))]);
    eq(census(m), "6 points, 8 edges, 3 faces", "两头的四边面成三角形");
    eq(r.merged, 2, ""); eq(r.points.map((x) => at(A, x)).join(" | "), "0 0.5 0 | 3 0.5 0", "各在自己的中点");
    eq(area(A, m), 2, "两头各少了半格"); sane(A, m);
  });
  it("塌缩：连着的两条边算一片；中心照 Blender = 每条边的两头加起来平均（中间的点算两次）", () => {
    const m = empty(), A = m.mesh, p = A.addPoints([0, 0, 0, 1, 0, 0, 3, 0, 0]);
    const { rows } = A.addEdges([[p[0], p[1]], [p[1], p[2]]]);
    const r = collapseEdges(A, rows);
    eq(census(m), "1 points, 0 edges, 0 faces", "缩成一个点");
    eq(at(A, r.points[0]), "1.25 0 0", "(0 + 1 + 1 + 3) / 4，不是三个点的平均 1.333");
  });
  it("按距离：两张各有各的点、边对边挨着的面焊到一起", () => {
    const m = empty(), A = m.mesh;
    const a = A.addPoints([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), b = A.addPoints([1, 0, 0, 2, 0, 0, 2, 1, 0, 1, 1, 0]);
    A.buildFaces([a, b]);
    eq(census(m), "8 points, 8 edges, 2 faces", "开始：不连着");
    const r = removeDoubles(A, [...a, ...b], 0.0001);
    eq(census(m), "6 points, 7 edges, 2 faces", "共一条边了");
    eq(r.merged, 2, ""); eq(r.points.join(), `${a[1]},${a[2]}`, "留行号小的"); eq(area(A, m), 2, ""); sane(A, m);
  });
  it("按距离：不连环并（0、0.6、1.2，距离 1：0.6 归 0，1.2 离 0 太远、留着）；刚好等于距离也并", () => {
    const m = empty(), A = m.mesh, p = A.addPoints([0, 0, 0, 0.6, 0, 0, 1.2, 0, 0, 0, 1, 0]);
    const r = removeDoubles(A, p, 1);
    eq(r.merged, 2, "0.6 和 (0, 1) 都归 0（后一个正好等于距离）"); eq(census(m), "2 points, 0 edges, 0 faces", "");
    eq(A.pointAlive(p[2]), true, "1.2 留着"); eq(at(A, p[0]), "0 0 0", "留下的不挪");
  });
  it("按距离：keep 里的点只当目标（行号大也不会被并掉）", () => {
    const m = empty(), A = m.mesh, p = A.addPoints([0, 0, 0, 0.1, 0, 0]);
    const r = removeDoubles(A, p, 1, [p[1]]);
    eq(r.points.join(), String(p[1]), "留的是 keep 的那个"); eq(A.pointAlive(p[0]), false, "");
  });
  it("一个都不用并：什么都不动", () => {
    const m = empty(), A = m.mesh, g = grid(A, 1, 1);
    eq(removeDoubles(A, g.p, 0.01).merged, 0, ""); eq(census(m), "4 points, 4 edges, 1 faces", "");
  });
});

describe("溶解边（bmo_dissolve_edges_exec）", () => {
  it("两格中间那条边：并成一张，两头只剩两条边的点也溶掉（use_verts 默认开）", () => {
    const m = empty(), A = m.mesh, g = grid(A, 2, 1);
    eq(dissolveEdges(A, [g.E(g.P(1, 0), g.P(1, 1))]), true, "改了");
    eq(census(m), "4 points, 4 edges, 1 faces", "一张长方形"); eq(area(A, m), 2, ""); sane(A, m);
  });
  it("use_verts 关：两头的点留着", () => {
    const m = empty(), A = m.mesh, g = grid(A, 2, 1);
    dissolveEdges(A, [g.E(g.P(1, 0), g.P(1, 1))], { useVerts: false });
    eq(census(m), "6 points, 6 edges, 1 faces", "六边形"); eq(area(A, m), 2, ""); sane(A, m);
  });
  it("两张三角形中间的对角线：并成四边形，四个角一个都不溶（反三角化）", () => {
    const m = empty(), A = m.mesh, p = A.addPoints([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]);
    A.buildFaces([[p[0], p[1], p[2]], [p[0], p[2], p[3]]]);
    dissolveEdges(A, [A.edgeRowsOfPair(p[0], p[2])[0]]);
    eq(census(m), "4 points, 4 edges, 1 faces", "四边形"); eq(area(A, m), 1, ""); sane(A, m);
  });
  it("角度：拐得比阈值大的点不溶，直的溶", () => {
    const m = empty(), A = m.mesh, g = grid(A, 2, 1);
    A.movePoints([g.P(1, 0)], [1, -1, 0]);   // 下边中间的点往下拉：两条边在这里拐 90°
    dissolveEdges(A, [g.E(g.P(1, 0), g.P(1, 1))], { angleThreshold: 0.1 });
    eq(census(m), "5 points, 5 edges, 1 faces", "上边中间（直的）溶了，下边中间（拐的）留着");
    eq(A.pointAlive(g.P(1, 0)), true, ""); eq(A.pointAlive(g.P(1, 1)), false, ""); eq(area(A, m), 3, ""); sane(A, m);
  });
  it("阈值 0：一个点都不溶", () => {
    const m = empty(), A = m.mesh, g = grid(A, 2, 1);
    dissolveEdges(A, [g.E(g.P(1, 0), g.P(1, 1))], { angleThreshold: 0 });
    eq(census(m), "6 points, 6 edges, 1 faces", "");
  });
  it("两张面共着一串两条边，只选其中一条：整串和中间的点都去掉（以前中层并两张面在这里拒）", () => {
    const m = empty(), A = m.mesh;
    const p = A.addPoints([0, 0, 0, 2, 0, 0, 2, 2, 0, 0, 2, 0, 1, 0, 0, 1, 2, 0, 1, 1, 0]), [c0, c1, c2, c3, m1, m2, c] = p;
    A.buildFaces([[c0, m1, c, m2, c3], [m1, c1, c2, m2, c]]);
    eq(census(m), "7 points, 8 edges, 2 faces", "开始");
    dissolveEdges(A, [A.edgeRowsOfPair(m1, c)[0]]);
    eq(census(m), "4 points, 4 edges, 1 faces", "一张正方形：串两头的点也溶了"); eq(area(A, m), 4, ""); sane(A, m);
  });
  it("边界上的边、没有面的边：不动，交回没改", () => {
    const m = empty(), A = m.mesh, g = grid(A, 1, 1);
    eq(dissolveEdges(A, [g.E(g.P(0, 0), g.P(1, 0))]), false, ""); eq(census(m), "4 points, 4 edges, 1 faces", "");
  });
  it("2 × 2 的十字全选：并成一张，中心和四边中间的点都没了", () => {
    const m = empty(), A = m.mesh, g = grid(A, 2, 2), C = g.P(1, 1);
    dissolveEdges(A, [g.E(C, g.P(1, 0)), g.E(C, g.P(2, 1)), g.E(C, g.P(1, 2)), g.E(C, g.P(0, 1))]);
    eq(census(m), "4 points, 4 edges, 1 faces", ""); eq(area(A, m), 4, ""); sane(A, m);
  });
});

describe("溶解点（bmo_dissolve_verts_exec）", () => {
  it("2 × 2 的中心：四张并成一张八边形，四边中间的点留着", () => {
    const m = empty(), A = m.mesh, g = grid(A, 2, 2);
    eq(dissolveVerts(A, [g.P(1, 1)]), true, "");
    eq(census(m), "8 points, 8 edges, 1 faces", ""); eq(area(A, m), 4, ""); sane(A, m);
  });
  it("边中间多出来的点（正好两条边）：去掉，两条边并成一条", () => {
    const m = empty(), A = m.mesh, p = A.addPoints([0, 0, 0, 1, 0, 0, 2, 0, 0, 2, 1, 0, 0, 1, 0]);
    A.buildFaces([p]);
    dissolveVerts(A, [p[1]]);
    eq(census(m), "4 points, 4 edges, 1 faces", ""); eq(area(A, m), 2, ""); sane(A, m);
  });
  it("use_face_split：先把中心从四张面上切成尖，溶完中间是一张菱形，四个角各留一张三角形", () => {
    const m = empty(), A = m.mesh, g = grid(A, 2, 2);
    dissolveVerts(A, [g.P(1, 1)], { faceSplit: true });
    eq(census(m), "8 points, 12 edges, 5 faces", "外圈 8 条 + 4 条切口"); eq(area(A, m), 4, ""); sane(A, m);
    eq(liveFaces(A, m).map((f) => A.ringPoints(f).length).sort().join(), "3,3,3,3,4", "");
  });
  it("边界上的点：默认隔着里面那条边并过去；use_boundary_tear = 把这个角撕掉", () => {
    const a = empty(), A = a.mesh, g = grid(A, 2, 1);
    dissolveVerts(A, [g.P(1, 1)]);
    eq(census(a), "5 points, 5 edges, 1 faces", "不撕：并成一张，下边中间那个点留着"); eq(area(A, a), 2, ""); sane(A, a);
    const b = empty(), B = b.mesh, h = grid(B, 2, 1);
    dissolveVerts(B, [h.P(1, 1)], { boundaryTear: true });
    eq(census(b), "5 points, 6 edges, 2 faces", "撕：剩两张三角形"); eq(area(B, b), 1, "少了一半"); sane(B, b);
  });
  it("没有面的：孤立的点清掉；线中间的点去掉、两段并成一段（同 Blender）", () => {
    const m = empty(), A = m.mesh, p = A.addPoints([0, 0, 0, 1, 0, 0, 2, 0, 0, 5, 5, 5]);
    A.addEdges([[p[0], p[1]], [p[1], p[2]]]);
    eq(dissolveVerts(A, [p[3]]), true, "孤立的点没有边：末尾清掉"); eq(census(m), "3 points, 2 edges, 0 faces", "");
    eq(dissolveVerts(A, [p[1]]), true, ""); eq(census(m), "2 points, 1 edges, 0 faces", "线并成一段");
    eq(A.edgeRowsOfPair(p[0], p[2]).length, 1, "");
  });
});

describe("溶解面（bmo_dissolve_faces_exec）", () => {
  it("2 × 2 四张：并成一张，里面的点和边没了；use_verts 再把四边中间的点溶掉", () => {
    const a = empty(), A = a.mesh, g = grid(A, 2, 2);
    const out = dissolveFaces(A, g.faces);
    eq(out.length, 1, "一片"); eq(census(a), "8 points, 8 edges, 1 faces", ""); eq(area(A, a), 4, ""); sane(A, a);
    const b = empty(), B = b.mesh, h = grid(B, 2, 2);
    dissolveFaces(B, h.faces, { useVerts: true });
    eq(census(b), "4 points, 4 edges, 1 faces", "四个角本来就只有两条边：不溶"); eq(area(B, b), 4, ""); sane(B, b);
  });
  it("不挨着的两片各并各的；单独一张不动", () => {
    const m = empty(), A = m.mesh, g = grid(A, 5, 1);
    const out = dissolveFaces(A, [g.F(0, 0), g.F(1, 0), g.F(3, 0), g.F(4, 0)]);
    eq(out.length, 2, "两片"); eq(census(m), "12 points, 14 edges, 3 faces", "各少一条中间的边"); eq(area(A, m), 5, ""); sane(A, m);
    eq(dissolveFaces(A, [g.F(2, 0)]).length, 0, "一张面不成片");
  });
  it("围着洞的一圈：外沿连不成一圈，这一片不并（同 Blender），什么都不动", () => {
    const m = empty(), A = m.mesh, g = grid(A, 3, 3, (i, j) => i === 1 && j === 1);
    eq(A.whyNotJoinFaceRegion(g.faces), "badBoundary", "");
    eq(dissolveFaces(A, g.faces).length, 0, ""); eq(census(m), "16 points, 24 edges, 8 faces", "");
  });
  it("只在一个角上碰着的两张：不是一片", () => {
    const m = empty(), A = m.mesh, g = grid(A, 2, 2);
    eq(dissolveFaces(A, [g.F(0, 0), g.F(1, 1)]).length, 0, ""); eq(census(m), "9 points, 12 edges, 4 faces", "");
  });
});

describe("中层：并一片面（BM_faces_join）", () => {
  it("方向不一致的两张：照留下的那张的方向", () => {
    const m = empty(), A = m.mesh, p = A.addPoints([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 2, 0, 0, 2, 1, 0]);
    const { faces } = A.buildFaces([[p[0], p[1], p[2], p[3]], [p[1], p[2], p[5], p[4]]]);   // 后一张朝下
    const [f] = A.joinFaceRegions([faces]);
    eq(f, faces[0], "留行小的"); eq(census(m), "6 points, 6 edges, 1 faces", ""); eq(area(A, m), 2, ""); sane(A, m);
  });
  it("并成的和别的面同一圈点：留本来就在的那张，说一句", () => {
    const m = empty(), A = m.mesh, p = A.addPoints([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]);
    const { faces } = A.buildFaces([[p[0], p[1], p[2]], [p[0], p[2], p[3]], [p[0], p[1], p[2], p[3]]]);
    const [f] = A.joinFaces([A.edgeRowsOfPair(p[0], p[2])[0]]);
    eq(f, faces[2], "交回本来就在的那张四边面"); eq(census(m), "4 points, 4 edges, 1 faces", "");
    eq(m.book.comments.map((c) => c.code).join(), "joinFaces.duplicate", "");
  });
});
