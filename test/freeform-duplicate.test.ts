// test/freeform-duplicate.test.ts —— 复制（Blender 的 Duplicate：bmo_duplicate_exec / MESH_OT_duplicate / MESH_OT_duplicate_move）。
// created 2026-12-02 by Claude Fable 5.2。算法在内存版上跑；命令在文档上跑（选区、Active Selection、列照抄、挪多少、一步撤销）。数是照 Blender 的源码手算的（不跑 Blender）。
import { describe, it, eq } from "./runner.mjs";
import { createDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, STANDARD_UNSTAMPED, type Document } from "../src/document-model/document/index.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { openInMemory } from "../src/freeform/kernel/edit-mesh-in-memory.ts";
import { meshViewOf } from "../src/freeform/kernel/edit-mesh-on-asset.ts";
import type { EditMesh } from "../src/freeform/kernel/edit-mesh.ts";
import { duplicate } from "../src/freeform/ops/duplicate.ts";
import { selectedElements } from "../lib/editor-scene/index.ts";
import { activeSelectionOf } from "../src/document-model/geometry-type/index.ts";
import { runAny, lastSaidOf } from "./document-walk-kit.ts";   // 元婴返工工单第 6 刀：mesh.* 经 APIRegistry（照名字分路）

const J = (v: unknown) => JSON.stringify(v);
const empty = () => openInMemory({ points: [], edges: [], faces: [], faceCorners: [], corners: [] });
function census(m: ReturnType<typeof empty>): string {
  const s = m.now(), n = (xs: readonly unknown[]) => xs.filter((x) => x !== null).length;
  return `${n(s.points)} points, ${n(s.edges)} edges, ${n(s.faces)} faces`;
}
function cube(A: EditMesh) {
  const p = A.addPoints([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1]);
  const R = (...i: number[]) => i.map((k) => p[k]);
  const { faces } = A.buildFaces([R(0, 3, 2, 1), R(4, 5, 6, 7), R(0, 1, 5, 4), R(1, 2, 6, 5), R(2, 3, 7, 6), R(3, 0, 4, 7)]);
  return { p, faces };
}

