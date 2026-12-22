// GPT-6（小版本、变体未知）· Codex · 2026-12-21
// 只在 Node 量。基线含场景和预先生成的手势。分开记类型数组、JS 堆，采样点之间的峰值未知。
import { fixture, drag } from "./bench.mjs";
import { build, query } from "./visibility.mjs";

if (!global.gc) throw Error("node --expose-gc memory.mjs");
function sample() {
  const { heapUsed, arrayBuffers } = process.memoryUsage();
  return { heapUsed, arrayBuffers };
}
async function collect() {
  // 离开上一轮的调用栈，给 V8 清理外部缓冲区的机会。
  for (let i = 0; i < 3; i++) {
    await new Promise(resolve => setImmediate(resolve));
    global.gc();
  }
  return sample();
}
function diff(a,b) {
  return { heap: a.heapUsed-b.heapUsed, buffers: a.arrayBuffers-b.arrayBuffers };
}
async function run(n, copies) {
  const scene = fixture(n,copies);
  const { world, cam, vp, screen } = scene;
  const areas = drag(vp,40,true);
  const make = () => build(world,cam,screen);
  const ask = (im,a) => query(im,a,"window",k=>k===0)[0]?.[1].length ?? 0;
  ask(make(),areas[0]);
  globalThis.keep = { scene, areas };
  const base = await collect();
  let im = make();
  const built = diff(sample(),base), held = diff(await collect(),base);
  let count = 0, heap = 0, buffers = 0;
  for (const a of areas) {
    count += ask(im,a);
    const now = diff(sample(),base);
    heap = Math.max(heap, now.heap);
    buffers = Math.max(buffers,now.buffers);
  }
  const afterQueries = diff(await collect(),base);
  const bytes = im.retained;
  im = null;
  const released = diff(await collect(),base);
  globalThis.keep = null;
  // 让场景和手势样本活过最后一次 GC。
  console.log({ n, copies, frames:areas.length, parts:world.count, width:screen.cols,
    projection:cam.projection, count, bytes, built, held, sampledMax:{heap,buffers}, afterQueries, released });
}
for (const [n,copies] of [[100,0],[100,1024],[316,0]]) await run(n,copies);
