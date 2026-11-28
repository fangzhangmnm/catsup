// test/freeform-mid-blender.test.ts —— 中层五个现成动作照 Blender 核对时改的三处（上岸表第 11 件，2026-11-28）。
// created 2026-11-28 by Claude Opus 5.5。在内存版上跑同一个中层（写在表上的那一份由公共乱走对拍）。
// 对照：Blender 4.5.0 bmo_dissolve.cc bm_vert_collapse_edge_and_merge → BM_vert_collapse_edge(…, kill_degenerate_faces = true, kill_duplicate_faces = true)；
//       bmo_removedoubles.cc remdoubles_splitface / remdoubles_createface。
import { describe, it, eq } from "./runner.mjs";
import { openInMemory } from "../src/freeform/kernel/edit-mesh-in-memory.ts";

const empty = () => openInMemory({ points: [], edges: [], faces: [], faceCorners: [], corners: [] });
function census(m: ReturnType<typeof empty>): string {
  const s = m.now(), n = (xs: readonly unknown[]) => xs.filter((x) => x !== null).length;
  return `${n(s.points)} points, ${n(s.edges)} edges, ${n(s.faces)} faces`;
}

describe("中层照 Blender（2026-11-28）", () => {
  it("并边：三角形上的点溶掉——剩两个角的面删掉、那两条边并进对边，记一句", () => {
    const m = empty(), A = m.mesh;
    // 三角 0 1 2 挨着四边 0 2 3 4 的那条边是 0–2；点 1 只连 0、2 两条边
    const p = A.addPoints([0, 0, 0, 1, -1, 0, 2, 0, 0, 2, 1, 0, 0, 1, 0]);
    const { faces } = A.buildFaces([[p[0], p[1], p[2]], [p[0], p[2], p[3], p[4]]]);
    eq(A.whyNotJoinEdges(p[1]), "", "以前拒（inTriangle），现在并得了");
    const [e] = A.joinEdges([p[1]]);
    eq(census(m), "4 points, 4 edges, 1 faces", "三角形没了，点 1 和它的两条边没了");
    eq(A.faceAlive(faces[0]), false, "三角形删了");
    eq(A.faceAlive(faces[1]), true, "四边面还在");
    eq(A.edgePoints(e).slice().sort().join(), [p[0], p[2]].sort().join(), "交回的是 0–2 那条");
    eq(JSON.stringify(m.book.comments), JSON.stringify([{ code: "joinEdges.facesGone", point: p[1], degenerate: 1, duplicate: 0 }]), "说了一句");
  });

  it("并边：溶掉之后和别的面同一圈点——改过的那张删掉", () => {
    const m = empty(), A = m.mesh;
    // 面 A = 0 1 2 3（点 1 在 0、2 中间），面 B = 0 2 3（已有的三角，和 A 去掉 1 之后同一圈点）
    const p = A.addPoints([0, 0, 0, 1, 0, 0, 2, 0, 0, 1, 1, 0]);
    const { faces } = A.buildFaces([[p[0], p[1], p[2], p[3]], [p[0], p[2], p[3]]]);
    eq(A.whyNotJoinEdges(p[1]), "", "点 1 只连两条边");
    A.joinEdges([p[1]]);
    eq(A.faceAlive(faces[0]), false, "改过的 A 删了");
    eq(A.faceAlive(faces[1]), true, "原来就在的 B 留着");
    eq(census(m), "3 points, 3 edges, 1 faces", "");
    eq(m.book.comments.map((c) => `${c.degenerate}/${c.duplicate}`).join(), "0/1", "说了一句：重复的一张");
  });

  it("焊点：环上两处焊到同一个点、那个点本来就在这张面上——剪成两张（不变）", () => {
    const m = empty(), A = m.mesh;
    // 六边形 0..5，把 3 焊到 0（不相邻）：剪成 0 1 2 3→0 和 0 4 5 两圈
    const p = A.addPoints([0, 0, 0, 1, -1, 0, 2, -1, 0, 3, 0, 0, 2, 1, 0, 1, 1, 0]);
    A.buildFaces([p]);
    const { goneFaces } = A.weldPoints([{ points: [p[0], p[3]], to: "first" }]);
    eq(goneFaces.length, 0, "没有面没了");
    eq(census(m), "5 points, 6 edges, 2 faces", "剪成两张三角");
  });

  it("焊点：环上两处焊到同一个点、那个点本来不在这张面上——做不出这张面，删掉（selfTouch）", () => {
    const m = empty(), A = m.mesh;
    // 六边形 0..5，另有一个孤立的点 6；把 1 和 4 一起焊到 6
    const p = A.addPoints([0, 0, 0, 1, -1, 0, 2, -1, 0, 3, 0, 0, 2, 1, 0, 1, 1, 0, 9, 9, 9]);
    const { faces } = A.buildFaces([p.slice(0, 6)]);
    const { goneFaces } = A.weldPoints([{ points: [p[6], p[1], p[4]], to: "first" }]);
    eq(goneFaces.map((g) => `${g.face}:${g.why}`).join(), `${faces[0]}:selfTouch`, "这张面没了，原因是 selfTouch");
    eq(A.faceAlive(faces[0]), false, "");
  });
});
