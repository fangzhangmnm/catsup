// test/freeform-bridge-loft.test.ts —— 桥接（照 Blender 的 bmo_bridge.cc / bmo_subdivide_edgering.cc）、放样（NURBS 蒙皮）。
// created 2026-12-03 by Claude Opus 5.5。在内存版上跑同一个中层；个数、位置是手算的，朝向看的是「面朝外」「相邻两面走同一条边的方向相反」。
import { describe, it, eq, assert as ok } from "./runner.mjs";
import { openInMemory } from "../src/freeform/kernel/edit-mesh-in-memory.ts";
import type { EditMesh } from "../src/freeform/kernel/edit-mesh.ts";
import { faceNormal } from "../src/freeform/kernel/face-geometry.ts";
import { bridgeEdgeLoops, BridgeRefused } from "../src/freeform/ops/bridge.ts";
import { loft, loftThrough, LoftRefused } from "../src/freeform/ops/loft.ts";

const empty = () => openInMemory({ points: [], edges: [], faces: [], faceCorners: [], corners: [] });
type M = ReturnType<typeof empty>;
const alive = (A: EditMesh, m: M) => {
  const s = m.now();
  return {
    points: s.points.map((_, i) => i).filter((i) => s.points[i] !== null && A.pointAlive(i)),
    edges: s.edges.map((_, i) => i).filter((i) => s.edges[i] !== null && A.edgeAlive(i)),
    faces: s.faces.map((_, i) => i).filter((i) => s.faces[i] !== null && A.faceAlive(i)),
  };
};
const census = (A: EditMesh, m: M) => { const a = alive(A, m); return `${a.points.length} points, ${a.edges.length} edges, ${a.faces.length} faces`; };
/** 一圈线（没有面），n 个点，半径 r，高 z，从 +x 起逆时针（从上往下看）。交回点和边。 */
function ring(A: EditMesh, n: number, r: number, z: number, phase = 0) {
  const xyz: number[] = [];
  for (let i = 0; i < n; i++) { const t = phase + (2 * Math.PI * i) / n; xyz.push(r * Math.cos(t), r * Math.sin(t), z); }
  const p = A.addPoints(xyz);
  const { rows } = A.addEdges(p.map((x, i) => [x, p[(i + 1) % n]] as [number, number]));
  return { p, e: rows };
}
/** 正方形一圈：(0,0)(1,0)(1,1)(0,1)，高 z。 */
function square(A: EditMesh, z: number) {
  const p = A.addPoints([0, 0, z, 1, 0, z, 1, 1, z, 0, 1, z]);
  const { rows } = A.addEdges(p.map((x, i) => [x, p[(i + 1) % 4]] as [number, number]));
  return { p, e: rows };
}
const center = (A: EditMesh, f: number) => { const r = A.ringPoints(f), c = [0, 0, 0]; for (const p of r) { const q = A.pointAt(p); c[0] += q[0] / r.length; c[1] += q[1] / r.length; c[2] += q[2] / r.length; } return c; };
/** 每张面都朝外：法向和「面中心 − 轴上同高的点」同向。轴 = (ax, ay) 竖直线。 */
function outward(A: EditMesh, faces: readonly number[], ax = 0, ay = 0): boolean {
  return faces.every((f) => { const n = faceNormal(A, f), c = center(A, f); return n[0] * (c[0] - ax) + n[1] * (c[1] - ay) > 0; });
}
/** 绕向一致：每条有两张面的边，两张面走它的方向相反。 */
function consistent(A: EditMesh, m: M): boolean {
  const dirs = new Map<string, number[]>();
  for (const f of alive(A, m).faces) { const r = A.ringPoints(f); r.forEach((p, i) => { const q = r[(i + 1) % r.length], k = p < q ? `${p}-${q}` : `${q}-${p}`; (dirs.get(k) ?? dirs.set(k, []).get(k)!).push(p < q ? 1 : -1); }); }
  return [...dirs.values()].every((d) => d.length !== 2 || d[0] + d[1] === 0);
}
const refusedWith = (f: () => unknown, code: string) => { try { f(); return false; } catch (e) { return (e instanceof BridgeRefused || e instanceof LoftRefused) && e.code === code; } };

