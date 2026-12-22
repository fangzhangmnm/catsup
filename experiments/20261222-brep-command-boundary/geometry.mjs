// GPT-6（小版本、变体未知）· Codex · 2026-12-22
// 第 7 刀只核提案里的数例，不实现结算机。Node 24，格作单位。
// node experiments/20261222-brep-command-boundary/geometry.mjs
import assert from "node:assert/strict";
import { PLANAR_BREP_GRID } from "../../src/document-model/geometry-type/planar-brep.ts";

const { snapRadius: r, planeTolerance: tau, coordinateLimit: L } = PLANAR_BREP_GRID;
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const sub = (a, b) => a.map((x, i) => x - b[i]);
const norm2 = a => dot(a, a);
const within = (p, n, d) => dot(p, n) ** 2 <= d ** 2 * norm2(n);
const world = (o, p) => p.map(x => o + x);
const delta = (o, p) => sub(world(o, p), world(o, [0, 0, 0]));
// 以下各例在相减后才乘。局部量都很小，乘积为安全整数。
for (const o of [0, L - 200, -L + 200]) {
  // x = 101z 与 x = 50 同时满足必有 z = 50/101。取 y 相差 100 的两个共享端点。
  assert.notEqual(50 % 101, 0);
  for (const y of [0, 100]) {
    const p = delta(o, [50, y, 0]);
    assert.ok(within(p, [1, 0, -101], tau));
    assert.ok(!within(p, [1, 0, -101], 0));
    assert.ok(within(sub(p, [50, 0, 0]), [1, 0, 0], 0));
  }

  // N15。删 z 使两点重叠，面内切向投影却把它们分开。
  const n = [2, 2, 3], u = [1, -1, 0], v = [3, 3, -4];
  const hi = delta(o, [0, 0, 12]), lo = delta(o, [0, 0, -12]);
  assert.ok(within(hi, n, tau) && within(lo, n, tau));
  assert.ok(norm2(sub(hi, lo)) > r ** 2);
  assert.deepEqual(hi.slice(0, 2), lo.slice(0, 2));
  assert.equal(dot(u, n), 0);
  assert.equal(dot(v, n), 0);
  assert.equal(dot(u, v), 0);
  assert.notEqual(dot(v, hi), dot(v, lo));

  // N17。P 应切入 AB，切后 A 到 PB 的最近点却落在段内且过近。
  const b = delta(o, [30, 0, 0]), p = delta(o, [5, 20, 0]);
  const pb = sub(b, p), pa = p.map(x => -x);
  assert.ok(norm2(p) > r ** 2 && norm2(p) <= 2 * r ** 2);
  assert.ok(norm2(pb) > r ** 2 && norm2(b) > r ** 2);
  assert.ok(0 < p[0] && p[0] < b[0] && p[1] === r);
  assert.ok(0 < dot(pa, pb) && dot(pa, pb) < norm2(pb));
  assert.ok(norm2(pa) * norm2(pb) - dot(pa, pb) ** 2 <= r ** 2 * norm2(pb));
}
console.log("无格点交线、正交投影和反切三例在原点与 ±L 附近都成立。");
