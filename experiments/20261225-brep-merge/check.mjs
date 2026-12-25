// GPT-6（小版本、变体未知）· Codex · 2026-12-25
// 第 30 刀设计探针。node experiments/20261225-brep-merge/check.mjs
// 只比圈上的位置、行和来源。第 31 刀还需拿真实原子验表、引用、回滚。
import assert from "node:assert/strict";

const ring = text => [...text].map((point, id) => ({ point, id, sources: [id] }));
const turn = (xs, k) => [...xs.slice(k), ...xs.slice(0, k)];
const forward = (xs, clockwise) => clockwise ? [...xs].reverse() : xs;
const byStart = xs => turn(xs, xs.findIndex(x => x.sources.includes(0)));

// 从一个断开同点段的位置开始，按正面走向把每一段读完。
function shrink(stored, clockwise, from, into) {
  const xs = forward(stored, clockwise);
  const dest = c => c.point === from ? into : c.point;
  const start = xs.findIndex((c, i) => dest(c) !== dest(xs.at(i - 1)));
  if (start < 0) return [];
  const blocks = [];
  for (const c of turn(xs, start)) {
    if (!blocks.length || dest(c) !== dest(blocks.at(-1)[0])) blocks.push([]);
    blocks.at(-1).push(c);
  }
  if (blocks.length < 3) return [];
  return forward(blocks.map(block => {
    const point = dest(block[0]);
    const kept = block.length === 1 ? block[0] : block.findLast(c => c.point === into);
    return { point, id: kept.id, sources: block.flatMap(c => c.sources) };
  }), clockwise);
}

// 独立对照。只看最初每一步从哪走到哪，删掉两端同点的步子。
// 每个剩下的出边倒推到上一次入边，应该正好收到这一段的全部角。
function projected(xs, map) {
  const edges = xs.map((c, i) => [map[c.point], map[xs[(i + 1) % xs.length].point], i])
    .filter(([a, b]) => a !== b);
  if (edges.length < 3) return [];
  return edges.map(([point, , out], i) => {
    const prev = edges.at(i - 1)[2];
    const sources = [];
    for (let j = out; j !== prev; j = (j + xs.length - 1) % xs.length) sources.unshift(xs[j].id);
    return { point, sources };
  });
}

const trace = xs => byStart(xs).map(({ point, sources }) => ({ point, sources }));
function check(text) {
  const xs = ring(text);
  const one = projected(xs, { A: "C", B: "B", C: "C", D: "D", E: "E" });
  const both = projected(xs, { A: "C", B: "C", C: "C", D: "D", E: "E" });
  const expected = byStart(shrink(xs, false, "A", "C"));
  assert.deepEqual(trace(expected), trace(one), text);
  for (const clockwise of [false, true]) {
    const stored = turn(forward(xs, clockwise), 1);
    const first = shrink(stored, clockwise, "A", "C");
    assert.deepEqual(byStart(forward(first, clockwise)), expected, text);
    const ab = shrink(first, clockwise, "B", "C");
    const ba = shrink(shrink(stored, clockwise, "B", "C"), clockwise, "A", "C");
    for (const result of [ab, ba]) {
      assert.deepEqual(trace(forward(result, clockwise)), trace(both), text);
    }
  }
}

// 先验明原反例保留的是哪个角。不同的 id 也充当不同角值的标签。
const first = shrink(ring("ABCDE"), false, "A", "C");
assert.equal(byStart(first).map(c => c.point).join(""), "CBCDE");
const last = byStart(shrink(first, false, "B", "C"));
assert.deepEqual(last[0], { point: "C", id: 2, sources: [0, 1, 2] });
assert.equal(last.map(c => c.point).join(""), "CDE");
check("ABCDE");
let count = 0;
function visit(text) {
  if (text.length >= 3 && text.at(-1) !== text[0]) {
    check(text);
    count++;
  }
  if (text.length < 8) for (const p of "ABCD") if (p !== text.at(-1)) visit(text + p);
}
visit("");
console.log(`${count} cyclic words plus ABCDE passed`);
