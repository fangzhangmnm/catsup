// test/freeform-loop-cut.test.ts —— 细分边 + 环切（照 Blender 的 bmo_subdivide_edges_exec / BMW_EDGERING / loopcut_slide；上岸表第 13 件）。
// created 2026-11-28 by Claude Opus 5.5。在内存版上跑同一个中层；数是手算的。
import { describe, it, eq } from "./runner.mjs";
import { openInMemory } from "../src/freeform/kernel/edit-mesh-in-memory.ts";
import type { EditMesh } from "../src/freeform/kernel/edit-mesh.ts";
import { subdivideEdges } from "../src/freeform/ops/subdivide-edges.ts";
import { edgeRing, loopCut } from "../src/freeform/ops/loop-cut.ts";

const empty = () => openInMemory({ points: [], edges: [], faces: [], faceCorners: [], corners: [] });
function census(m: ReturnType<typeof empty>): string {
  const s = m.now(), n = (xs: readonly unknown[]) => xs.filter((x) => x !== null).length;
  return `${n(s.points)} points, ${n(s.edges)} edges, ${n(s.faces)} faces`;
}
const r6 = (x: number) => Math.round(x * 1e6) / 1e6 + 0;
/** 一个方块：八个点、六张朝外的面。 */
function cube(A: EditMesh) {
  const p = A.addPoints([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1]);
  const R = (...i: number[]) => i.map((k) => p[k]);
  const { faces } = A.buildFaces([R(0, 3, 2, 1), R(4, 5, 6, 7), R(0, 1, 5, 4), R(1, 2, 6, 5), R(2, 3, 7, 6), R(3, 0, 4, 7)]);
  return { p, faces };
}
/** n × n 格子的平面（z = 0），点 (n + 1)²。 */
function grid(A: EditMesh, n: number) {
  const xyz: number[] = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) xyz.push(i, j, 0);
  const p = A.addPoints(xyz), id = (i: number, j: number) => p[j * (n + 1) + i], rings: number[][] = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) rings.push([id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)]);
  A.buildFaces(rings);
  return { id };
}
const edge = (A: EditMesh, a: number, b: number) => A.edgeRowsOfPair(a, b)[0];
/** 每张活着的面几个角，排好。 */
function faceSizes(A: EditMesh, m: ReturnType<typeof empty>): string {
  const s = m.now(), out: number[] = [];
  s.faces.forEach((f, i) => { if (f !== null && A.faceAlive(i)) out.push(A.ringCorners(i).length); });
  return out.sort((x, y) => x - y).join(",");
}

describe("边环（BMW_EDGERING）", () => {
  it("方块的一条竖边：四条竖边一圈", () => {
    const m = empty(), A = m.mesh, { p } = cube(A);
    const ring = edgeRing(A, edge(A, p[0], p[4]));
    eq(ring.length, 4, "四条");
    const want = [[0, 4], [1, 5], [2, 6], [3, 7]].map(([a, b]) => edge(A, p[a], p[b])).sort((x, y) => x - y);
    eq([...ring].sort((x, y) => x - y).join(), want.join(), "正好是四条竖边");
  });
  it("开口的格子：一行走到两头的破口，三条", () => {
    const m = empty(), A = m.mesh, { id } = grid(A, 2);
    const ring = edgeRing(A, edge(A, id(1, 0), id(1, 1)));
    eq(ring.length, 3, "横着穿过下面一行的两张面：三条竖边");
  });
  it("只有线的边：只有它自己", () => {
    const m = empty(), A = m.mesh, p = A.addPoints([0, 0, 0, 1, 0, 0]);
    const { rows } = A.addEdges([[p[0], p[1]]]);
    eq(edgeRing(A, rows[0]).join(), String(rows[0]), "它自己");
  });
});

