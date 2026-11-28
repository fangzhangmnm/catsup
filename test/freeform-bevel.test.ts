// test/freeform-bevel.test.ts —— 倒角（倒边、倒点）：上岸表第 12 件。
// created 2026-11-28 by Claude Opus 5.5。在内存版上跑同一个中层；数是手算的（不跑 Blender）。
import { describe, it, eq } from "./runner.mjs";
import { openInMemory } from "../src/freeform/kernel/edit-mesh-in-memory.ts";
import type { EditMesh } from "../src/freeform/kernel/edit-mesh.ts";
import { bevelEdges, bevelVerts } from "../src/freeform/ops/bevel.ts";

const empty = () => openInMemory({ points: [], edges: [], faces: [], faceCorners: [], corners: [] });
function census(m: ReturnType<typeof empty>): string {
  const s = m.now(), n = (xs: readonly unknown[]) => xs.filter((x) => x !== null).length;
  return `${n(s.points)} points, ${n(s.edges)} edges, ${n(s.faces)} faces`;
}
/** 封闭、绕向一致：每条活着的边两张面、两张面在它上面反着走。 */
function closedConsistent(A: EditMesh, m: ReturnType<typeof empty>): string {
  const bad: string[] = [];
  m.now().edges.forEach((e, i) => {
    if (e === null || !A.edgeAlive(i)) return;
    const [a, b] = A.edgePoints(i), fs = A.facesOnPair(a, b);
    if (fs.length !== 2) { bad.push(`${a}-${b}:${fs.length}`); return; }
    const dir = (f: number) => { const r = A.ringPoints(f), k = r.indexOf(a); return r[(k + 1) % r.length] === b; };
    if (dir(fs[0]) === dir(fs[1])) bad.push(`${a}-${b}:same`);
  });
  return bad.join(" ") || "ok";
}
function cube(A: EditMesh) {
  const p = A.addPoints([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1]);
  const R = (...i: number[]) => i.map((k) => p[k]);
  const { faces } = A.buildFaces([R(0, 3, 2, 1), R(4, 5, 6, 7), R(0, 1, 5, 4), R(1, 2, 6, 5), R(2, 3, 7, 6), R(3, 0, 4, 7)]);
  return { p, faces };
}
const e = (A: EditMesh, a: number, b: number) => A.edgeRowsOfPair(a, b)[0];

describe("倒边", () => {
  it("方块的一条边、一段：多一张倒角带，两头各一个点变两个，还是封闭的", () => {
    const m = empty(), A = m.mesh, { p } = cube(A);
    const r = bevelEdges(A, [e(A, p[4], p[5])], 0.1, 1);
    eq(r.faces.length, 1, "一张倒角带"); eq(r.clamped, false, "没夹");
    eq(census(m), "10 points, 15 edges, 7 faces", "8 − 2 + 4 点；12 − 1 + 4 边；6 + 1 面");
    eq(closedConsistent(A, m), "ok", "封闭、绕向一致");
  });
  it("方块一个角上的三条边：三条倒角带 + 角上一张三角形", () => {
    const m = empty(), A = m.mesh, { p } = cube(A);
    const r = bevelEdges(A, [e(A, p[6], p[2]), e(A, p[6], p[5]), e(A, p[6], p[7])], 0.1, 1);
    eq(r.faces.length, 4, "三条带 + 一张补片");
    eq(closedConsistent(A, m), "ok", "封闭、绕向一致");
    eq(census(m), "13 points, 21 edges, 10 faces", "角上 3 个交点 + 三个远端各 2 个滑点；欧拉数还是 2");
  });
  it("一条边、三段圆角：三张带，中间两条纵向边交回去（胶水写平滑）", () => {
    const m = empty(), A = m.mesh, { p } = cube(A);
    const r = bevelEdges(A, [e(A, p[4], p[5])], 0.2, 3);
    eq(r.faces.length, 3, "三张带"); eq(r.smoothEdges.length, 2, "两条中间边");
    eq(closedConsistent(A, m), "ok", "封闭、绕向一致");
  });
  it("太宽：夹住并说出来；网格边缘上的边跳过", () => {
    const m = empty(), A = m.mesh, { p } = cube(A);
    const r = bevelEdges(A, [e(A, p[4], p[5])], 5, 1);
    eq(r.clamped, true, "夹了"); eq(r.width < 0.5, true, "夹到边长一半以内");
    const m2 = empty(), A2 = m2.mesh, q = A2.addPoints([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]); A2.buildFaces([q]);
    const r2 = bevelEdges(A2, [e(A2, q[0], q[1])], 0.1, 1);
    eq([r2.skipped, r2.faces.length].join(), "1,0", "只有一张面的边跳过");
  });
});
describe("倒点", () => {
  it("方块的一个角：三条边各切一刀、角上一张三角形", () => {
    const m = empty(), A = m.mesh, { p } = cube(A);
    const r = bevelVerts(A, [p[6]], 0.2);
    eq(r.faces.length, 1, "一张补片");
    eq(census(m), "10 points, 15 edges, 7 faces", "8 − 1 + 3 点；12 + 3 边；6 + 1 面");
    eq(closedConsistent(A, m), "ok", "封闭、绕向一致");
  });
  it("一条边两头都倒：两刀都在这条边上，中间那一截留着", () => {
    const m = empty(), A = m.mesh, { p } = cube(A);
    const r = bevelVerts(A, [p[5], p[6]], 0.2);
    eq(r.faces.length, 2, "两张补片");
    eq(closedConsistent(A, m), "ok", "封闭、绕向一致");
    eq(census(m), "12 points, 18 edges, 8 faces", "欧拉数还是 2");
  });
});
