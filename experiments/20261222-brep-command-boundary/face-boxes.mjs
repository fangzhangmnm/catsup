// GPT-6（小版本、变体未知）· Codex · 2026-12-22 · BRep 第 7 刀。
// 只核提案中面包围盒的数组容量。无建树、查询、更新，不计 JS 对象、订阅和临时空间。
// 运行 node experiments/20261222-brep-command-boundary/face-boxes.mjs
import assert from "node:assert/strict";

const page = 256;
function allocate(slots, links) {
  const buffers = [];
  for (let i = 0; i < slots; i += page) {
    buffers.push(new Float64Array(6 * page), new Int32Array(links * page));
  }
  return buffers;
}

function allocatedBytes(faceEnd, maxLive) {
  const leaves = allocate(faceEnd, 1); // 叶子直接用面下标，存父节点
  const branches = allocate(Math.max(0, maxLive - 1), 4); // 父、左、右、高度
  return [...leaves, ...branches].reduce((sum, view) => sum + view.byteLength, 0);
}
for (const [end, count] of [[0, 0], [1, 1], [1000, 1000], [10000, 10000],
  [50000, 50000], [100000, 100000], [100000, 10000]]) {
  const bytes = allocatedBytes(end, count);
  const capacity = n => Math.ceil(n / page) * page;
  assert.equal(bytes, 52 * capacity(end) + 64 * capacity(Math.max(0, count - 1)));
  console.log({ end, maxLive: count, bytes });
}