describe("环切（ringsel_finish）", () => {
  it("方块一刀：腰上一圈，12 点 20 边 10 面，新点在 z = 0.5", () => {
    const m = empty(), A = m.mesh, { p } = cube(A);
    const r = loopCut(A, edge(A, p[0], p[4]));
    eq(census(m), "12 points, 20 edges, 10 faces", "多四个点、八条边、四张面");
    eq(r.inner.points.map((q) => r6(A.pointAt(q)[2])).join(), "0.5,0.5,0.5,0.5", "都在腰上");
    eq(r.inner.edges.length, 4, "连出来的四条（Blender 切完选中的就是这四条）");
    eq(faceSizes(A, m), "4,4,4,4,4,4,4,4,4,4", "全是四边形");
    eq(r.single || r.wire, false, "不是单条");
  });
  it("方块三刀：均分成四段", () => {
    const m = empty(), A = m.mesh, { p } = cube(A);
    const r = loopCut(A, edge(A, p[0], p[4]), { cuts: 3 });
    eq(census(m), "20 points, 36 edges, 18 faces", "12 个新点、24 条新边、12 张新面");
    const zs = [...new Set(r.inner.points.map((q) => r6(A.pointAt(q)[2])))].sort();
    eq(zs.join(), "0.25,0.5,0.75", "三层");
  });
  it("滑：factor = 0.5 = 往起头那条边写的第二个点那边走一半", () => {
    const m = empty(), A = m.mesh, { p } = cube(A);
    const e = edge(A, p[0], p[4]), [first] = A.edgePoints(e);
    const r = loopCut(A, e, { factor: 0.5 });
    const want = A.pointAt(first)[2] === 0 ? 0.75 : 0.25;
    eq(r.inner.points.map((q) => r6(A.pointAt(q)[2])).join(), [want, want, want, want].join(), "整圈一起滑，都在同一高度");
  });
  it("格子里一刀：穿过下面一行两张面，碰到破口停；上面一行不动", () => {
    const m = empty(), A = m.mesh, { id } = grid(A, 2);
    loopCut(A, edge(A, id(1, 0), id(1, 1)));
    eq(census(m), "12 points, 17 edges, 6 faces", "3 个新点、5 条新边（3 半 + 2 连）、2 张新面");
  });
  it("细分边、四条都选 = 填网格（quad_4edge）：一张面变四张，中间一个点", () => {
    const m = empty(), A = m.mesh, p = A.addPoints([0, 0, 0, 2, 0, 0, 2, 2, 0, 0, 2, 0]);
    A.buildFaces([p]);
    const es = [[0, 1], [1, 2], [2, 3], [3, 0]].map(([a, b]) => edge(A, p[a], p[b]));
    subdivideEdges(A, es, { cuts: 1, gridFill: true, corner: "path" });
    eq(census(m), "9 points, 12 edges, 4 faces", "3 × 3 个点");
    eq(faceSizes(A, m), "4,4,4,4", "四张四边形");
  });
  it("平滑：方块上切一刀 smooth = 1，腰上的点往外鼓", () => {
    const m = empty(), A = m.mesh, { p } = cube(A);
    const r = loopCut(A, edge(A, p[0], p[4]), { smooth: 1 });
    const q = r.inner.points[0], at = A.pointAt(q);
    const out = Math.hypot(at[0] - 0.5, at[1] - 0.5);
    eq(out > Math.SQRT1_2 + 1e-6, true, `离中轴 ${r6(out)} > 0.707`);
    eq(r6(at[2]), 0.5, "高度不变（两头法向对称）");
  });
  it("切过的方块再横着切一刀：新环穿过第一刀切出来的面", () => {
    const m = empty(), A = m.mesh, { p } = cube(A);
    loopCut(A, edge(A, p[0], p[4]));
    const before = census(m);
    loopCut(A, edge(A, p[0], p[1]));
    eq(before, "12 points, 20 edges, 10 faces", "第一刀");
    eq(census(m), "18 points, 32 edges, 16 faces", "第二刀竖着绕一圈：六张面各切一刀");
  });
});