describe("复制的算法（bmo_duplicate_exec）", () => {
  it("方块的顶面：多 4 个点、4 条边、1 张面；抄出来的叠在原处、和原来的不连着；原来的一格不动", () => {
    const m = empty(), A = m.mesh, { p, faces } = cube(A), before = J(m.now());
    const r = duplicate(A, { faces: [faces[1]], edges: [], points: [] });
    eq(census(m), "12 points, 16 edges, 7 faces", "多出一张面和它的点、边");
    eq(J(r.points.sources), J([p[4], p[5], p[6], p[7]]), "面带上它的一圈点，照环的先后");
    eq(r.edges.sources.length, 4, "面带上它的一圈边");
    eq(J(r.faces.sources), J([faces[1]]), "面");
    const now = m.now();
    eq(J({ ...now, points: now.points.slice(0, 8), edges: now.edges.slice(0, 12), faces: now.faces.slice(0, 6), faceCorners: now.faceCorners.slice(0, 6), corners: now.corners.slice(0, 24) }), before, "原来的行一格没动");
    eq(J(A.ringPoints(r.faces.copies[0])), J(r.points.copies), "新面的一圈 = 新点，绕向和原面一样");
    r.points.copies.forEach((c, i) => eq(J(A.pointAt(c)), J(A.pointAt(r.points.sources[i])), "新点叠在老点上"));
    for (const c of r.points.copies) eq(A.edgesOfPoint(c).length, 2, "新点只连着新边（和原来的不连着）");
    for (const e of r.edges.copies) eq(A.facesOnPair(...A.edgePoints(e)).length, 1, "新边上只有新面");
  });
  it("给了面又给了它的边和点：不重复抄；新行的先后 = 点（给的点 → 边带的 → 面带的）、边（给的边 → 面带的）", () => {
    const m = empty(), A = m.mesh, { p, faces } = cube(A);
    const e = A.edgeRowsOfPair(p[5], p[6])[0];
    const r = duplicate(A, { faces: [faces[1]], edges: [e], points: [p[7]] });
    eq(census(m), "12 points, 16 edges, 7 faces", "和只给面一样多");
    eq(J(r.points.sources), J([p[7], ...A.edgePoints(e), p[4]]), "给的点在前，再是给的边的两头（照边写的先后），再是面上剩下的");
    eq(r.edges.sources[0], e, "给的边在前");
  });
  it("没有面的边、单独的点：照样抄；边写的先后不变", () => {
    const m = empty(), A = m.mesh, p = A.addPoints([0, 0, 0, 1, 0, 0, 5, 5, 5]);
    const e = A.addEdges([[p[1], p[0]]]).rows[0];
    const r = duplicate(A, { faces: [], edges: [e], points: [p[2]] });
    eq(census(m), "6 points, 2 edges, 0 faces", "一条边、一个点各抄一份");
    const map = new Map(r.points.sources.map((s, i) => [s, r.points.copies[i]] as const));
    eq(J(A.edgePoints(r.edges.copies[0])), J([map.get(p[1]), map.get(p[0])]), "裸线：两头的先后和原来的一样");
  });
  it("边界上的边单独抄（use_edge_flip_from_face）：原来那张面顺着这条边写的先后走 = 抄出来的两头倒过来写；反着走 = 不倒", () => {
    const m = empty(), A = m.mesh, p = A.addPoints([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]);
    A.buildFaces([p]);
    for (const e of [0, 1, 2, 3].map((i) => A.edgeRowsOfPair(p[i], p[(i + 1) % 4])[0])) {
      const [a, b] = A.edgePoints(e), ring = A.ringPoints(A.facesOnPair(a, b)[0]), along = ring[(ring.indexOf(a) + 1) % ring.length] === b;
      const r = duplicate(A, { faces: [], edges: [e], points: [] }), map = new Map(r.points.sources.map((s, i) => [s, r.points.copies[i]] as const));
      eq(J(A.edgePoints(r.edges.copies[0])), J(along ? [map.get(b), map.get(a)] : [map.get(a), map.get(b)]), `边 ${e}`);
    }
  });
  it("两张面中间的边：不倒（只有正好一张面的边才看面的绕向）", () => {
    const m = empty(), A = m.mesh, { p } = cube(A), e = A.edgeRowsOfPair(p[4], p[5])[0], [a, b] = A.edgePoints(e);
    const r = duplicate(A, { faces: [], edges: [e], points: [] }), map = new Map(r.points.sources.map((s, i) => [s, r.points.copies[i]] as const));
    eq(J(A.edgePoints(r.edges.copies[0])), J([map.get(a), map.get(b)]), "和原来的一样");
  });
});

