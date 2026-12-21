// src/systems/snap/align/faces.ts —— 硬表面对齐里读面的那一半：按三角形算（大刀第三十六刀）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
// 照老的 src/editor/solver.ts 的 insideFace / faceUnderCursor / nearFaceContaining 重写（规则没改，读几何的办法换了）：
//   · 点在不在面上 = 落在这张面的哪个三角形里（老的是投到面的基上、按环和洞判）；
//   · 不平的面（planar = 0）不锁面、不当含点的面、不出交线；首点裸落时光标射线先碰到它 = 「面上」，落点 = 碰到的那个三角形上的点
//     （大刀第三十七刀照 user 1.695 改；第三十六刀连「面上」也不算，和 user 定的不一样）；
//   · 面锁交出去的 DrawPlane.face = { 哪一份摆放（path）, 哪一张面（ElementRef）}。
import { type Pt3, distToPlane, dot3, planeBasis, pointInRing, sub3 } from "../../../utilities/exact-math/vec3.ts";
import type { PointerFrame, Viewport } from "../../pointer-frame/index.ts";
import type { Live, LivePart } from "../../../derived-data/snap-world/live.ts";
import { liveOf } from "../../../derived-data/snap-world/live.ts";
import type { SnapWorld } from "../../../derived-data/snap-world/index.ts";
import type { ScreenIndex } from "../../../derived-data/screen-index/index.ts";
import type { DrawPlane } from "./solve.ts";
import { faceTriangleRange, motionAt, occurrenceIn } from "../../../derived-data/snap-target/index.ts";
import { hypot } from "../../../utilities/exact-math/index.ts";

/** 第 f 张面的三角形在 tris 里的范围 [lo, hi)（tris 按面的先后排）。 */
export function trisOf(lp: LivePart, f: number): [number, number] {
  return faceTriangleRange(lp.shape.tris, f);
}

/** 点 q（已在这张面的平面上，容差内）落在这张面里 = 落在它的某个三角形里（边上算在里面，容差 = 共面容差）。 */
export function inFace(lp: LivePart, f: number, q: Pt3): boolean {
  const [lo, hi] = trisOf(lp, f), T = lp.shape.tris.corners, w = lp.wp, tol = lp.shape.coplanarTol;
  for (let t = lo; t < hi; t++) if (inTri(w, T[3 * t], T[3 * t + 1], T[3 * t + 2], q, tol)) return true;
  return false;
}
function inTri(w: Float64Array, a: number, b: number, c: number, q: Pt3, tol: number): boolean {
  const ax = w[3 * a], ay = w[3 * a + 1], az = w[3 * a + 2];
  const bx = w[3 * b], by = w[3 * b + 1], bz = w[3 * b + 2], cx = w[3 * c], cy = w[3 * c + 1], cz = w[3 * c + 2];
  const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az), nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const nn = hypot(nx, ny, nz);
  if (nn < 1e-30) return false;
  // 三条边各自：q 在边的里侧（到边所在直线的有向距离 ≥ −tol）
  const side = (px: number, py: number, pz: number, qx: number, qy: number, qz: number): number => {
    const ex = qx - px, ey = qy - py, ez = qz - pz, l = hypot(ex, ey, ez);
    if (l < 1e-30) return 0;
    const rx = q.x - px, ry = q.y - py, rz = q.z - pz;
    return ((ey * rz - ez * ry) * nx + (ez * rx - ex * rz) * ny + (ex * ry - ey * rx) * nz) / (nn * l);
  };
  return side(ax, ay, az, bx, by, bz) >= -tol && side(bx, by, bz, cx, cy, cz) >= -tol && side(cx, cy, cz, ax, ay, az) >= -tol;
}

/** 第 f 张面（世界里）的绘图平面：平面 + 基（planeBasis）+ 来自哪张面。 */
export function drawPlaneOf(world: SnapWorld, lp: LivePart, f: number): DrawPlane {
  const pl = lp.plane(f);
  return { plane: pl, basis: planeBasis(pl), face: { path: world.path(lp.k), face: { asset: lp.shape.asset, domain: "face", row: lp.shape.faces.row[f], ...motionAt(lp.shape.motion.faces, f) } } };
}

/** 平面来自一张面、而且 p 落在那张面里 → 「面上」；平面不带面或者点在面外 → false。 */
export function insideFace(L: Live, plane: DrawPlane, p: Pt3): boolean {
  const fc = plane.face;
  if (!fc) return false;
  const at = L.world.find(fc.path);   // 路径在这一份世界里是第几份（问表）；不在 = -1，没有哪一份对得上
  for (const lp of L.parts) {
    if (lp.shape.asset !== fc.face.asset || lp.k !== at) continue;
    const f = occurrenceIn(lp.shape, fc.face);
    return f >= 0 && inFace(lp, f, p);
  }
  return false;
}
/** 查询锁面所指向的这次出现，用它自己的容差。 */
export function lockTolerance(world: SnapWorld, plane: DrawPlane, fallback: number): number {
  const source = plane.face, k = source ? world.find(source.path) : -1;
  return k >= 0 && world.shape(k).asset === source!.face.asset ? world.shape(k).coplanarTol : fallback;
}

