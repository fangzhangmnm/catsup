// GPT-6（小版本、变体未知）· Codex · 2026-12-21
// 固定相机，框角或套索末点连续移动。Node 和独立浏览器页共用这一份。
import { build, query } from "./visibility.mjs";
import { view, scene, tiles, panel, indexed, current, rect, move } from "./scenes.mjs";
import { aimAt } from "../../src/systems/pointer-frame/aim.ts";
import { pickArea } from "../../src/systems/pick/index.ts";
import { indexBytes } from "../../src/derived-data/screen-index/index.ts";

const only = k => k === 0;
const now = () => performance.now();
const round = ms => Math.round(ms * 1000) / 1000;
export function stats(samples) {
  samples.sort((a,b) => a-b);
  const at = q => round(samples[Math.ceil(samples.length*q)-1]);
  return [at(.5), at(.95)];
}

export function fixture(n, copies = 0, cols = 744, rows = 1133) {
  const v = view(cols, rows, "persp"), { w, h } = v.vp;
  const shapes = [tiles(v,n), panel(v,.34*w,.24*h,.67*w,.68*h,1,2,false)];
  const transforms = [move(), move()];
  const tile = panel(v,0,0,.012*w,.012*h,.5);
  for (let i = 0; i < copies; i++) {
    shapes.push(tile);
    transforms.push(move(0, (i%32)*.08, -Math.floor(i/32)*.1));
  }
  return scene(v, shapes, transforms);
}

export function drag(vp, frames, useLasso) {
  const { w, h } = vp;
  const snap = (x,y) => aimAt(vp,x,y);
  return Array.from({ length: frames }, (_, i) => {
    const t = i / (frames-1);
    if (!useLasso) {
      const a = snap(.025*w,.025*h), b = snap((.15+.83*t)*w,(.22+.76*t)*h);
      return rect(a.x,a.y,b.x,b.y);
    }
    // 左上起，经右侧凹口到右下，再逐帧沿底边向左拖。
    const path = [[.025*w,.025*h],[.97*w,.025*h],[.97*w,.36*h],[.6*w,.36*h],[.6*w,.44*h],[.97*w,.44*h],[.97*w,.95*h]];
    for (let j = 0; j <= i; j++) path.push([(.96-.93*j/(frames-1))*w, (.95-.01*(j%2))*h]);
    return { pts: path.map(([x,y]) => snap(x,y)) };
  });
}

export function measure(s, { frames = 40, baseline = false, useLasso = false } = {}) {
  const { world, cam, vp, screen } = s, areas = drag(vp, frames, useLasso);
  const result = { faces: world.shape(0).faces.count, parts: world.count, grid: [screen.cols,screen.rows],
    drag: useLasso ? "lasso" : "box", frames };
  // 先热一次。每次首建独立计，最后一次的图留给拖动。基线借已建屏幕索引。
  build(world, cam, screen);
  let image;
  const times = [];
  for (let i = 0; i < 5; i++) {
    image = null;
    const start = now();
    image = build(world, cam, screen);
    times.push(now()-start);
  }
  result.buildMs = stats(times)[0];
  result.bytes = { held: image.retained, buildExtra: image.scratch, perQuery: image.next };
  const probe = baseline ? indexed(s) : null;
  if (probe) result.indexEstimate = indexBytes(probe.index);
  for (const rule of ["window", "crossing"]) {
    const run = area => query(image, area, rule, only)[0]?.[1] ?? [];
    const old = area => current(s, area, rule, probe.index);
    const samples = [], before = [];
    let count = 0, oldCount = 0;
    for (const area of areas.slice(-3)) { run(area); if (probe) old(area); }
    for (const area of areas) {
      let start = now();
      count += run(area).length;
      samples.push(now()-start);
      if (probe) {
        start = now();
        oldCount += old(area).length;
        before.push(now()-start);
      }
    }
    result[rule] = { ms: stats(samples), count };
    if (probe) Object.assign(result[rule], { currentMs: stats(before), currentCount: oldCount });
  }
  if (probe && !useLasso) {
    // 对照当前即使关掉三种输出也会做的工作，包括点的遮挡。
    const opts = { kinds: { points: false, edges: false, faces: false }, only: path => path[0] === "0" };
    result.noOutputMs = stats(areas.map(area => {
      const start = now();
      pickArea(world, probe.index, cam, vp, area, opts);
      return now()-start;
    }));
  }
  probe?.close();
  return result;
}