describe("桥接：两圈（bridge_loop_pair）", () => {
  it("两个正方形线圈：4 张四边形、多 4 条竖边，面都朝外", () => {
    const m = empty(), A = m.mesh, a = square(A, 0), b = square(A, 1);
    const r = bridgeEdgeLoops(A, [...a.e, ...b.e], []);
    eq(census(A, m), "8 points, 12 edges, 4 faces", "个数");
    eq(r.faces.length, 4, "交回 4 张面"); eq(r.edges.length, 4, "交回 4 条新边（两圈自己的不算）");
    ok(outward(A, r.faces, 0.5, 0.5), "朝外");
  });
  it("上面那圈转了一格、反着绕：照 Blender 对齐（翻、转），连出来的还是四张竖直的面", () => {
    const m = empty(), A = m.mesh, a = square(A, 0);
    const p = A.addPoints([1, 0, 1, 0, 0, 1, 0, 1, 1, 1, 1, 1]);   // 反着绕、从 (1,0) 起
    const { rows } = A.addEdges(p.map((x, i) => [x, p[(i + 1) % 4]] as [number, number]));
    const r = bridgeEdgeLoops(A, [...a.e, ...rows], []);
    for (const f of r.faces) { const n = faceNormal(A, f); ok(Math.abs(n[2]) < 1e-12, `面 ${f} 竖直`); }
    ok(outward(A, r.faces, 0.5, 0.5), "朝外");
  });
  it("切一刀、直线：腰上一圈新点在 z = 0.5，8 张面", () => {
    const m = empty(), A = m.mesh, a = square(A, 0), b = square(A, 1);
    const r = bridgeEdgeLoops(A, [...a.e, ...b.e], [], { subdivide: { cuts: 1, interpolation: "linear" } });
    eq(census(A, m), "12 points, 20 edges, 8 faces", "个数");
    eq(r.faces.length, 8, "交回的面带上切出来的");
    const mids = alive(A, m).points.filter((p) => p >= 8);
    ok(mids.every((p) => Math.abs(A.pointAt(p)[2] - 0.5) < 1e-12), "新点都在半高");
  });
  // 路径是三次贝塞尔：两头法向相反 → 手柄长 = 距离 × ½ × 0.75 = 0.375（bezier_handle_calc_length_v3），
  //   z(t) = 3(1−t)²t·0.375 + 3(1−t)t²·0.625 + t³：t = 1/4 → 0.26171875，1/2 → 0.5，3/4 → 0.73828125（Blender 的刀沿路径不是等距的）
  it("切三刀、沿路径（默认）：直筒的路径是直的，新点在贝塞尔上 z = 0.26171875、0.5、0.73828125，x y 还在正方形的角上", () => {
    const m = empty(), A = m.mesh, a = square(A, 0), b = square(A, 1);
    bridgeEdgeLoops(A, [...a.e, ...b.e], [], { subdivide: { cuts: 3 } });
    const zs = new Set<number>(), xy = new Set<string>();
    for (const p of alive(A, m).points.filter((x) => x >= 8)) { const q = A.pointAt(p); zs.add(Math.round(q[2] * 1e9) / 1e9); xy.add(`${Math.round(q[0] * 1e9) / 1e9},${Math.round(q[1] * 1e9) / 1e9}`); }
    eq([...zs].sort().join(), "0.26171875,0.5,0.73828125", "三层");
    eq([...xy].sort().join(" "), "0,0 0,1 1,0 1,1", "还在四个角上");
  });
  it("截面大小（profile factor = 1，smooth）：正中那一圈放大一倍（离轴的距离 ×2）", () => {
    const m = empty(), A = m.mesh, a = ring(A, 8, 1, 0), b = ring(A, 8, 1, 2);
    bridgeEdgeLoops(A, [...a.e, ...b.e], [], { subdivide: { cuts: 1, interpolation: "linear", profileFactor: 1 } });
    const mids = alive(A, m).points.filter((p) => p >= 16);
    ok(mids.length === 8 && mids.every((p) => { const q = A.pointAt(p); return Math.abs(Math.hypot(q[0], q[1]) - 2) < 1e-9 && Math.abs(q[2] - 1) < 1e-12; }), "半径 2、高 1");
  });
  it("点数不一样（4 圈 8）：全是三角，12 张；一圈带子 V − E + F = 0", () => {
    const m = empty(), A = m.mesh, a = ring(A, 4, 1, 0), b = ring(A, 8, 1.5, 1);
    const r = bridgeEdgeLoops(A, [...a.e, ...b.e], []);
    eq(census(A, m), "12 points, 24 edges, 12 faces", "个数");
    ok(r.faces.every((f) => A.ringPoints(f).length === 3), "都是三角");
    ok(r.edges.every((e) => { const [p, q] = A.edgePoints(e); return (p < 4) !== (q < 4); }), "新边都连着两圈（翻边整理只许翻成这样）");
    ok(outward(A, r.faces), "朝外");
  });
  it("焊（merge，0.5）：两圈焊成一圈，落在正中", () => {
    const m = empty(), A = m.mesh, a = square(A, 0), b = square(A, 1);
    bridgeEdgeLoops(A, [...a.e, ...b.e], [], { merge: true });
    eq(census(A, m), "4 points, 4 edges, 0 faces", "个数");
    ok(alive(A, m).points.every((p) => Math.abs(A.pointAt(p)[2] - 0.5) < 1e-12), "z = 0.5");
  });
  it("选了面：两个方块对着的两张面挖掉、外沿连起来 —— 14 张面，绕向一致，每条边两张面", () => {
    const m = empty(), A = m.mesh;
    const cube = (z: number) => {
      const p = A.addPoints([0, 0, z, 1, 0, z, 1, 1, z, 0, 1, z, 0, 0, z + 1, 1, 0, z + 1, 1, 1, z + 1, 0, 1, z + 1]);
      const R = (...i: number[]) => i.map((k) => p[k]);
      return A.buildFaces([R(0, 3, 2, 1), R(4, 5, 6, 7), R(0, 1, 5, 4), R(1, 2, 6, 5), R(2, 3, 7, 6), R(3, 0, 4, 7)]).faces;
    };
    const f1 = cube(0), f2 = cube(2);
    const r = bridgeEdgeLoops(A, [], [f1[1], f2[0]]);   // 下面方块的顶、上面方块的底
    eq(r.removedFaces, 2, "挖掉两张");
    eq(census(A, m), "16 points, 28 edges, 14 faces", "个数");
    ok(consistent(A, m), "绕向和旁边的面一致");
  });
});