/** 光标射线先碰到的那张面（最近的）的平面；没碰到、碰到的面不平 → null（不平的面当作没有面）。 */
export function faceUnderCursor(world: SnapWorld | Live, pf: PointerFrame, vp: Viewport, sx: number, sy: number, index?: ScreenIndex | null): DrawPlane | null {
  const best = hitUnderCursor(world, pf, vp, sx, sy, index);
  if (!best || !best.lp.shape.faces.planar[best.f]) return null;
  return drawPlaneOf("projected" in world ? world.world : world, best.lp, best.f);
}
/** 光标射线先碰到的那个三角形：哪一份摆放、哪张面（faces 里的下标）、碰到的那一点（世界）；没碰到 = null。按三角形算，平不平都算（大刀第三十七刀抽出来）。 */
export function hitUnderCursor(world: SnapWorld | Live, pf: PointerFrame, vp: Viewport, sx: number, sy: number, index?: ScreenIndex | null): { lp: LivePart; f: number; p: Pt3 } | null {
  const L = "parts" in world && "projected" in world ? world : liveOf(world, pf.project ? (p) => pf.project!(p, vp) : undefined, index?.prepare(sx, sy, 0));
  const ray = pf.ray(sx, sy, vp), o = ray.origin, d = ray.dir;
  let bt = Infinity, best: { lp: LivePart; f: number } | null = null;
  for (const lp of L.parts) {
    const T = lp.shape.tris, C = T.corners, N = lp.near?.tris;   // 有屏幕索引 = 光标那一格的三角形 + 常驻的
    for (let j = 0, m = N ? N.length : T.count; j < m; j++) {
      const t = N ? N[j] : j;
      const s = hitTriT(o, d, lp.wp, C[3 * t], C[3 * t + 1], C[3 * t + 2]);
      if (s > 0 && s < bt) { bt = s; best = { lp, f: T.face[t] }; }
    }
  }
  return best ? { lp: best.lp, f: best.f, p: { x: o.x + bt * d.x, y: o.y + bt * d.y, z: o.z + bt * d.z } } : null;
}
function hitTriT(o: Pt3, d: Pt3, w: Float64Array, a: number, b: number, c: number): number {
  const ax = w[3 * a], ay = w[3 * a + 1], az = w[3 * a + 2];
  const e1x = w[3 * b] - ax, e1y = w[3 * b + 1] - ay, e1z = w[3 * b + 2] - az, e2x = w[3 * c] - ax, e2y = w[3 * c + 1] - ay, e2z = w[3 * c + 2] - az;
  const px = d.y * e2z - d.z * e2y, py = d.z * e2x - d.x * e2z, pz = d.x * e2y - d.y * e2x, det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < 1e-18) return NaN;
  const inv = 1 / det, tx = o.x - ax, ty = o.y - ay, tz = o.z - az, u = (tx * px + ty * py + tz * pz) * inv;
  if (u < 0 || u > 1) return NaN;
  const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (d.x * qx + d.y * qy + d.z * qz) * inv;
  if (v < 0 || u + v > 1) return NaN;
  return (e2x * qx + e2y * qy + e2z * qz) * inv;
}

/** 硬表面查三角形覆盖，网格沿用原有的单圈度量。 */
export function faceDistance(lp: LivePart, f: number, pf: PointerFrame, vp: Viewport, x: number, y: number): number {
  const F = lp.shape.faces;
  if (!lp.shape.planarBrep) {
    const ring: Pt3[] = [];
    for (let j = F.loopStart[f]; j < F.loopStart[f + 1]; j++) ring.push(lp.pt(F.loop[j]));
    return ring.length >= 3 ? pf.distToRing(x, y, ring, vp) : Infinity;
  }
  const [lo, hi] = trisOf(lp, f), C = lp.shape.tris.corners;
  let d = Infinity;
  for (let t = lo; t < hi && d > 0; t++) {
    const tri = [lp.pt(C[3 * t]), lp.pt(C[3 * t + 1]), lp.pt(C[3 * t + 2])];
    if (!pf.projectRing) { d = Math.min(d, pf.distToRing(x, y, tri, vp)); continue; }
    const ring = pf.projectRing(tri, vp);
    if (pointInRing({ x, y }, ring)) return 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[j], b = ring[i], ux = b.x - a.x, uy = b.y - a.y, len2 = ux * ux + uy * uy;
      const s = len2 > 0 ? Math.max(0, Math.min(1, ((x - a.x) * ux + (y - a.y) * uy) / len2)) : 0;
      d = Math.min(d, hypot(x - (a.x + s * ux), y - (a.y + s * uy)));
    }
  }
  return d;
}

/** 含 p1 的平的面里，剪影（屏幕多边形）离光标 ≤ tol 的最近一张 → 它的平面；没有 → null。
 *  无历史、纯几何（老的 2026-09-06 / 09-07 两案的规矩照旧）。 */
export function nearFaceContaining(world: SnapWorld | Live, pf: PointerFrame, vp: Viewport, sx: number, sy: number, p1: Pt3, tol: number, index?: ScreenIndex | null): DrawPlane | null {
  const L = "parts" in world && "projected" in world ? world : liveOf(world, pf.project ? (p) => pf.project!(p, vp) : undefined, index?.prepare(sx, sy, tol));
  let best: { d: number; lp: LivePart; f: number } | null = null;
  for (const lp of L.parts) {
    const F = lp.shape.faces, N = lp.near?.faces;   // 有屏幕索引 = 剪影离光标 tol 以内的候选
    for (let j = 0, m = N ? N.length : F.count; j < m; j++) {
      const f = N ? N[j] : j;
      if (!F.planar[f]) continue;
      const pl = lp.plane(f);
      const distance = pl.point ? Math.abs(dot3(pl.n, sub3(p1, pl.point))) : distToPlane(p1, pl);
      if (distance > lp.shape.coplanarTol) continue;
      const d = faceDistance(lp, f, pf, vp, sx, sy);
      if (d <= tol && (!best || d < best.d)) best = { d, lp, f };
    }
  }
  return best ? drawPlaneOf(L.world, best.lp, best.f) : null;
}

