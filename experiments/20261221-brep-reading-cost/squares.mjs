// Codex (GPT-6) · 2026-12-21 · 两个框选实验共用的方形，摆法参照 test/pick-circle-select.test.ts。
import assert from "node:assert/strict";
import { ownFaces } from "../../src/derived-data/snap-target/index.ts";
import { ScreenIndexes, cameraView } from "../../src/derived-data/screen-index/index.ts";
import { OrbitCamera } from "../../src/view/camera.ts";

const cam = new OrbitCamera(), vp = { w: 800, h: 800 };
cam.target = { x: 0, y: 0, z: 0 };
cam.halfH = 8; cam.pitch = 1.5; cam.yaw = -Math.PI / 2;
const box = n => ({ minX: 400 - n / 2, minY: 400 - n / 2, maxX: 400 + n / 2, maxY: 400 + n / 2 });

function square(x, y, side, z) {
  const r = side / 2, ends = Int32Array.of(0,1,1,2,2,3,3,0);
  const loopStart = Int32Array.of(0,4), loop = Int32Array.of(0,1,2,3);
  const own = ownFaces(4, ends, loopStart, loop);
  const position = Float64Array.of(x-r,y-r,z, x+r,y-r,z, x+r,y+r,z, x-r,y+r,z);
  return {
    asset: String(z), coplanarTol: 1e-6, motion: { points: null, segments: null, faces: null },
    points: { count: 4, position, row: loop, ...own.points },
    segments: { count: 4, ends, row: loop, ...own.segments },
    faces: { count: 1, loopStart, loop, row: Int32Array.of(0), plane: Float64Array.of(0,0,1,z), planar: Uint8Array.of(1) },
    tris: { count: 2, corners: Int32Array.of(0,1,2,0,2,3), face: Int32Array.of(0,0) },
  };
}

function scene(x, y, side) {
  const shapes = [square(0,0,10,0)];
  if (side) shapes.push(square(x,y,side,1));
  const identity = Float64Array.of(1,0,0,0, 0,1,0,0, 0,0,1,0);
  const world = {
    count: shapes.length, instance: k => k, shape: k => shapes[k], path: k => [String(k)],
    tier: () => 0, selectLocked: () => false, locked: () => false,
    matrix: () => identity.slice(), matricesInto: out => shapes.forEach((_, k) => out.set(identity, 12 * k)),
  };
  const indexes = new ScreenIndexes("test", { add: () => () => {} }, {
    get: () => world, world: () => world, subscribe: () => ({ take: () => null, close() {} }),
  });
  indexes.camera.set(cameraView(cam, vp));
  const index = indexes.index();
  assert.ok(index);
  return { world, index, close: () => indexes.close() };
}

export const kinds = { points: false, edges: false, faces: true };
export { scene, box, cam, vp };
