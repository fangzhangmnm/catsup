// GPT-6（小版本、变体未知）· Codex · 2026-12-21
// 第 20 刀实验。一次固定视图的拖动共用一张面号图。相机只试 OrbitCamera。
import { worldPoints } from "../../src/derived-data/snap-world/live.ts";
import { forEachBoundaryLoop } from "../../src/derived-data/snap-target/index.ts";
import { faceAreaTest } from "../../src/systems/pick/face-area.ts";
import { aimAt, onScreen } from "../../src/systems/pointer-frame/aim.ts";

// 实验由屏提供格数，格心问现有拾取基座。保留屏的原算术，包括裁屏、非方像素。
function axes({ viewport: vp, cols, rows, pointerSubpixels: n }) {
  const x = new Float64Array(cols * n), y = new Float64Array(rows * n);
  for (let i = 0; i < x.length; i++) x[i] = aimAt(vp, (i + .5) * vp.w / x.length, 0).x;
  for (let i = 0; i < y.length; i++) y[i] = aimAt(vp, 0, (i + .5) * vp.h / y.length).y;
  return { x, y };
}

// 找首个 >= v 的格心，after 时找首个 > v 的格心。
function bound(axis, v, after = false) {
  let lo = 0, hi = axis.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (axis[mid] < v || (after && axis[mid] === v)) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

// 两片共享一条边时，按同一方向算边函数，再恢复符号，防止两边都往外舍入。
function edge(a, b) {
  const rev = a.x > b.x || (a.x === b.x && a.y > b.y);
  if (rev) [a, b] = [b, a];
  const dx = b.x - a.x, dy = b.y - a.y;
  return (x, y) => {
    const d = dx * (y - a.y) - dy * (x - a.x);
    return rev ? -d : d;
  };
}

function draw(grid, depth, id, a, b, c) {
  const { x, y, ids } = grid;
  const i0 = bound(x, Math.min(a.x, b.x, c.x)), i1 = bound(x, Math.max(a.x, b.x, c.x), true);
  const j0 = bound(y, Math.min(a.y, b.y, c.y)), j1 = bound(y, Math.max(a.y, b.y, c.y), true);
  if (i0 >= i1 || j0 >= j1) return;
  const ab = edge(a, b), bc = edge(b, c), ca = edge(c, a);
  const area = ab(c.x, c.y);
  if (!area) return;
  const sign = Math.sign(area), du = (b.key - a.key) / area, dv = (c.key - a.key) / area;
  for (let j = j0; j < j1; j++) {
    for (let i = i0, at = j * x.length + i; i < i1; i++, at++) {
      const u = ca(x[i], y[j]), v = ab(x[i], y[j]);
      if (u * sign < 0 || v * sign < 0 || bc(x[i], y[j]) * sign < 0) continue;
      const key = a.key + u * du + v * dv;
      if (key > depth[at]) { depth[at] = key; ids[at] = id; }
    }
  }
}

// 背后和透视近平面以前的部分不挡。先在空间裁，之后才在屏上插值。
function paintPart(grid, depth, base, shape, wp, cam, vp) {
  const persp = cam.projection === "persp", near = persp ? cam.nearClamp() : 0;
  const eye = cam.eye(), d = cam.forward();
  function project(p, z) {
    const q = cam.project(p, vp);
    return { x: q.x, y: q.y, key: persp ? 1 / z : -z, z };
  }
  const projected = new Float64Array(2 * shape.points.count);
  const vertices = Array.from({ length: shape.points.count }, (_, i) => {
    const p = { x: wp[3*i], y: wp[3*i+1], z: wp[3*i+2] };
    const z = (p.x-eye.x)*d.x + (p.y-eye.y)*d.y + (p.z-eye.z)*d.z;
    const q = z >= near ? project(p, z) : { x: NaN, y: NaN, z };
    projected[2*i] = q.x; projected[2*i+1] = q.y;
    return q;
  });
  function cut(i, j) {
    if (vertices[i].z > vertices[j].z) [i, j] = [j, i];
    const t = (near - vertices[i].z) / (vertices[j].z - vertices[i].z);
    const mix = k => wp[3*i+k] + (wp[3*j+k] - wp[3*i+k]) * t;
    return project({ x: mix(0), y: mix(1), z: mix(2) }, near);
  }
  const { count, corners: C, face } = shape.tris;
  for (let t = 0; t < count; t++) {
    const a = C[3*t], b = C[3*t+1], c = C[3*t+2], id = base + face[t];
    if (vertices[a].z >= near && vertices[b].z >= near && vertices[c].z >= near) {
      draw(grid, depth, id, vertices[a], vertices[b], vertices[c]);
    } else {
      const poly = [];
      let prev = c;
      for (const i of [a, b, c]) {
        if ((vertices[prev].z >= near) !== (vertices[i].z >= near)) poly.push(cut(prev, i));
        if (vertices[i].z >= near) poly.push(vertices[i]);
        prev = i;
      }
      for (let i = 2; i < poly.length; i++) draw(grid, depth, id, poly[0], poly[i-1], poly[i]);
    }
  }
  return projected;
}

export function build(world, cam, screen) {
  const { x, y } = axes(screen), size = x.length * y.length;
  const grid = { x, y, ids: new Uint32Array(size) };
  const depth = new Float64Array(size).fill(-Infinity);
  let next = 1, maxPoints = 0, retained = x.byteLength + y.byteLength + grid.ids.byteLength;
  const parts = [];
  for (let k = 0; k < world.count; k++) {
    const shape = world.shape(k);
    const wp = worldPoints(shape, world.matrix(k));
    const xy = paintPart(grid, depth, next, shape, wp, cam, screen.viewport);
    maxPoints = Math.max(maxPoints, wp.byteLength + (shape.planarBrep ? 0 : 16 * shape.points.count));
    if (shape.planarBrep) {
      // 第一次建选区列、回退时会换掉吸附对象，不延长旧对象及其平面等列的寿命。
      const faces = { count: shape.faces.count };
      for (const key of ["row", "loopStart", "loop", "firstHole", "holeAt"]) {
        if (!shape.faces[key]) continue;
        faces[key] = shape.faces[key].slice();
        retained += faces[key].byteLength;
      }
      parts.push({ k, base: next, xy, faces });
      retained += xy.byteLength;
    }
    next += shape.faces.count;
  }
  return { grid, parts, vp: screen.viewport, next, retained, scratch: depth.byteLength + maxPoints };
}

// 一行上奇偶配对，另含水平边和局部极值的端点。裁在真实格心范围，拖到屏外也不多走。
function mark(grid, area, found) {
  const { ids, x, y } = grid;
  const span = (j, l, r) => {
    const row = j * x.length, end = row + bound(x, r, true);
    for (let at = row + bound(x, l); at < end; at++) found[ids[at]] = 1;
  };
  if (!("pts" in area)) {
    const end = bound(y, area.maxY, true);
    for (let j = bound(y, area.minY); j < end; j++) span(j, area.minX, area.maxX);
    return;
  }
  const p = area.pts, cuts = [];
  if (p.length < 3) return;
  for (let j = 0; j < y.length; j++) {
    cuts.length = 0;
    let a = p.at(-1);
    for (const b of p) {
      if ((a.y > y[j]) !== (b.y > y[j])) cuts.push(a.x + (y[j]-a.y)*(b.x-a.x)/(b.y-a.y));
      if (a.y === y[j]) {
        if (b.y === a.y) span(j, Math.min(a.x, b.x), Math.max(a.x, b.x));
        else span(j, a.x, a.x);
      }
      a = b;
    }
    cuts.sort((a, b) => a - b);
    for (let i = 0; i < cuts.length; i += 2) span(j, cuts[i], cuts[i+1]);
  }
}

// 已知面有一格在套索内。整面包围盒在屏内且不碰套索边时，盒内奇偶相同。
// 保守地用各段的包围盒，不能证明的交给第 12 刀查完整圈。
function enclosed(part, f, area, vp, test) {
  const { faces: F, xy } = part;
  let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
  for (let i = F.loopStart[f]; i < F.loopStart[f+1]; i++) {
    const j = 2 * F.loop[i], x = xy[j], y = xy[j+1];
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    l = Math.min(l,x); r = Math.max(r,x); t = Math.min(t,y); b = Math.max(b,y);
  }
  if (!onScreen(vp,{x:l,y:t}) || !onScreen(vp,{x:r,y:b})) return false;
  if (!("pts" in area)) return l >= area.minX && r <= area.maxX && t >= area.minY && b <= area.maxY;
  let a = area.pts.at(-1);
  for (const p of area.pts) {
    if (Math.max(a.x,p.x) >= l && Math.min(a.x,p.x) <= r && Math.max(a.y,p.y) >= t && Math.min(a.y,p.y) <= b) {
      let ok = true;
      forEachBoundaryLoop(F, f, (start, end) => {
        const ring = [];
        for (let i = start; i < end; i++) ring.push({ x: xy[2*F.loop[i]], y: xy[2*F.loop[i]+1] });
        if (!test.encloses(ring)) ok = false;
      });
      return ok;
    }
    a = p;
  }
  return true;
}

// 返回 [摆放序号, 原行号数组]。only 只管交谁，不管谁能挡。整面档仍查原圈，包括被挡的一段。
export function query(image, area, rule, only = () => true) {
  const found = new Uint8Array(image.next), out = [];
  mark(image.grid, area, found);
  const test = rule === "window" ? faceAreaTest(area, image.vp) : null;
  for (const part of image.parts) {
    const { k, base, faces: F } = part;
    if (!only(k)) continue;
    const rows = [];
    for (let f = 0; f < F.count; f++) {
      if (!found[base + f]) continue;
      if (!test || enclosed(part, f, area, image.vp, test)) rows.push(F.row[f]);
    }
    if (rows.length) out.push([k, [...new Set(rows)].sort((a,b) => a-b)]);
  }
  return out;
}
