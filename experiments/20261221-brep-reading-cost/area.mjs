// Codex (GPT-6) · 2026-12-21 · 第四刀，复现无洞方形的漏选，单量现有 pickArea 的查面成本。
// 仓根运行 node experiments/20261221-brep-reading-cost/area.mjs。相机和两张面的摆法参照 test/pick-circle-select.test.ts。
import assert from "node:assert/strict";
import { pickArea } from "../../src/systems/pick/index.ts";
import { scene, box, cam, vp, kinds } from "./squares.mjs";

for (const [x,y,side,expected] of [
  [0,0,0, [4,1,1,1]], [0,0,3, [4,0,1,1]], [5,5,2, [3,0,1,1]], [0,0,12, [0,0,0,1]],
]) {
  const { world, index, close } = scene(x,y,side);
  const result = (rule, xray = false) => pickArea(world, index, cam, vp, box(560), { rule, xray }).find(h => h.path[0] === "0");
  const w = result("window");
  const got = [w?.point.length ?? 0, w?.face.length ?? 0, result("crossing")?.face.length ?? 0, result("window", true)?.face.length ?? 0];
  console.log({ x, y, side, got });
  assert.deepEqual(got, expected); // c30ca18dc 的行为，非拟议的通过条件
  close();
}

const { world, index, close } = scene(0,0,3);
for (const n of [64, 256, 560]) {
  const region = box(n);
  for (const [rule, xray] of [["window", false], ["crossing", false], ["crossing", true]]) {
    const times = [];
    let hits = 0;
    for (let i = 0; i < 9; i++) {
      const t = performance.now();
      const got = pickArea(world, index, cam, vp, region, { kinds, rule, xray });
      if (i >= 2) times.push(performance.now() - t);
      hits += got.length;
    }
    console.log(JSON.stringify({ node: process.version, n, rule, xray, ms: +times.sort((a,b) => a-b)[3].toFixed(4), hits }));
  }
}
close();
