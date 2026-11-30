// test/freeform-extrude.test.ts —— 挤出（区域）：照 Blender 的 bmo_extrude_face_region（上岸表第 12 件）。
// created 2026-11-28 by Claude Opus 5.5。在内存版上跑同一个中层；数是手算的（不跑 Blender）。
import { describe, it, eq } from "./runner.mjs";
import { openInMemory } from "../src/freeform/kernel/edit-mesh-in-memory.ts";
import type { EditMesh } from "../src/freeform/kernel/edit-mesh.ts";
import { extrudeDirections, extrudeRegion } from "../src/freeform/ops/extrude.ts";

const empty = () => openInMemory({ points: [], edges: [], faces: [], faceCorners: [], corners: [] });
function census(m: ReturnType<typeof empty>): string {
  const s = m.now(), n = (xs: readonly unknown[]) => xs.filter((x) => x !== null).length;
  return `${n(s.points)} points, ${n(s.edges)} edges, ${n(s.faces)} faces`;
}
/** 每条活着的边上挂几张面，排好；封闭的流形 = 全是 2。 */
function perEdge(A: EditMesh, m: ReturnType<typeof empty>): string {
  const out: number[] = [];
  m.now().edges.forEach((e, i) => { if (e !== null && A.edgeAlive(i)) { const [a, b] = A.edgePoints(i); out.push(A.facesOnPair(a, b).length); } });
  return out.sort().join("");
}
/** 每条有两张面的边上，两张面绕向相反（法向一致）。 */
function consistent(A: EditMesh, m: ReturnType<typeof empty>): boolean {
  let ok = true;
  m.now().edges.forEach((e, i) => {
    if (e === null || !A.edgeAlive(i)) return;
    const [a, b] = A.edgePoints(i), fs = A.facesOnPair(a, b);
    if (fs.length !== 2) return;
    const dir = (f: number) => { const r = A.ringPoints(f), k = r.indexOf(a); return r[(k + 1) % r.length] === b; };
    if (dir(fs[0]) === dir(fs[1])) ok = false;
  });
  return ok;
}
function cube(A: EditMesh) {
  const p = A.addPoints([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1]);
  const R = (...i: number[]) => i.map((k) => p[k]);
  const { faces } = A.buildFaces([R(0, 3, 2, 1), R(4, 5, 6, 7), R(0, 1, 5, 4), R(1, 2, 6, 5), R(2, 3, 7, 6), R(3, 0, 4, 7)]);
  return { p, faces };
}
const lift = (A: EditMesh, rows: readonly number[], dz: number) => { const at = new Float64Array(3 * rows.length); A.pointsAt(rows, at); for (let i = 0; i < rows.length; i++) at[3 * i + 2] += dz; A.movePoints(rows, at); };

describe("挤出（bmo_extrude_face_region）", () => {
  it("一张孤零零的面 = 不删原来的、翻过来当底：封闭的盒子，绕向一致", () => {
    const m = empty(), A = m.mesh, p = A.addPoints([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]);
    const f = A.buildFaces([p]).faces[0];
    const r = extrudeRegion(A, { faces: [f], edges: [], points: [] });
    lift(A, r.copies, 1);
    eq(r.deletedOriginal, false, "没删原来的");
    eq(census(m), "8 points, 12 edges, 6 faces", "一个盒子");
    eq(perEdge(A, m), "222222222222", "每条边两张面");
    eq(consistent(A, m), true, "绕向一致");
    eq(A.ringPoints(f).join(), [p[3], p[2], p[1], p[0]].join(), "原来的面翻过来了（行不变，第一个角 = 原来的最后一个）");
  });
  it("方块的顶面 = 删原来的：顶面换成复制出来的那张，一圈四张侧面，还是封闭的", () => {
    const m = empty(), A = m.mesh, { faces } = cube(A);
    const r = extrudeRegion(A, { faces: [faces[1]], edges: [], points: [] });
    lift(A, r.copies, 1);
    eq(r.deletedOriginal, true, "删了原来的");
    eq(A.faceAlive(faces[1]), false, "原来的顶面没了");
    eq(r.sides.length, 4, "四张侧面");
    eq(census(m), "12 points, 20 edges, 10 faces", "高了一截的方块");
    eq(perEdge(A, m), "22222222222222222222", "封闭");
    eq(consistent(A, m), true, "绕向一致");
  });
  it("两张相邻的面一起挤 = 区域：中间那条边不长侧面、原来的删掉", () => {
    const m = empty(), A = m.mesh, { faces } = cube(A);
    const r = extrudeRegion(A, { faces: [faces[1], faces[2]], edges: [], points: [] });
    eq(r.sides.length, 6, "外圈六条边各一张");
    eq(consistent(A, m), true, "绕向一致");
    eq(perEdge(A, m).replace(/2/g, ""), "", "还是封闭的（原地挤，几何叠着，拓扑照样封闭）");
  });
  it("只挤一条孤立的边 = 一张四边形；只挤一个孤立的点 = 一条线", () => {
    const m = empty(), A = m.mesh, p = A.addPoints([0, 0, 0, 1, 0, 0, 5, 5, 5]);
    const e = A.addEdges([[p[0], p[1]]]).rows[0];
    const r = extrudeRegion(A, { faces: [], edges: [e], points: [p[2]] });
    eq(r.sides.length, 1, "一张四边形");
    eq(r.wires.length, 1, "一条线");
    eq(census(m), "6 points, 5 edges, 1 faces", "边：4 点 4 边 1 面；点：2 点 1 边");
  });
  it("挤方块的一条边（两边都是面）= 一张四边形，原来的都不删", () => {
    const m = empty(), A = m.mesh, { p } = cube(A);
    const e = A.edgeRowsOfPair(p[4], p[5])[0];
    const r = extrudeRegion(A, { faces: [], edges: [e], points: [] });
    eq(r.deletedOriginal, true, "Blender 的 delorig 是真，但没有要删的");
    eq(census(m), "10 points, 15 edges, 7 faces", "多两个点、三条边（复制的一条 + 两条竖的）、一张面");
  });
  it("方向：面 = 法向；孤立的点 = +Z", () => {
    const m = empty(), A = m.mesh, { faces } = cube(A), q = A.addPoints([9, 9, 9]);
    const d = extrudeDirections(A, { faces: [faces[1]], edges: [], points: [] });
    eq([...d.values()].map((v) => v.dir.join()).join(";"), "0,0,1;0,0,1;0,0,1;0,0,1", "顶面朝上");
    eq([...extrudeDirections(A, { faces: [], edges: [], points: q }).values()][0].dir.join(), "0,0,1", "孤立的点");
  });
});