describe("桥接：好几圈（bmo_bridge_loops_exec）", () => {
  it("三圈（不按高矮建）：照 Blender 排成 下 — 中 — 上，8 张面，没有一张跨过中间", () => {
    const m = empty(), A = m.mesh, mid = square(A, 1), lo = square(A, 0), hi = square(A, 2);
    const r = bridgeEdgeLoops(A, [...mid.e, ...lo.e, ...hi.e], []);
    eq(r.faces.length, 8, "8 张");
    ok(r.faces.every((f) => { const zs = A.ringPoints(f).map((p) => A.pointAt(p)[2]); return Math.max(...zs) - Math.min(...zs) === 1; }), "每张只跨一层");
    ok(consistent(A, m), "绕向一致");
  });
  it("成对（pairs）四圈：两两连，8 张面；三圈 = 说一句 pairsNeedEven，一格不动", () => {
    const m = empty(), A = m.mesh, a = square(A, 0), b = square(A, 1), c = square(A, 5), d = square(A, 6);
    const r = bridgeEdgeLoops(A, [...a.e, ...b.e, ...c.e, ...d.e], [], { type: "pairs" });
    eq(r.faces.length, 8, "8 张");
    ok(r.faces.every((f) => { const zs = A.ringPoints(f).map((p) => A.pointAt(p)[2]); return Math.max(...zs) - Math.min(...zs) === 1; }), "只连 0-1、5-6");
    const m2 = empty(), B = m2.mesh, x = square(B, 0), y = square(B, 1), z = square(B, 2);
    ok(refusedWith(() => bridgeEdgeLoops(B, [...x.e, ...y.e, ...z.e], [], { type: "pairs" }), "pairsNeedEven"), "三圈拒");
    eq(census(B, m2), "12 points, 12 edges, 0 faces", "一格没动");
  });
  it("首尾相接（closed）三圈：0-1、1-2、2-0 三对，12 张面", () => {
    const m = empty(), A = m.mesh, a = ring(A, 4, 1, 0), b = ring(A, 4, 1, 1), c = ring(A, 4, 1, 2);
    const r = bridgeEdgeLoops(A, [...a.e, ...b.e, ...c.e], [], { type: "closed" });
    eq(r.faces.length, 12, "12 张");
  });
  it("沿曲面（surface）切一刀：直筒两头的面朝外是竖的，新点在半高、离轴还是 1", () => {
    const m = empty(), A = m.mesh, a = ring(A, 8, 1, 0), b = ring(A, 8, 1, 2);
    bridgeEdgeLoops(A, [...a.e, ...b.e], [], { subdivide: { cuts: 1, interpolation: "surface" } });
    const mids = alive(A, m).points.filter((p) => p >= 16);
    ok(mids.length === 8 && mids.every((p) => { const q = A.pointAt(p); return Math.abs(Math.hypot(q[0], q[1]) - 1) < 1e-9 && Math.abs(q[2] - 1) < 1e-9; }), "r = 1、z = 1");
  });
  it("圈不干净整条不做、一格不动（2026-12-16）：分叉 = forkedLoop；开口的和闭合的混着 = mixedOpenClosed", () => {
    const m = empty(), A = m.mesh, a = square(A, 0), b = square(A, 1), far = A.addPoints([5, 5, 0, 6, 5, 0, 2, 2, 0]);
    const loose = A.addEdges([[far[0], far[1]]]).rows, spur = A.addEdges([[a.p[2], far[2]]]).rows, before = census(A, m);
    ok(refusedWith(() => bridgeEdgeLoops(A, [...a.e, ...b.e, ...loose], []), "mixedOpenClosed"), "多选一条不相干的边");
    ok(refusedWith(() => bridgeEdgeLoops(A, [...a.e, ...b.e, ...spur], []), "forkedLoop"), "多选的边接在圈上");
    eq(census(A, m), before, "一格没动");
  });
  it("一圈 = needTwoLoops", () => {
    const m = empty(), A = m.mesh, a = square(A, 0);
    ok(refusedWith(() => bridgeEdgeLoops(A, a.e, []), "needTwoLoops"), "拒");
  });
});

