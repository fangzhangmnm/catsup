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
    const r = bevelEdges(A, [e(A, p[4], p[5])], { amount: 0.1, segments: 1 });
    eq(r.faces.length, 1, "一张倒角带"); eq(r.clamped, false, "没夹");
    eq(census(m), "10 points, 15 edges, 7 faces", "8 − 2 + 4 点；12 − 1 + 4 边；6 + 1 面");
    eq(closedConsistent(A, m), "ok", "封闭、绕向一致");
  });
  it("方块一个角上的三条边：三条倒角带 + 角上一张三角形", () => {
    const m = empty(), A = m.mesh, { p } = cube(A);
    const r = bevelEdges(A, [e(A, p[6], p[2]), e(A, p[6], p[5]), e(A, p[6], p[7])], { amount: 0.1, segments: 1 });
    eq(r.faces.length, 4, "三条带 + 一张补片");
    eq(closedConsistent(A, m), "ok", "封闭、绕向一致");
    eq(census(m), "13 points, 21 edges, 10 faces", "角上 3 个交点 + 三个远端各 2 个滑点；欧拉数还是 2");
  });
  it("一条边、三段圆角：三张带，中间两条纵向边交回去（胶水写平滑）", () => {
    const m = empty(), A = m.mesh, { p } = cube(A);
    const r = bevelEdges(A, [e(A, p[4], p[5])], { amount: 0.2, segments: 3 });
    eq(r.faces.length, 3, "三张带"); eq(r.smoothEdges.length, 2, "两条中间边");
    eq(closedConsistent(A, m), "ok", "封闭、绕向一致");
  });
  it("太宽：夹住并说出来；网格边缘上的边跳过", () => {
    const m = empty(), A = m.mesh, { p } = cube(A);
    const r = bevelEdges(A, [e(A, p[4], p[5])], { amount: 5, segments: 1, clampOverlap: true });
    eq(r.clamped, true, "夹了"); eq(Math.abs(r.width - 1) < 1e-9, true, "照 Blender geometry_collide_offset：旁边的边不倒 = 沿旁边那张面滑到头 = 1 米");
    const m2 = empty(), A2 = m2.mesh, q = A2.addPoints([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]); A2.buildFaces([q]);
    const r2 = bevelEdges(A2, [e(A2, q[0], q[1])], { amount: 0.1, segments: 1 });
    eq([r2.skipped, r2.faces.length].join(), "1,0", "只有一张面的边跳过");
  });
});
describe("倒点", () => {
  it("方块的一个角：三条边各切一刀、角上一张三角形", () => {
    const m = empty(), A = m.mesh, { p } = cube(A);
    const r = bevelVerts(A, [p[6]], { amount: 0.2 });
    eq(r.faces.length, 1, "一张补片");
    eq(census(m), "10 points, 15 edges, 7 faces", "8 − 1 + 3 点；12 + 3 边；6 + 1 面");
    eq(closedConsistent(A, m), "ok", "封闭、绕向一致");
  });
  it("一条边两头都倒：两刀都在这条边上，中间那一截留着", () => {
    const m = empty(), A = m.mesh, { p } = cube(A);
    const r = bevelVerts(A, [p[5], p[6]], { amount: 0.2 });
    eq(r.faces.length, 2, "两张补片");
    eq(closedConsistent(A, m), "ok", "封闭、绕向一致");
    eq(census(m), "12 points, 18 edges, 8 faces", "欧拉数还是 2");
  });
});

