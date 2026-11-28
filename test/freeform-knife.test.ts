// test/freeform-knife.test.ts —— 刀（照 Blender 的 knife_make_cuts / BM_face_split_edgenet / connect_islands；上岸表第 13 件）。
// created 2026-11-28 by Claude Opus 5.5。在内存版上跑同一个中层；个数是手算的，面积守恒、没有重边是每个场景都核的。
import { describe, it, eq, assert } from "./runner.mjs";
import { openInMemory } from "../src/freeform/kernel/edit-mesh-in-memory.ts";
import type { EditMesh } from "../src/freeform/kernel/edit-mesh.ts";
import { knifeCut, type KnifeNet } from "../src/freeform/ops/knife.ts";

const empty = () => openInMemory({ points: [], edges: [], faces: [], faceCorners: [], corners: [] });
type M = ReturnType<typeof empty>;
function census(m: M): string {
  const s = m.now(), n = (xs: readonly unknown[]) => xs.filter((x) => x !== null).length;
  return `${n(s.points)} points, ${n(s.edges)} edges, ${n(s.faces)} faces`;
}
const liveFaces = (A: EditMesh, m: M) => m.now().faces.flatMap((f, i) => (f !== null && A.faceAlive(i) ? [i] : []));
/** 面积（Newell 向量的长度的一半），全部活着的面加起来。 */
function area(A: EditMesh, m: M): number {
  let s = 0;
  for (const f of liveFaces(A, m)) {
    const P = A.ringPoints(f).map((p) => A.pointAt(p)), n = [0, 0, 0];
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); }
    s += Math.hypot(n[0], n[1], n[2]) / 2;
  }
  return Math.round(s * 1e9) / 1e9;
}
/** 同一对点两行的边有几对；每张面的法向都朝 +z（平面场景）。 */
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
/** 4 × 4 的方面（逆时针，朝 +z）。 */
function square(A: EditMesh, s = 4) {
  const p = A.addPoints([0, 0, 0, s, 0, 0, s, s, 0, 0, s, 0]);
  const f = A.buildFaces([p]).faces[0];
  return { p, f, e: (i: number) => A.edgeRowsOfPair(p[i], p[(i + 1) % 4])[0] };
}
/** 方块（同 loop-cut 测试）。 */
function cube(A: EditMesh) {
  const p = A.addPoints([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1]);
  const R = (...i: number[]) => i.map((k) => p[k]);
  const { faces } = A.buildFaces([R(0, 3, 2, 1), R(4, 5, 6, 7), R(0, 1, 5, 4), R(1, 2, 6, 5), R(2, 3, 7, 6), R(3, 0, 4, 7)]);
  return { p, faces };
}
const tOn = (A: EditMesh, e: number, from: number, t: number) => (A.edgePoints(e)[0] === from ? t : 1 - t);

describe("刀：一张面里", () => {
  it("对角：点到点，两张三角形", () => {
    const m = empty(), A = m.mesh, { p, f } = square(A);
    const r = knifeCut(A, { verts: [{ point: p[0] }, { point: p[2] }], edges: [{ a: 0, b: 1, face: f }] });
    eq(census(m), "4 points, 5 edges, 2 faces", "多一条边、一张面");
    eq(r.cutEdges.length, 1, "刀线留着"); eq(area(A, m), 16, "面积不变"); sane(A, m);
  });
  it("边到边：两张四边形", () => {
    const m = empty(), A = m.mesh, { p, f, e } = square(A);
    knifeCut(A, { verts: [{ edge: e(0), t: tOn(A, e(0), p[0], 0.5) }, { edge: e(2), t: tOn(A, e(2), p[2], 0.5) }], edges: [{ a: 0, b: 1, face: f }] });
    eq(census(m), "6 points, 7 edges, 2 faces", "两个新点、三条新边");
    eq(liveFaces(A, m).map((x) => A.ringCorners(x).length).sort().join(), "4,4", "都是四边形");
    eq(area(A, m), 16, "面积不变"); sane(A, m);
  });
  it("中间拐一下：边 → 面里一点 → 边", () => {
    const m = empty(), A = m.mesh, { p, f, e } = square(A);
    knifeCut(A, { verts: [{ edge: e(0), t: tOn(A, e(0), p[0], 0.25) }, { face: f, at: [2, 2, 0] }, { edge: e(2), t: tOn(A, e(2), p[2], 0.5) }], edges: [{ a: 0, b: 1, face: f }, { a: 1, b: 2, face: f }] });
    eq(census(m), "7 points, 8 edges, 2 faces", "三个新点（两个在边上、一个在面里）");
    eq(area(A, m), 16, "面积不变"); sane(A, m);
  });
  it("同一条边上两个刀点：按远近切两刀", () => {
    const m = empty(), A = m.mesh, { p, f, e } = square(A);
    const r = knifeCut(A, { verts: [{ edge: e(0), t: tOn(A, e(0), p[0], 0.75) }, { edge: e(0), t: tOn(A, e(0), p[0], 0.25) }, { point: p[3] }],
      edges: [{ a: 0, b: 2, face: f }, { a: 1, b: 2, face: f }] });
    eq(census(m), "6 points, 8 edges, 3 faces", "两个新点在底边上，从左上角连过去切成三张");
    eq(r.points.slice(0, 2).map((q) => A.pointAt(q)[0]).join(), "3,1", "落在 x = 3、x = 1");
    eq(area(A, m), 16, "面积不变"); sane(A, m);
  });
  it("只切进去一半：照 Blender，这条刀线只靠边上那个点挂着，拆开再补一条线连出去，面切成两张", () => {
    const m = empty(), A = m.mesh, { p, f, e } = square(A);
    const r = knifeCut(A, { verts: [{ edge: e(0), t: tOn(A, e(0), p[0], 0.5) }, { face: f, at: [2, 2, 0] }], edges: [{ a: 0, b: 1, face: f }] });
    eq(census(m), "6 points, 7 edges, 2 faces", "底边多一个点；刀线 + 从面里那一点往右补的一条");
    eq(r.bridges.length, 1, "补了一条（往左那条拼回去之后和底边重了，删掉）");
    eq(area(A, m), 16, "面积不变"); sane(A, m);
  });
});

