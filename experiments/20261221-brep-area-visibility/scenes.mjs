// GPT-6（小版本、变体未知）· Codex · 2026-12-21
// 测量用合成 SnapTarget。网格共享点，省略线段，只问面。另在 check.mjs 验真实文档。
import { layoutScreen, onPage } from "../../src/minccino/screen-layout.ts";
import { OrbitCamera } from "../../src/view/camera.ts";
import { ownFaces } from "../../src/derived-data/snap-target/index.ts";
import { ScreenIndexes, cameraView } from "../../src/derived-data/screen-index/index.ts";
import { pickArea } from "../../src/systems/pick/index.ts";

export const kinds = { points: false, edges: false, faces: true };
export const rect = (minX, minY, maxX, maxY) => ({ minX, minY, maxX, maxY });
export const lasso = pairs => ({ pts: pairs.map(([x, y]) => ({ x, y })) });

export function view(cols, rows, projection = "ortho", n = 1, cropped_from) {
  const fixed = { width: cols, height: rows, aspect: 1, fit: true, pointer_subpixels: n, cropped_from };
  const screen = onPage(layoutScreen({ pixelate: 1, fixed, ratio: null, shell: false }, cols, rows, 1), rows, 1);
  const cam = new OrbitCamera();
  cam.setView("right");
  cam.projection = projection;
  return { cam, screen, vp: screen.viewport };
}

// 屏幕位置 + 离目标平面多远（正值靠近眼睛）→ 空间位置。相机从 +X 往 -X 看。
export function at({ cam, vp }, u, v, x) {
  const s = 2 * cam.halfH / vp.full * (cam.projection === "persp" ? 1 - x / cam.eyeDist() : 1);
  return [x, (u-vp.w/2)*s, (vp.h/2-v)*s];
}

const seq = n => Int32Array.from({ length: n }, (_, i) => i);
function shape(position, loopStart, loop, corners, face, planarBrep = true) {
  const count = position.length / 3, faces = face.length / 2, ends = new Int32Array();
  const own = ownFaces(count, ends, loopStart, loop);
  return {
    asset: "sample", coplanarTol: 1e-5, planarBrep,
    motion: { points: null, segments: null, faces: null },
    points: { count, position, row: seq(count), ...own.points },
    segments: { count: 0, ends, row: ends, ...own.segments },
    faces: { count: faces, loopStart, loop, row: seq(faces) },
    tris: { count: face.length, corners, face },
  };
}

export function panel(view, left, top, right, bottom, x, xRight = x, brep = true) {
  const v = Float64Array.of(...at(view,left,top,x), ...at(view,right,top,xRight),
    ...at(view,right,bottom,xRight), ...at(view,left,bottom,x));
  return shape(v, Int32Array.of(0,4), seq(4), Int32Array.of(0,1,2,0,2,3), Int32Array.of(0,0), brep);
}

export function tiles(view, n) {
  const { w, h } = view.vp, side = n+1, m = n*n;
  const pos = new Float64Array(3*side*side), loop = new Int32Array(4*m);
  const tri = new Int32Array(6*m), face = new Int32Array(2*m);
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const a = j*side+i, b = a+side, f = j*n+i;
    pos.set(at(view, (.04+.92*i/n)*w, (.04+.92*j/n)*h, 0), 3*a);
    if (i === n || j === n) continue;
    loop.set([a,a+1,b+1,b], 4*f);
    tri.set([a,a+1,b+1,a,b+1,b], 6*f);
    face[2*f] = face[2*f+1] = f;
  }
  return shape(pos, seq(m+1).map(i => 4*i), loop, tri, face);
}

export const move = (x = 0, y = 0, z = 0) => Float64Array.of(1,0,0,x, 0,1,0,y, 0,0,1,z);
export function scene(view, shapes, transforms = shapes.map(() => move())) {
  const world = {
    count: shapes.length, instance: k => k, shape: k => shapes[k], path: k => [String(k)],
    tier: () => 0, selectLocked: () => false, locked: () => false,
    matrix: k => transforms[k].slice(), matricesInto: out => transforms.forEach((m,k) => out.set(m,12*k)),
  };
  return { ...view, world };
}

export function indexed({ world, cam, vp }) {
  const cache = new ScreenIndexes("experiment", { add: () => () => {} }, {
    get: () => world, world: () => world, subscribe: () => ({ take: () => null, close() {} }),
  });
  cache.camera.set(cameraView(cam, vp));
  return { index: cache.index(), close: () => cache.close() };
}

export function current({ world, cam, vp }, area, faceRule, index = null, xray = false) {
  const only = path => path[0] === "0";
  return pickArea(world, index, cam, vp, area, { kinds, faceRule, only, xray })[0]?.face ?? [];
}
