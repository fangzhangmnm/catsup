// GPT-6（小版本、变体未知）· Codex · 2026-12-22
// 在 CatsUp 用 node experiments/20261222-brep-face-sides/check.mjs 运行。
// 对照旧程序的真实命令和现行撤销库的记账。只用内存，不改产品，不测速度。
import assert from "node:assert/strict";
import { Kernel } from "../../src/kernel/kernel.ts";
import { backSideOf } from "../../src/kernel/face-sides.ts";
import { Scene } from "../../src/scene/scene.ts";
import { BUILTIN_BACK_SLOT } from "../../src/scene/builtin-materials.ts";
import { applyOp, faceKey } from "../../src/editor/ops.ts";
import { withFront } from "../../src/editor/op-locks.ts";
import { Arrays, Workpiece } from "../../src/document-model/undo/index.ts";
import { PLANAR_BREP_TRI_MESH } from "../../src/derived-data/tri-mesh/from-planar-brep.ts";

const p = (x, y, z = 0) => ({ x, y, z });
const up = p(0, 0, 1), down = p(0, 0, -1);
const rect = (x, h) => {
  const v = [p(x, 0), p(x + 1, 0), p(x + 1, h), p(x, h)];
  return v.map((a, i) => [a, v[(i + 1) % 4]]);
};
function model() {
  const scene = new Scene(new Kernel());
  const at = { def: scene.root, group: null };
  const k = scene.brep(scene.root).kernel;
  const draw = (segs, front) => {
    const op = { op: "addEdges", at, segs };
    applyOp(scene, front ? withFront(op, () => front) : op);
  };
  const normal = id => {
    const back = backSideOf(k, id, scene.brep(scene.root).materialSlots.indexOf(BUILTIN_BACK_SLOT));
    if (back == null) return null;
    const { x, y, z } = k.planeOf(id).plane.n, d = back === 1 ? 1 : -1;
    return p(x * d, y * d, z * d);
  };
  return { scene, at, k, draw, normal };
}
for (const [dir, want] of [[up, 1], [down, -1], [p(1, 0), 0], [undefined, 0]]) {
  const { k, draw, normal } = model();
  draw(rect(0, 1), dir);
  const z = normal(k.faces()[0].id)?.z ?? 0;
  assert.equal(z, want);
  console.log("旧版地面，方向", dir, "正面 Z（0 表示无唯一正面）", z);
}
for (const front of [up, down]) for (const dir of [1, -1]) {
  const { scene, at, k, draw, normal } = model();
  draw(rect(0, 1), front);
  const f = k.faces()[0].id, n = k.planeOf(f).plane.n;
  // 故意把工具方向给反，检查是否仍尊重原面。
  applyOp(scene, { op: "pushpull", at, face: faceKey(k, f), dist: dir * Math.sign(n.z), front: front === up ? down : up });
  const outward = k.faces().filter(({ id }) => {
    const a = k.faceRings3(id).outer[0], v = normal(id);
    assert.ok(v);
    return (a.x - .5) * v.x + (a.y - .5) * v.y + (a.z - dir * .5) * v.z > 0;
  }).length;
  assert.equal(k.faces().length, 6);
  assert.equal(outward, front.z === dir ? 6 : 0);
  console.log("旧版原面", front.z, "推拉", dir, "朝外", outward, "朝内", 6 - outward);
}
// 两块旧墙朝向相反。在中间补梯形，指定共边长和视线。两格时把补片一分为二。
function bridge(left, right, front, two = false, split = false) {
  const { k, draw, normal } = model();
  const end = two ? 3 : 2;
  draw(rect(0, left), up);
  draw(rect(end, right), down);
  if (split) draw([[p(end, 0), p(end, right / 2)]]);
  const segs = two ? [
    [p(1, 0), p(2, 0)], [p(2, 0), p(3, 0)], [p(1, left), p(2, left)],
    [p(2, left), p(3, right)], [p(2, 0), p(2, left)]
  ]
    : [[p(1, 0), p(end, 0)], [p(1, left), p(end, right)]];
  draw(segs, front);
  return k.faces().map(({ id }) => [Math.min(...k.faceRings3(id).outer.map(q => q.x)), normal(id)?.z ?? 0])
    .sort((a, b) => a[0] - b[0]).map(a => a[1]);
}
for (const [args, want] of [
  [[3, 2, down], [1, 1, -1]], [[2, 3, up], [1, -1, -1]], [[2, 3, up, false, true], [1, -1, -1]],
  [[2, 2, up], [1, 1, -1]], [[2, 2, down], [1, -1, -1]], [[2, 2, undefined], [1, 0, -1]],
  [[3, 2, down, true], [1, 1, -1, -1]]
]) {
  const result = bridge(...args);
  console.log("旧版补面", args, "各面正向 Z", result);
  assert.deepEqual(result, want);
}

