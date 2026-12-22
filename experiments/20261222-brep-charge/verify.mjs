// GPT-6（小版本、变体未知）· Codex · 2026-12-22
// BRep 第 24 刀考古，基线 187bdf165。只对照吸附入口、候选和赢家，不计时。
// 用最小的吸附对象代替文档与工具。每块板、每根独立线各是一份摆放，均给同档权重。
import assert from "node:assert/strict";
import { OrbitCamera } from "../../src/view/camera.ts";
import { SNAP_FEEL, SNAP_PX } from "../../src/controller/feel.ts";
import { liveOf } from "../../src/derived-data/snap-world/live.ts";
import { snapPoint, resolvePlane, mkAxisPlane, NO_HAND, solvePoint } from "../../src/systems/snap/align/index.ts";
import { handView } from "../../src/systems/snap/align/occlusion.ts";
import { buildTargets } from "../../src/systems/snap/align/targets.ts";

const p = (x, y, z = 0) => ({ x, y, z });
const frame = { origin: p(0, 0), x: p(1, 0), y: p(0, 1), z: p(0, 0, 1) };
const plane = mkAxisPlane(frame.z, frame.origin);
const cam = Object.assign(new OrbitCamera(), { target: p(10, 10), halfH: 4, pitch: Math.PI / 2, yaw: -Math.PI / 2 });
const vp = { w: 800, h: 800 }, x = 401, y = 399; // 光标落在 (10.01, 10.01)，1 米投影为 100 手感像素
const args = [cam, vp, x, y, SNAP_PX, SNAP_FEEL];
const series = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));

function shape(points, ends, normal = null) {
  const rows = (count) => ({
    count, faceStart: Int32Array.from(series(count + 1, i => normal ? i : 0)), face: new Int32Array(normal ? count : 0),
  });
  const position = Float64Array.from(points.flatMap(q => [q.x, q.y, q.z]));
  return {
    planarBrep: true, coplanarTol: 1e-5,
    points: { ...rows(points.length), position },
    segments: { ...rows(ends.length / 2), ends: Int32Array.from(ends) },
    faces: normal ? { count: 1, plane: normal, planeOrigin: position.slice(0, 3), planar: [1], loopStart: [0, 4], loop: [0, 1, 2, 3] } : { count: 0 },
    tris: normal ? { count: 2, corners: [0, 1, 2, 0, 2, 3], face: [0, 0] } : { count: 0 },
  };
}
const edge = (a, b) => shape([a, b], [0, 1]);
function plate(angle) {
  const u = Math.cos(angle) / 4, v = Math.sin(angle) / 4, l = Math.hypot(u, v, 1);
  const at = (dx, dy) => p(10 + dx, 10 + dy, u * dx + v * dy);
  return shape([at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)], [0, 1, 1, 2, 2, 3, 3, 0],
    [-u / l, -v / l, 1 / l, -10 * (u + v) / l]);
}
const world = parts => ({
  count: parts.length, frame, tier: () => 0, shape: k => parts[k],
  matricesInto(m) { parts.forEach((_, i) => m.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], i * 12)); },
});
const snap = (parts, options = {}) => snapPoint(world(parts), ...args, { hand: NO_HAND, plane, ...options });
const targets = parts => buildTargets({
  L: liveOf(world(parts), q => cam.project(q, vp)), pf: cam, vp, x, y, radiusPx: 2 * SNAP_FEEL.eps.combo,
  eps: SNAP_FEEL.eps, plane: plane.plane, hand: handView(NO_HAND), own: new WeakMap(),
});

// 两段都差一截。额外递一个 JS 字段只用来观察选平面时是否转交，类型没有承诺支持它。
const h = { a: p(7, 10), b: p(9, 10) }, v = { a: p(10, 11), b: p(10, 13) };
const lines = [edge(h.a, h.b), edge(v.a, v.b)];
const kinds = [[], [h], [h, v]].map(chargedEdges => snap(lines, { chargedEdges }).kind);
console.log("充 0、1、2 条边", kinds, "选平面", resolvePlane(world(lines), ...args, { hand: NO_HAND, chargedEdges: [h, v] }).snap.kind);
assert.deepEqual(kinds, [null, "on-extension", "intersection"]);
assert.equal(snap(lines, { alignSources: [h.a] }).kind, "align");
assert.equal(snap([lines[0], edge(p(10, 9), p(10, 13))], { chargedEdges: [h] }).kind, "intersection");
const high = { a: p(10, 11, 1), b: p(10, 13, 1) };
assert.notEqual(snap([lines[0], edge(high.a, high.b)], { chargedEdges: [h, high] }).kind, "intersection");

// 零充能。只给求解器一个始终可见的回答，数送来判挡的合成交点次数。没有走遮挡去重。
const fan = series(32, i => {
  const at = t => p(10 + t * Math.cos(i * Math.PI / 32), 10 + t * Math.sin(i * Math.PI / 32));
  return edge(at(-3), at(1));
});
let calls = 0;
const solution = solvePoint({ pf: cam, vp }, { x, y }, targets(fan), {
  comboEps: SNAP_FEEL.eps.combo, rayParallelDeg: SNAP_FEEL.rayParallelDeg,
  hidden: () => { calls++; return false; }, spans1D: () => [],
});
console.log("32 条实段，判点挡回调次数", calls, "赢家来源", solution.used.map(c => c.tag.kind));
assert.equal(calls, 496);
const wedge = shape([p(9.9, 10.01), p(11.9, 10.81), p(11.9, 9.21)], [0, 1, 0, 2]);
const corner = snap([wedge]);
console.log("公共端点离光标 11 像素", corner);
assert.equal(corner.kind, "edge-align");
assert.ok(Math.abs(corner.p.x - 9.9) < 1e-9);

// 先造交线，再判端点是否胜出。
const front = edge(p(10.09, 10.01, 1), p(11.09, 10.01, 1));
for (const n of [2, 8, 16, 32]) {
  const plates = series(n, i => plate(2 * Math.PI * i / n));
  const count = parts => targets(parts).filter(c => c.tag.kind === "cross").length;
  const a = count(plates), b = count([...plates, front]), winner = snap([...plates, front]).kind;
  console.log("板数", n, "交线段数", a, "加前景端点后", b, "赢家", winner);
  assert.equal(a, n * (n - 1) / 2);
  assert.equal(b, a);
  assert.equal(winner, "endpoint");
  if (n === 2) assert.equal(snap(plates).kind, "cross-line");
}

// 模拟按屏距截断遗漏一个端点的后果。保留其它几何和遮挡，不运行第 22 刀的树。
const nearEdges = series(32, i => edge(p(7, 10 + i / 1000), p(11, 10 + i / 1000)));
const behind = series(32, i => edge(p(10.01 + i / 1000, 10.01, -1), p(10.01 + i / 1000, 11, -1)));
const excluded = { ...front, points: { ...front.points, snapExcluded: Uint8Array.of(1, 0) } };
for (const parts of [nearEdges, [plate(0), ...behind]]) {
  const all = snap([...parts, front]).kind, lost = snap([...parts, excluded]).kind;
  console.log("保留前景端点", all, "漏掉前景端点", lost);
  assert.equal(all, "endpoint");
  assert.notEqual(lost, "endpoint");
}
