// test/freeform-delete-blender.test.ts —— 删边、删点照 Blender（设计 ai-docs/20261127-freeform-modeling/20261128-delete-like-blender-design.md 第四节新加的四种情形）。
// created 2026-11-28 by Claude Opus 5.5。在内存版上跑同一个中层和删除操作（写在表上的那一份由公共乱走对拍）。
import { describe, it, eq } from "./runner.mjs";
import { openInMemory } from "../src/freeform/kernel/edit-mesh-in-memory.ts";
import type { EditMesh } from "../src/freeform/kernel/edit-mesh.ts";
import { deleteElements } from "../src/freeform/ops/delete.ts";

const empty = () => openInMemory({ points: [], edges: [], faces: [], faceCorners: [], corners: [] });
/** 活着的点、边、面各几个。 */
function census(m: ReturnType<typeof empty>): string {
  const s = m.now(), n = (xs: readonly unknown[]) => xs.filter((x) => x !== null).length;
  return `${n(s.points)} points, ${n(s.edges)} edges, ${n(s.faces)} faces`;
}
const rowOf = (A: EditMesh, a: number, b: number): number => A.edgeRowsOfPair(a, b)[0];

describe("删边、删点照 Blender（2026-11-28）", () => {
  it("孤立的四边面删一条边：剩三条边、四个点", () => {
    const m = empty(), A = m.mesh;
    const p = A.addPoints([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]);
    A.buildFaces([p]);
    deleteElements(A, [], [rowOf(A, p[0], p[1])], []);
    eq(census(m), "4 points, 3 edges, 0 faces", "删边只清孤立的点");
  });

  it("孤立的三角面删一个点：剩对面那一条边、两个点", () => {
    const m = empty(), A = m.mesh;
    const p = A.addPoints([0, 0, 0, 1, 0, 0, 0, 1, 0]);
    A.buildFaces([p]);
    deleteElements(A, [], [], [p[0]]);
    eq(census(m), "2 points, 1 edges, 0 faces", "删点不清理");
    eq(A.edgeRowsOfPair(p[1], p[2]).length, 1, "留下的是对面那条边");
  });

  it("删面：面上一个点另外连着一条人留的没有面的线，那条线和它两头的点都活着", () => {
    const m = empty(), A = m.mesh;
    const p = A.addPoints([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 2, 2, 0]);
    const { faces } = A.buildFaces([p.slice(0, 4)]);
    A.addEdges([[p[2], p[4]]]);
    deleteElements(A, faces, [], []);
    eq(census(m), "2 points, 1 edges, 0 faces", "面的一圈清掉，人留的线留着");
    eq(A.pointAlive(p[2]) && A.pointAlive(p[4]) && A.edgeRowsOfPair(p[2], p[4]).length === 1, true, "线和两头都在");
  });

  it("一条命令当中同一对点两行边，删一行：另一行和它上面的面还在", () => {
    const m = empty(), A = m.mesh;
    const p = A.addPoints([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 2, 0, 0, 2, 1, 0]);
    const { faces } = A.buildFaces([[p[0], p[1], p[2], p[3]], [p[1], p[4], p[5], p[2]]]);
    const e = rowOf(A, p[1], p[2]);
    const c = A.ringCorners(faces[1]).find((x) => A.cornerEdge(x) === e)!;
    const [ne] = A.separateEdges([{ edge: e, corner: c }]);
    eq(A.edgeRowsOfPair(p[1], p[2]).length, 2, "拆完一对点两行边");
    A.deleteEdges([ne]);
    eq(A.faceAlive(faces[0]) && A.edgeAlive(e), true, "另一行和挂在它上面的面还在");
    eq(A.faceAlive(faces[1]), false, "挂在被删那行上的面没了");
  });

  it("中层：一批里重复的、被前一个连带删掉的跳过；不是活的行照旧抛", () => {
    const m = empty(), A = m.mesh;
    const p = A.addPoints([0, 0, 0, 1, 0, 0, 0, 1, 0]);
    A.buildFaces([p]);
    A.deletePoints([p[0], p[1], p[0]]);
    eq(census(m), "1 points, 0 edges, 0 faces", "两个点共用的边只删一次");
    let threw = false;
    try { A.deleteEdges([999]); } catch { threw = true; }
    eq(threw, true, "不是活的边 = 抛");
  });
});