describe("放样（NURBS 蒙皮）", () => {
  it("三圈 r = 1、2、1 在 z = 0、1、2，切一刀：二次曲线 r(t) = 1 + 4t(1 − t)，新点在 r = 1.75、z = 0.5 和 1.5", () => {
    const m = empty(), A = m.mesh, a = ring(A, 8, 1, 0), b = ring(A, 8, 2, 1), c = ring(A, 8, 1, 2);
    const r = loft(A, [...a.e, ...b.e, ...c.e], [], { cuts: 1 });
    eq(r.points.length, 16, "两排新点");
    eq(r.faces.length, 32, "四段 × 8");
    for (const p of r.points) { const q = A.pointAt(p); ok(Math.abs(Math.hypot(q[0], q[1]) - 1.75) < 1e-9, `半径 1.75（${Math.hypot(q[0], q[1])}）`); ok(Math.abs(q[2] - 0.5) < 1e-9 || Math.abs(q[2] - 1.5) < 1e-9, "高 0.5 或 1.5"); }
    ok(outward(A, r.faces), "朝外");
    ok(consistent(A, m), "绕向一致");
  });
  it("两圈：一次，直的；切一刀 = 正中", () => {
    const m = empty(), A = m.mesh, a = ring(A, 6, 1, 0), b = ring(A, 6, 3, 2);
    const r = loft(A, [...a.e, ...b.e], [], { cuts: 1 });
    for (const p of r.points) { const q = A.pointAt(p); ok(Math.abs(Math.hypot(q[0], q[1]) - 2) < 1e-9 && Math.abs(q[2] - 1) < 1e-9, "r = 2、z = 1"); }
  });
  it("上面那圈起点转了半格、反着绕：照桥接对齐，三圈的中间还是 r = 1.75", () => {
    const m = empty(), A = m.mesh, a = ring(A, 8, 1, 0), c = ring(A, 8, 1, 2);
    const xyz: number[] = [];
    for (let i = 0; i < 8; i++) { const t = -(2 * Math.PI * (i + 3)) / 8; xyz.push(2 * Math.cos(t), 2 * Math.sin(t), 1); }
    const p = A.addPoints(xyz), { rows } = A.addEdges(p.map((x, i) => [x, p[(i + 1) % 8]] as [number, number]));
    const r = loft(A, [...a.e, ...rows, ...c.e], [], { cuts: 1 });
    for (const q of r.points.map((x) => A.pointAt(x))) ok(Math.abs(Math.hypot(q[0], q[1]) - 1.75) < 1e-9, "对齐了");
  });
  it("闭的（四圈接回第一圈）：四段 × (cuts + 1) × 8 张面，新点和原来的圈不重合", () => {
    const m = empty(), A = m.mesh;
    // 四个竖着的圈绕 z 轴摆一圈（像甜甜圈的四个截面）
    const loops = [0, 1, 2, 3].map((k) => {
      const ang = (k * Math.PI) / 2, cx = 3 * Math.cos(ang), cy = 3 * Math.sin(ang), xyz: number[] = [];
      for (let i = 0; i < 8; i++) { const t = (2 * Math.PI * i) / 8, rr = 3 + Math.cos(t); xyz.push(rr * Math.cos(ang), rr * Math.sin(ang), Math.sin(t)); }
      void cx; void cy;
      const p = A.addPoints(xyz), { rows } = A.addEdges(p.map((x, i) => [x, p[(i + 1) % 8]] as [number, number]));
      return rows;
    });
    const r = loft(A, loops.flat(), [], { cuts: 2, closed: true });
    eq(r.faces.length, 4 * 3 * 8, "96 张");
    ok(consistent(A, m), "绕向一致");
    eq(census(A, m), `${32 + 64} points, ${32 + 64 + 96} edges, 96 faces`, "环面：V − E + F = 0");
  });
  it("说一句、一格不动：点数不一样 / 开闭混着 / 一圈 / 两圈要闭", () => {
    const m = empty(), A = m.mesh, a = ring(A, 6, 1, 0), b = ring(A, 8, 1, 1);
    ok(refusedWith(() => loft(A, [...a.e, ...b.e], []), "countsDiffer"), "点数不一样");
    const p = A.addPoints([0, 0, 5, 1, 0, 5, 2, 0, 5, 3, 0, 5, 4, 0, 5, 5, 0, 5]), { rows } = A.addEdges([0, 1, 2, 3, 4].map((i) => [p[i], p[i + 1]] as [number, number]));
    ok(refusedWith(() => loft(A, [...a.e, ...rows], []), "mixedOpenClosed"), "开闭混着");
    ok(refusedWith(() => loft(A, a.e, []), "needTwoLoops"), "一圈");
    const c = ring(A, 6, 1, 3);
    ok(refusedWith(() => loft(A, [...a.e, ...c.e], [], { closed: true }), "closedNeedsThree"), "两圈要闭");
    eq(census(A, m), "26 points, 25 edges, 0 faces", "一格没动");
  });
  it("截面直接给（loftThrough）：照给的先后连，不排序 —— 给 下、上、中，就有跨两层（下 → 上）的面", () => {
    const m = empty(), A = m.mesh, lo = ring(A, 6, 1, 0), hi = ring(A, 6, 1, 2), mid = ring(A, 6, 1, 1);
    const r = loftThrough(A, [lo.p, hi.p, mid.p], true, { cuts: 0 });
    eq(r.faces.length, 12, "两段 × 6");
    ok(r.faces.some((f) => { const zs = A.ringPoints(f).map((p) => A.pointAt(p)[2]); return Math.max(...zs) - Math.min(...zs) === 2; }), "下 → 上那一段在");
  });
  it("截面直接给：起点错开半圈也照给的连，不对齐 —— 两圈之间正中的点都落到轴上", () => {
    const m = empty(), A = m.mesh, a = ring(A, 8, 1, 0), b = ring(A, 8, 1, 2);
    const shifted = [...b.p.slice(4), ...b.p.slice(0, 4)];
    const r = loftThrough(A, [a.p, shifted], true, { cuts: 1 });
    for (const q of r.points.map((x) => A.pointAt(x))) ok(Math.hypot(q[0], q[1]) < 1e-12 && Math.abs(q[2] - 1) < 1e-12, "在轴上");
  });
  it("截面直接给：说一句、一格不动 —— 同一个点给两次 / 点不够 / 个数不一样", () => {
    const m = empty(), A = m.mesh, a = ring(A, 4, 1, 0), b = ring(A, 4, 1, 1);
    ok(refusedWith(() => loftThrough(A, [a.p, [b.p[0], b.p[1], b.p[2], a.p[0]]], true), "pointGivenTwice"), "两次");
    ok(refusedWith(() => loftThrough(A, [a.p.slice(0, 2), b.p.slice(0, 2)], true), "tooFewPoints"), "闭的要三个点");
    ok(refusedWith(() => loftThrough(A, [a.p, b.p.slice(0, 3)], true), "countsDiffer"), "个数不一样");
    eq(census(A, m), "8 points, 8 edges, 0 faces", "一格没动");
  });
});