describe("复制的命令（mesh.duplicate / mesh.duplicate_move）", () => {
  const G = "00000000-0000-4000-8000-000000000001";
  const BOX = { kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] };
  function boxDoc(): Document {
    let n = 0;
    const d = createDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS], unstamped: STANDARD_UNSTAMPED, devChecks: true });
    runAny(d, [{ name: "document.asset.add", args: { asset: G, type: "definitions", properties: { name: { value: "box" }, geometry_type: { value: "mesh" } } } }, { name: "mesh.add_primitive", args: { asset: G, ...BOX } }]);
    return d;
  }
  const run = (d: Document, name: string, args: Record<string, unknown>) => runAny(d, [{ name, args: { asset: G, ...args } }]);
  const count = (d: Document) => (["point", "edge", "face"] as const).map((k) => d.reader.table(G, k)!.count).join("/");
  const sel = (d: Document) => (["point", "edge", "face"] as const).map((k) => selectedElements(d.reader, G, k).length).join("/");

  it("mesh.duplicate 一张面：8/12/6 → 12/16/7；先全不选，再选上抄出来的点、边、面；Active Selection 跟到抄出来的那一个", () => {
    const d = boxDoc(), v = meshViewOf(d.reader, G)!;
    eq(count(d), "8/12/6", "方块");
    const f = 0, e = v.cornerEdge(v.ringCorners(f)[0]);
    run(d, "mesh.select_loop", { edge: e });   // 选上一圈边，点中的那条成为 Active Selection
    eq(J(activeSelectionOf(d.reader, G)), J({ domain: "edge", row: e }), "Active Selection = 点中的那条边");
    run(d, "mesh.duplicate", { faces: [f] });
    eq(count(d), "12/16/7", "多 4 个点、4 条边、1 张面");
    eq(sel(d), "4/4/1", "选区 = 抄出来的全部（原来选着的那一圈边清掉了）");
    const newFace = selectedElements(d.reader, G, "face")[0], v2 = meshViewOf(d.reader, G)!;
    eq(newFace >= 6, true, "选着的面是新长的");
    const act = activeSelectionOf(d.reader, G);
    eq(act?.domain, "edge", "Active Selection 还是一条边");
    eq(v2.ringCorners(newFace).map((c) => v2.cornerEdge(c)).includes(act!.row), true, "它跟到了新面上抄出来的那条边");
    d.undo();
    eq(count(d), "8/12/6", "一步撤销回到方块");
    eq(J(activeSelectionOf(d.reader, G)), J({ domain: "edge", row: e }), "Active Selection 也回来了");
  });
  it("Active Selection 指着的不在给的里面：它不再选中，清空", () => {
    const d = boxDoc(), v = meshViewOf(d.reader, G)!, e = v.cornerEdge(v.ringCorners(0)[0]);
    run(d, "mesh.select_loop", { edge: e });
    const other = [1, 2, 3, 4, 5].find((f) => !v.ringCorners(f).some((c) => v.cornerEdge(c) === e))!;
    run(d, "mesh.duplicate", { faces: [other] });
    eq(activeSelectionOf(d.reader, G), null, "清空了");
  });
  it("mesh.duplicate_move：抄出来的点挪 value，原来的不动；边上的标记照抄", () => {
    const d = boxDoc(), v = meshViewOf(d.reader, G)!, f = 0, ring = v.ringPoints(f), e = v.cornerEdge(v.ringCorners(f)[0]);
    run(d, "mesh.set_edge_marks", { edges: [e], mark: "uv_seam", on: true });
    const before = ring.map((p) => v.pointAt(p).slice());
    run(d, "mesh.duplicate_move", { faces: [f], value: [0.25, 0, 2] });
    const v2 = meshViewOf(d.reader, G)!, nf = selectedElements(d.reader, G, "face")[0], nr = v2.ringPoints(nf);
    eq(J(ring.map((p) => v2.pointAt(p))), J(before), "原来的点没动");
    nr.forEach((p, i) => { const a = v2.pointAt(p), b = before[i]; eq(J([a[0] - b[0], a[1] - b[1], a[2] - b[2]].map((x) => Math.round(x * 1e6) / 1e6)), J([0.25, 0, 2]), "新点 = 老点 + value"); });
    const seam = d.reader.table(G, "edge")!.column("uv_seam");
    const copies = v2.ringCorners(nf).map((c) => v2.cornerEdge(c));
    eq(copies.filter((x) => seam[x] === 1).length, 1, "新面的一圈边里正好一条带着接缝");
    eq(seam[e], 1, "原来那条的接缝还在");
  });
  it("做完选上新长的（照 Blender，2026-12-02）：新建基本体 = 先全不选、再选上新的；造面 = 新面连它的边和点选上", () => {
    const d = boxDoc();
    eq(sel(d), "8/12/6", "新建的方块整只选着");
    run(d, "mesh.add_primitive", { kind: "plane", frame: { o: [3, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 0] });
    eq(count(d), "12/16/7", "多了一张平面"); eq(sel(d), "4/4/1", "选区换成新的那张平面");
    // 删掉平面的面，剩一圈边；全不选之后拿这一圈边造面
    const f = selectedElements(d.reader, G, "face")[0], ring = selectedElements(d.reader, G, "edge");
    run(d, "mesh.delete_elements", { faces: [f], only: true });
    for (const k of ["point", "edge", "face"] as const) { const rows = selectedElements(d.reader, G, k); if (rows.length) run(d, "document.asset.set_attribute_values", { domain: k, attribute: "selected", indices: rows, values: rows.map(() => 0) }); }
    eq(sel(d), "0/0/0", "全不选");
    run(d, "mesh.make_edge_face", { edges: ring });
    eq(sel(d), "4/4/1", "造出来的面连它的一圈边和点选上了");
  });
  it("什么都没给 = 说一句 tooFewElements，一格不动", () => {
    const d = boxDoc();
    run(d, "mesh.duplicate", {});
    eq(lastSaidOf(d).map((c) => c.code).join(), "tooFewElements", "说了一句");
    eq(count(d), "8/12/6", "没动");
  });
});
