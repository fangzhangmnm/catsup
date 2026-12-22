// GPT-6（小版本、变体未知）· Codex · 2026-12-21
// 复用第 4 刀的场景和相机，记录同一块区域在第 12 刀及本实验中的选择。
import assert from "node:assert/strict";
import { scene, box, cam } from "../20261221-brep-reading-cost/squares.mjs";
import { view, current } from "./scenes.mjs";
import { build, query } from "./visibility.mjs";
import { stats } from "./bench.mjs";
const { screen, vp } = view(800,800), area = box(560);
function time(fn) {
  const times = [];
  for (let i = 0; i < 20; i++) {
    const start = performance.now();
    fn();
    if (i>=5) times.push(performance.now()-start);
  }
  return stats(times)[0];
}
for (const [x,y,side,expected] of [[0,0,3,"0,1"],[5,5,2,"0"],[0,0,9.9,"0,1"],[0,.95,12,"0"],[0,0,12,""]]) {
  const { world, index, close } = scene(x,y,side);
  for (let k = 0; k < world.count; k++) world.shape(k).planarBrep = true;
  const make = () => build(world,cam,screen);
  const image = make(), result = { x,y,side,build:time(make) };
  for (const rule of ["window","crossing"]) {
    const before = () => current({world,cam,vp},area,rule,index);
    const after = () => query(image,area,rule);
    assert.equal(after().map(([k])=>k).join(), rule==="window" ? expected : expected==="" ? "1" : "0,1");
    result[rule] = { oldBack:before().length, old:time(before), reuse:time(after) };
  }
  console.log(JSON.stringify(result));
  close();
}