describe("刀：孤岛连出去（connect_islands）", () => {
  it("面中间一个三角圈：左右各补一条线，切成三张", () => {
    const m = empty(), A = m.mesh, { f } = square(A);
    const r = knifeCut(A, { verts: [{ face: f, at: [1, 1, 0] }, { face: f, at: [3, 1.5, 0] }, { face: f, at: [2, 3, 0] }], edges: [{ a: 0, b: 1, face: f }, { a: 1, b: 2, face: f }, { a: 2, b: 0, face: f }] });
    eq(r.bridges.length, 2, "补了两条（最左的点往左、最右的点往右）");
    eq(census(m), "7 points, 9 edges, 3 faces", "三角形一张 + 外面被两条补线分成两张");
    eq(area(A, m), 16, "面积不变"); sane(A, m);
  });
  // 挂在整张面最左下那个角上（p[0]）时，拆出来的点和外圈最左的点同一个位置、排序打平，Blender 的 connect_islands 两边都不连，切出两张叠着的三角形；
  // 照 Blender 的代码推一遍也是这样（算法文件头记着），这里测挂在右上角的。
  it("挂在角上的一圈（只靠一个点连着）：先拆开、补线、再拼回去，切得出来", () => {
    const m = empty(), A = m.mesh, { p, f } = square(A);
    knifeCut(A, { verts: [{ point: p[2] }, { face: f, at: [1, 3, 0] }, { face: f, at: [3, 1, 0] }], edges: [{ a: 0, b: 1, face: f }, { a: 1, b: 2, face: f }, { a: 2, b: 0, face: f }] });
    const fs = liveFaces(A, m);
    assert(fs.length >= 2, `至少两张面（${census(m)}）`);
    assert(fs.some((x) => A.ringCorners(x).length === 3 && A.ringPoints(x).includes(p[2])), "那个三角形是一张面");
    eq(area(A, m), 16, "面积不变"); sane(A, m);
  });
});

describe("刀：跨面", () => {
  it("方块：前面 → 顶面，穿过两张面共用的边", () => {
    const m = empty(), A = m.mesh, { p, faces } = cube(A);
    const front = faces[2], top = faces[1];
    const e01 = A.edgeRowsOfPair(p[0], p[1])[0], e45 = A.edgeRowsOfPair(p[4], p[5])[0], e67 = A.edgeRowsOfPair(p[6], p[7])[0];
    const net: KnifeNet = {
      verts: [{ edge: e01, t: 0.5 }, { edge: e45, t: 0.5 }, { edge: e67, t: 0.5 }],
      edges: [{ a: 0, b: 1, face: front }, { a: 1, b: 2, face: top }],
    };
    knifeCut(A, net);
    eq(census(m), "11 points, 17 edges, 8 faces", "三个新点、五条新边、两张新面；底面和后面各多一个角");
    sane(A, m, false);
  });
  it("网不对 = 抛，一格不写", () => {
    const m = empty(), A = m.mesh, { p, f } = square(A);
    const before = census(m);
    let n = 0;
    try { knifeCut(A, { verts: [{ point: p[0] }, { point: 999 }], edges: [{ a: 0, b: 1, face: f }] }); } catch { n++; }
    try { knifeCut(A, { verts: [{ point: p[0] }, { face: f, at: [1, 1, 0] }], edges: [{ a: 0, b: 0, face: f }] }); } catch { n++; }
    eq(n, 2, "两次都抛"); eq(census(m), before, "没写");
  });
});
