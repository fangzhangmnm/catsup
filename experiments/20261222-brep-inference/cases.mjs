// GPT-6（小版本、变体未知）· Codex · 2026-12-22
// BRep 第 24 刀，cc5a7c586。指定候选，跑现有求解器。没有实现工具、充能、遮挡或空间索引。
// 对照旧程序的斜边。用 align 表示方向、intersection 表示垂足，只验证几何与排序，不冒充产品的新标签。
import assert from "node:assert/strict";
import { OrbitCamera } from "../../src/view/camera.ts";
import { SNAP_FEEL } from "../../src/controller/feel.ts";
import { RANK, solvePoint } from "../../src/systems/snap/align/solve.ts";

const p = (x, y, z = 0) => ({ x, y, z });
const pf = Object.assign(new OrbitCamera(), { target: p(13, 13), halfH: 4, pitch: Math.PI / 2, yaw: -Math.PI / 2 });
const vp = { w: 1000, h: 800 }, eps = SNAP_FEEL.eps;
const solve = (q, candidates, hidden = () => false) => solvePoint({ pf, vp }, pf.project(q, vp), candidates, {
  comboEps: eps.combo, rayParallelDeg: SNAP_FEEL.rayParallelDeg, hidden,
});
const point = (q, kind, tier = 0) => ({
  locus: { dim: 0, p: q }, tag: { kind }, tier, eps: eps.point, rank: RANK[kind],
});
const line = (a, dir, kind = "align", len) => ({
  locus: { dim: 1, a, dir, len }, tag: { kind, src: a },
  rank: kind === "edge" ? RANK.edge : RANK.axisLine, eps: kind === "edge" ? eps.edge : eps.line,
});
const check = (q, candidates, expected) => {
  const { p: a } = solve(q, candidates);
  assert.ok(Math.hypot(a.x - expected.x, a.y - expected.y, a.z - expected.z) < 1e-9);
};
const A = p(9.5, 12.75), B = p(10, 10), H = p(11, 10.75), u = p(0.8, 0.6), v = p(0.6, -0.8);
const wall = line(B, u, "edge", 5), foot = point(H, "intersection");
assert.equal((A.x - H.x) * 4 + (A.y - H.y) * 3, 0);
check(p(11.04, 10.78), [wall, foot, line(A, v)], H);
check(p(11.088, 13.966), [wall, foot, line(A, u)], p(11.1, 13.95));
check(p(11.616, 9.962), [wall, line(H, v)], p(11.6, 9.95));
assert.equal(solve(p(11.616, 9.962), [wall]), null);
check(p(15.188, 13.916), [wall, line(B, u, "edgeExt")], p(15.2, 13.9));
// 可靠圆弧的已知顶点 (12,11)，圆心 (11,11)，切向竖直，弦方向不同。
const vertex = p(12, 11);
check(p(12.02, 12), [line(vertex, p(0, 1))], p(12, 12));
console.log("给出正确的候选后，延长、平行、垂足、定面垂线、切向的几何样例通过");

// 同位同类，现有求解器只用 tag 分胜负，同标签仍受输入顺序影响。两档手工给定。
const O = p(13, 13);
const endpoint = (px, tier) => point(p(13 + px / 100, 13), "endpoint", tier);
const local = endpoint(4, 0), foreign = endpoint(3.5, 1);
const first = candidates => solve(O, candidates).used[0];
assert.equal(first([foreign, local]), local);
assert.equal(first([local, endpoint(2, 1)]).tier, 1);
const x = endpoint(0, 0), y = endpoint(0, 1);
assert.equal(first([x, y]), x);
assert.equal(first([y, x]), y);
console.log("同位同标签，输入次序对调，赢家档位", first([x, y]).tier, first([y, x]).tier);

// 即使有可见端点，工具线与另一条线的合成也可能打平或超过。不能假定所有轨迹的秩都低于端点。
const tool = { ...line(O, p(1, 0), "tool"), rank: RANK.endpoint };
const high = solve(O, [local, tool, line(O, p(0, 1))]);
assert.equal(high.used.length, 2);
assert.equal(high.rank, RANK.endpoint);
console.log("端点秩相同时仍需比较，交点胜出", high.used.map(c => c.tag.kind));

// 第 22 刀的 K 仅用作样例。后面板上的点距指针 < 1 手感像素。前景点距指针 8。
const hidden = q => q.z < 0;
const back = Array.from({ length: 32 }, (_, i) => point(p(13 + i / 4000, 13, -1), "endpoint"));
const front = point(p(13.08, 13, 1), "endpoint"), all = [...back, front];
assert.equal(solve(O, all.slice(0, 32), hidden), null);
assert.equal(solve(O, all, hidden).used[0], front);
console.log("屏距前 32 个全被挡，第 33 个是赢家");
