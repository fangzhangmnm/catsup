// Codex (GPT-6) · 2026-12-21 · 第四刀的小例子。仓根运行 node experiments/20261221-brep-reading-cost/window.mjs
// 只验证方窗、整数坐标和简单斜率。三角形手工给定，不涉及产品切面、容差或大坐标。
import assert from "node:assert/strict";
import { lineFaceIntervals } from "../../src/systems/snap/align/solve.ts";

const points = [[0,0], [4,0], [4,4], [0,4], [1,1], [3,1], [3,3], [1,3]].map(([x,y]) => ({ x, y }));
const rings = [[0,1,2,3], [4,7,6,5]].map(r => r.map(i => points[i]));

// 窗框四周各一个梯形，可各自翻一次对角线。
function triangles(mask) {
  const out = [];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const [a,b,c,d] = [points[i], points[j], points[4+j], points[4+i]];
    if (mask & (1 << i)) out.push([a,b,c], [c,d,a]);
    else out.push([a,b,d], [b,c,d]);
  }
  return out;
}

// 直线 (t, m*t + y) 裁到逆时针三角形。每条边的左侧给一个不等式 k*t + v >= 0。
function clip([a,b,c], y, m) {
  let lo = -Infinity, hi = Infinity;
  for (const [p,q] of [[a,b], [b,c], [c,a]]) {
    const dx = q.x - p.x, dy = q.y - p.y;
    const k = dx * m - dy, v = dx * (y - p.y) + dy * p.x;
    if (k > 0) lo = Math.max(lo, -v / k);
    else if (k < 0) hi = Math.min(hi, -v / k);
    else if (v < 0) return null;
  }
  return lo <= hi ? [lo || 0, hi || 0] : null; // 把 −0 统一成 0
}

function segments(tris, y, m) {
  const intervals = tris.map(t => clip(t, y, m)).filter(Boolean).sort((a,b) => a[0] - b[0]);
  const out = [];
  for (const [lo,hi] of intervals) {
    const last = out.at(-1);
    if (!last || lo > last[1]) out.push([lo,hi]);
    else last[1] = Math.max(hi, last[1]);
  }
  return out.filter(([lo,hi]) => lo < hi);
}

const samples = [
  [2, 0, [[0,1], [3,4]]], [2, 1, [[0,2]]], [3, 0, [[0,4]]], [4, 1, []],
  [0, 1, [[0,1], [3,4]]], [1, 0, [[0,4]]], [0, 0, [[0,4]]], [5, 0, []],
];
for (const [y, m, expected] of samples) {
  for (let mask = 0; mask < 16; mask++) assert.deepEqual(segments(triangles(mask), y, m), expected);
  const current = lineFaceIntervals({ x: 0, y }, { x: 1, y: m }, rings);
  console.log(JSON.stringify({ y, m, current, expected }));
}
console.log("8 lines × 16 triangulations passed");