// 围四堵墙，起始墙指定朝里或朝外。补齐顶边时故意把画者放在另一侧。
for (const inside of [1, -1]) {
  const { draw, k, normal } = model();
  const v = [p(0, 0), p(1, 0), p(1, 1), p(0, 1)];
  const top = v.map(({ x, y }) => p(x, y, 2));
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const wall = [v[i], v[j], top[j], top[i]];
    const dir = i === 0 ? p(0, inside) : p(0, 0, inside);
    draw(wall.map((a, n) => [a, wall[(n + 1) % 4]]), dir);
  }
  const ceiling = k.faces().filter(({ id }) => k.faceRings3(id).outer.every(a => a.z === 2));
  assert.equal(ceiling.length, 1);
  const z = normal(ceiling[0].id)?.z;
  console.log("旧版墙面朝", inside === 1 ? "内" : "外", "天花板正向 Z", z);
  assert.equal(z, -inside);
}

// 纯数组对照。固定角与点的对应，每个四边面有自己的四个角、四条边。
// 只建会改写的列及索引目标，模拟已配置的列。用历史给出的字节核算，不估 RSS。
function cost(total, changed, wind) {
  const wp = new Workpiece(), arrays = new Arrays(wp, "geometry");
  const count = total * 4;
  const ints = (n, fn) => Int32Array.from({ length: n }, (_, i) => fn(i));
  const prev = i => (i & ~3) + ((i + 3) % 4), next = i => (i & ~3) + ((i + 1) % 4);
  let table, rows, patches;
  if (wind) {
    arrays.loadTable("edge", count, []);
    arrays.loadTable("corner", count, [
      { spec: { name: "next", type: "index", of: "corner" }, data: ints(count, next) },
      { spec: { name: "edge", type: "index", of: "edge" }, data: ints(count, i => i) }
    ]);
    table = "corner";
    rows = ints(4 * changed, i => i);
    const back = ints(rows.length, prev);
    patches = [["next", back], ["edge", back]];
  } else {
    arrays.loadTable("face", total, [{ spec: { name: "front_reversed", type: "bool" }, data: new Uint8Array(total) }]);
    table = "face";
    rows = ints(changed, i => i);
    patches = [["front_reversed", new Uint8Array(changed).fill(1)]];
  }
  const a = arrays.table(table), step = wp.begin();
  for (const [name, values] of patches) a.set(step.pass, name, rows, values);
  step.commit();
  const bytes = wp.history.usageBytes();
  assert.equal(bytes, (wind ? 64 : 5) * changed + (wind ? 144 : 128));
  assert.ok(wp.history.undo());
  for (const [name] of patches) assert.equal(a.column(name)[0], name === "next" ? 1 : 0);
  assert.ok(wp.history.redo());
  for (const [name, values] of patches) assert.equal(a.column(name)[0], values[0]);
  // 模拟已有列上改格子的通知，验证当前切面缓存的失效判据。
  const tri = PLANAR_BREP_TRI_MESH.touched({ tables: new Map([[table, { columns: patches.map(p => p[0]) }]]) });
  assert.equal(tri, wind ? "rebuild" : "clean");
  console.log({ total, changed, wind, bytes, tri });
}
for (const changed of [1, 100000]) for (const wind of [true, false]) cost(100000, changed, wind);