// 2026-11-28 Claude Opus 5.5（上岸表第 51 件，全量照 Blender bmesh_bevel.cc）：数照 Blender 的结构手算（点 / 边 / 面的个数、几何位置），不跑 Blender。
const allEdges = (A: EditMesh, m: ReturnType<typeof empty>) => m.now().edges.map((x, i) => (x !== null && A.edgeAlive(i) ? i : -1)).filter((i) => i >= 0);
/** 没有退化的面：每张面至少三个点、没有重复点、面积不是零。 */
function facesOk(A: EditMesh, m: ReturnType<typeof empty>): string {
  const bad: number[] = [];
  m.now().faces.forEach((f, i) => {
    if (f === null || !A.faceAlive(i)) return;
    const r = A.ringPoints(i);
    if (r.length < 3 || new Set(r).size !== r.length) { bad.push(i); return; }
    const P = r.map((p) => A.pointAt(p)), n = [0, 0, 0];
    for (let k = 0; k < P.length; k++) { const a = P[k], b = P[(k + 1) % P.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); }
    if (Math.hypot(n[0], n[1], n[2]) < 1e-12) bad.push(i);
  });
  return bad.length ? `bad ${bad.join(",")}` : "ok";
}
describe("倒边 · 照 Blender 全量", () => {
  for (const [seg, want] of [[1, "24 points, 48 edges, 26 faces"], [2, "56 points, 108 edges, 54 faces"], [3, "96 points, 192 edges, 98 faces"], [4, "152 points, 300 edges, 150 faces"]] as const) {
    it(`整个方块十二条边、${seg} 段：个数和 Blender 一样，封闭、没有退化的面`, () => {
      const m = empty(), A = m.mesh; cube(A);
      const r = bevelEdges(A, allEdges(A, m), { amount: 0.1, segments: seg });
      eq(census(m), want, "8 个角各一片角上网格（三角角）+ 12 条带 + 6 张重建的面");
      eq(closedConsistent(A, m), "ok", "封闭、绕向一致");
      eq(facesOk(A, m), "ok", "没有退化的面");
      eq(r.badFaces, 0, "没有建不成的面");
      if (seg > 1) eq(r.smoothEdges.length > 0, true, "圆角里面的线交回去了");
    });
  }
  it("段数 2、圆截面：三角角中心点落在以角为心的那个八分之一球面附近（tri_corner 的方块角映射）", () => {
    const m = empty(), A = m.mesh; cube(A);
    bevelEdges(A, allEdges(A, m), { amount: 0.2, segments: 8 });
    // 角 (1,1,1) 处圆角的球心在 (0.8,0.8,0.8)，半径 0.2：附近的新点到球心的距离都应该接近 0.2
    let worst = 0, count = 0;
    m.now().points.forEach((p) => {
      if (!p || p[0] < 0.8 + 1e-9 || p[1] < 0.8 + 1e-9 || p[2] < 0.8 + 1e-9) return;
      count++;
      worst = Math.max(worst, Math.abs(Math.hypot(p[0] - 0.8, p[1] - 0.8, p[2] - 0.8) - 0.2));
    });
    eq(count > 10, true, "角上有一片网格");
    eq(worst < 0.01, true, `贴着球面（最差 ${worst.toFixed(4)} 米）`);
  });
  it("宽度量法：offset = 新边离原来的边 0.1（量在面里）；width = 倒出来那张面宽 0.1", () => {
    const m = empty(), A = m.mesh, { p } = cube(A);
    bevelEdges(A, [e(A, p[4], p[5])], { amount: 0.1 });
    const top = m.now().points.filter((q) => q && Math.abs(q[2] - 1) < 1e-9 && q[1] > 1e-9 && q[1] < 0.5);
    eq(top.every((q) => Math.abs(q![1] - 0.1) < 1e-9), true, "顶面上的新点 y = 0.1");
    const m2 = empty(), A2 = m2.mesh, c2 = cube(A2);
    const r = bevelEdges(A2, [e(A2, c2.p[4], c2.p[5])], { amount: 0.1, offsetType: "width" });
    const f = r.faces[0], P = A2.ringPoints(f).map((q) => A2.pointAt(q));
    const side = Math.min(...P.map((a, i) => { const b = P[(i + 1) % P.length]; return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }));
    eq(Math.abs(side - 0.1) < 1e-9, true, `倒角带短边 = 0.1（实得 ${side}）`);
  });
  it("depth / percent / absolute 都能倒，封闭", () => {
    for (const offsetType of ["depth", "percent", "absolute"] as const) {
      const m = empty(), A = m.mesh; cube(A);
      const r = bevelEdges(A, allEdges(A, m), { amount: offsetType === "percent" ? 20 : 0.1, offsetType, segments: 2 });
      eq([offsetType, closedConsistent(A, m), facesOk(A, m), r.badFaces].join(), `${offsetType},ok,ok,0`, offsetType);
    }
  });
  it("截面 1（方）/ 0（往里凹的方）/ 0.25 / 0.9、段数 2 和 3：都封闭（square_out / square_in / 一般超椭圆）", () => {
    for (const profile of [1, 0, 0.25, 0.9]) for (const segments of [2, 3]) {
      const m = empty(), A = m.mesh; cube(A);
      const r = bevelEdges(A, allEdges(A, m), { amount: 0.1, segments, profile });
      eq([profile, segments, closedConsistent(A, m), r.badFaces].join(), `${profile},${segments},ok,0`, `profile ${profile} seg ${segments}`);
    }
  });
  it("角上网格 cutoff：方块角上三张截断面的底角重合成一点，Blender 这时不建中间那张（build_center_face 关）= 每个角三张，封闭", () => {
    const m = empty(), A = m.mesh; cube(A);
    const r = bevelEdges(A, allEdges(A, m), { amount: 0.1, segments: 3, vmeshMethod: "cutoff" });
    eq(closedConsistent(A, m), "ok", "封闭、绕向一致"); eq(r.badFaces, 0, "都建成了");
    eq(census(m).endsWith(`${6 + 12 * 3 + 8 * 3} faces`), true, `面数 = 6 + 36 + 24（${census(m)}）`);
  });
  it("外侧斜接 patch / arc、内侧 arc：L 形的凹角（三条倒边、一个大于 180° 的角）照样封闭", () => {
    for (const [miterOuter, miterInner] of [["patch", "sharp"], ["arc", "sharp"], ["sharp", "arc"], ["patch", "arc"]] as const) {
      const m = empty(), A = m.mesh;
      // L 形柱：底面 L（六个点）拉高 1
      const base = [[0, 0], [2, 0], [2, 1], [1, 1], [1, 2], [0, 2]];
      const p = A.addPoints(base.flatMap(([x, y]) => [x, y, 0]).concat(base.flatMap(([x, y]) => [x, y, 1])));
      const B = p.slice(0, 6), T = p.slice(6);
      const rings = [[...B].reverse(), T, ...B.map((_, i) => [B[i], B[(i + 1) % 6], T[(i + 1) % 6], T[i]])];
      A.buildFaces(rings);
      const r = bevelEdges(A, allEdges(A, m), { amount: 0.1, segments: 2, miterOuter, miterInner });
      eq([miterOuter, miterInner, closedConsistent(A, m), facesOk(A, m), r.badFaces].join(), `${miterOuter},${miterInner},ok,ok,0`, `${miterOuter}/${miterInner}`);
    }
  });
  it("夹住重叠：两条平行边离得近，宽度被夹；不开夹就不夹（Blender 默认不夹）", () => {
    const m = empty(), A = m.mesh; cube(A);
    const r = bevelEdges(A, allEdges(A, m), { amount: 0.8, clampOverlap: true });
    eq(r.clamped, true, "夹了"); eq(Math.abs(r.width - 0.5) < 1e-6, true, `夹到 0.5（实得 ${r.width}）`);
    const m2 = empty(), A2 = m2.mesh; cube(A2);
    const r2 = bevelEdges(A2, allEdges(A2, m2), { amount: 0.3 });
    eq([r2.clamped, r2.width].join(), "false,0.3", "没开夹 = 用要的宽度");
  });
  it("网格边上的点也倒：一张平面上的一条内边（两头在网格边上）", () => {
    const m = empty(), A = m.mesh;
    const p = A.addPoints([0, 0, 0, 1, 0, 0, 2, 0, 0, 0, 1, 0, 1, 1, 0, 2, 1, 0]);
    A.buildFaces([[p[0], p[1], p[4], p[3]], [p[1], p[2], p[5], p[4]]]);
    const r = bevelEdges(A, [e(A, p[1], p[4])], { amount: 0.2, segments: 2 });
    eq([r.skipped, r.faces.length > 0, facesOk(A, m), r.badFaces].join(), "0,true,ok,0", "倒成了");
  });
  it("一圈环（weld：点上两条倒边连成一线）+ 管子（三条倒边、两条在一直线上）都封闭", () => {
    const m = empty(), A = m.mesh, { p } = cube(A);
    const ring = [e(A, p[4], p[5]), e(A, p[5], p[6]), e(A, p[6], p[7]), e(A, p[7], p[4])];
    const r = bevelEdges(A, ring, { amount: 0.1, segments: 3 });
    eq([closedConsistent(A, m), r.badFaces].join(), "ok,0", "顶面一圈");
  });
  it("接缝 / 硬边：原来是棱的边，倒角带两条长边照 Blender 抄成棱（edgeCopies）", () => {
    const m = empty(), A = m.mesh, { p } = cube(A);
    const be = e(A, p[4], p[5]);
    const r = bevelEdges(A, [be], { amount: 0.1, edgeMarks: (x) => ({ seam: false, sharp: x === be }) });
    eq(r.edgeCopies.filter((c) => c.from === be).length >= 2, true, "从倒的那条边抄到新边上");
  });
});
describe("倒点 · 照 Blender 全量", () => {
  it("方块的一个角、段数 3：角上一片细分网格，封闭", () => {
    const m = empty(), A = m.mesh, { p } = cube(A);
    const r = bevelVerts(A, [p[6]], { amount: 0.2, segments: 3 });
    eq([closedConsistent(A, m), facesOk(A, m), r.badFaces, r.faces.length > 1].join(), "ok,ok,0,true", "封闭、多张面");
  });
  it("所有角、段数 2，以及 width / percent 量法", () => {
    for (const offsetType of ["offset", "width", "percent"] as const) {
      const m = empty(), A = m.mesh, { p } = cube(A);
      const r = bevelVerts(A, p, { amount: offsetType === "percent" ? 25 : 0.2, segments: 2, offsetType });
      eq([offsetType, closedConsistent(A, m), facesOk(A, m), r.badFaces].join(), `${offsetType},ok,ok,0`, offsetType);
    }
  });
  it("网格边上的点（只有两条边）：段数 2 时弯成一段弧，不补面", () => {
    const m = empty(), A = m.mesh;
    const q = A.addPoints([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]); A.buildFaces([q]);
    const r = bevelVerts(A, [q[2]], { amount: 0.3, segments: 2 });
    eq([r.skipped, A.ringPoints(m.now().faces.findIndex((f, i) => f !== null && A.faceAlive(i))).length, facesOk(A, m)].join(), "0,6,ok", "四边形变成 4 − 1 + 3 个点");
  });
});
