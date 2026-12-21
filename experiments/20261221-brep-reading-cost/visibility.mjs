// Codex (GPT-6) · 2026-12-21 · 第四刀的可见性探针。只测正交、矩形、每份摆放一张实心方形面。
// 和 area.mjs 共用场景。仓根运行 node experiments/20261221-brep-reading-cost/visibility.mjs。
import assert from "node:assert/strict";
import { pickAt, pickArea } from "../../src/systems/pick/index.ts";
import { hitTri } from "../../src/systems/snap/align/occlusion.ts";
import { scene, box, cam, vp, kinds } from "./squares.mjs";

const region = box(560);
const { minX, minY, maxX, maxY } = region;
const inside = (x, y) => x >= minX && x <= maxX && y >= minY && y <= maxY;

// 正交投影下，单个三角形的覆盖是凸的，深度是屏幕位置的仿射函数。
// 同一片三角形在四角都比全部待查面最近的顶点还近，才跳过这块。跨片和深度相近时保留逐格检查。
function covered(world, local, pending, o, u, v, d) {
  let nearest = Infinity;
  for (const k of pending) {
    const { wp, near } = local[k], C = world.shape(k).tris.corners;
    for (const t of near.tris) for (let j = 0; j < 3; j++) {
      const a = C[3*t+j]*3;
      const depth = (wp[a]-o.x)*d.x + (wp[a+1]-o.y)*d.y + (wp[a+2]-o.z)*d.z;
      nearest = Math.min(nearest, depth);
    }
  }
  const corners = [o, u, v, { x: u.x+v.x-o.x, y: u.y+v.y-o.y, z: u.z+v.z-o.z }];
  for (const [k,{ wp, near }] of local.entries()) {
    if (pending.has(k)) continue;
    const C = world.shape(k).tris.corners;
    for (const t of near.tris) {
      if (corners.every(p => {
        const s = hitTri(p.x,p.y,p.z,d.x,d.y,d.z,wp,C[3*t],C[3*t+1],C[3*t+2]);
        return s > 0 && s + 1e-6 < nearest;
      })) return true;
    }
  }
  return false;
}

// 用格心找一次可见就够。尚未证实的面才需要遍历。遮挡物始终全部参赛。
function visible(world, index, whole, skip) {
  const pending = new Set(), found = new Set();
  let probes = 0, blocks = 0, skipped = 0, pixels = 0;
  const parts = index.prepare(400, 400, 280);
  for (const [k, { scr, near }] of parts.entries()) {
    if (!near.tris.length) continue;
    const loop = world.shape(k).faces.loop;
    if (!whole || loop.every(i => inside(scr[2*i], scr[2*i+1]))) pending.add(k);
  }
  const record = k => { if (pending.delete(k)) found.add(k); };
  for (const k of pending) {
    const { scr, near } = parts[k], C = world.shape(k).tris.corners;
    for (const t of near.tris) {
      const a = C[3*t]*2, b = C[3*t+1]*2, c = C[3*t+2]*2;
      const x = Math.floor((scr[a]+scr[b]+scr[c])/3) + 0.5;
      const y = Math.floor((scr[a+1]+scr[b+1]+scr[c+1])/3) + 0.5;
      if (!inside(x,y)) continue;
      const hit = pickAt(world, index, cam, vp, x, y, { kinds, tolerance: 0 });
      probes++;
      if (hit) record(Number(hit.path[0]));
      if (!pending.has(k)) break;
    }
  }

  // 每块借一次候选。正交相机的射线平行，原点随屏幕位置线性变化。
  const step = 32;
  for (let y0 = minY; pending.size && y0 < maxY; y0 += step) {
    for (let x0 = minX; pending.size && x0 < maxX; x0 += step) {
      const local = index.prepare(x0+step/2, y0+step/2, step/2);
      blocks++;
      if (!local.some((part,k) => pending.has(k) && part.near.tris.length)) continue;
      const { origin: o, dir: d } = cam.ray(x0+0.5, y0+0.5, vp);
      const u = cam.ray(x0+step+0.5, y0+0.5, vp).origin;
      const v = cam.ray(x0+0.5, y0+step+0.5, vp).origin;
      if (skip && covered(world, local, pending, o, u, v, d)) { skipped++; continue; }
      for (let j = 0; pending.size && j < step && y0+j < maxY; j++) {
        for (let i = 0; pending.size && i < step && x0+i < maxX; i++) {
          const x = o.x + ((u.x-o.x)*i + (v.x-o.x)*j)/step;
          const y = o.y + ((u.y-o.y)*i + (v.y-o.y)*j)/step;
          const z = o.z + ((u.z-o.z)*i + (v.z-o.z)*j)/step;
          pixels++;
          let best = Infinity, front = -1;
          for (let k = 0; k < local.length; k++) {
            const { wp, near } = local[k], C = world.shape(k).tris.corners;
            for (let n = 0; n < near.tris.length; n++) {
              const t = near.tris[n];
              const s = hitTri(x,y,z,d.x,d.y,d.z,wp,C[3*t],C[3*t+1],C[3*t+2]);
              if (s > 0 && s < best) { best = s; front = k; }
            }
          }
          record(front);
        }
      }
    }
  }
  return { faces: [...found].sort(), probes, blocks, skipped, pixels };
}

assert.equal(cam.projection, "ortho");
for (const [x,y,side,wholeExpected,crossExpected] of [
  [0,0,3, [0,1], [0,1]], [5,5,2, [0], [0,1]], [0,0,9.9, [0,1], [0,1]],
  [0,0.95,12, [0], [0,1]], // 底边只露出 y = 648.5 这一排格心
  [0,0,12, [], [1]],
]) {
  const { world, index, close } = scene(x,y,side);
  const ref = pickArea(world, index, cam, vp, region, { kinds, rule: "crossing" });
  assert.deepEqual(ref.map(h => Number(h.path[0])).sort(), crossExpected);
  for (const whole of [true, false]) for (const skip of side === 12 && y === 0 && whole ? [false,true] : [true]) {
    const times = [];
    let result;
    for (let n = 0; n < 20; n++) {
      const start = performance.now();
      result = visible(world, index, whole, skip);
      if (n >= 5) times.push(performance.now() - start);
      assert.deepEqual(result.faces, whole ? wholeExpected : crossExpected);
    }
    console.log(JSON.stringify({ x, y, side, whole, skip, ...result, ms: +times.sort((a,b) => a-b)[7].toFixed(4) }));
  }
  close();
}
