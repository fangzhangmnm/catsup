// GPT-6（小版本、变体未知）· Codex · 2026-12-21
// 把屏上每轴加倍。另让 32 份共享同一面、挡住相同的格，展示建图对重叠的敏感性。
import { view, scene, panel, move } from "./scenes.mjs";
import { fixture, measure } from "./bench.mjs";
console.log(measure(fixture(100,0,1488,2266)));
const v = view(744,1133,"persp"), {w,h} = v.vp;
const sheet = panel(v,.05*w,.05*h,.95*w,.95*h,0);
for (const layers of [1,32]) {
  const poses = Array.from({length:layers},(_,i)=>move(-i*.001));
  console.log(measure(scene(v,poses.map(()=>sheet),poses)));
}
