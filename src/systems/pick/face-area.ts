// 硬表面框选和套索在屏幕上的几何判定。
// GPT-6.2 Sol（Codex，型号由用户在本次会话确认）· 2026-12-21
import type { ScreenPt, Viewport } from "../pointer-frame/index.ts";
import { onScreen } from "../pointer-frame/aim.ts";
import type { ScreenArea } from "./index.ts";

const EPS = 1e-9;
const cross = (ax: number, ay: number, bx: number, by: number): number => ax * by - ay * bx;

function ringContains(ring: readonly ScreenPt[], p: ScreenPt): boolean {
  if (ring.length < 3) return false;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[j], b = ring[i], dx = b.x - a.x, dy = b.y - a.y, x = p.x - a.x, y = p.y - a.y;
    if (Math.abs(cross(dx, dy, x, y)) <= EPS * (Math.abs(dx) + Math.abs(dy))
      && p.x >= Math.min(a.x, b.x) - EPS && p.x <= Math.max(a.x, b.x) + EPS
      && p.y >= Math.min(a.y, b.y) - EPS && p.y <= Math.max(a.y, b.y) + EPS) return true;
    if ((a.y > p.y) !== (b.y > p.y) && p.x < a.x + (p.y - a.y) * dx / dy) inside = !inside;
  }
  return inside;
}

/** Collect intersections on AB, including the endpoints of a collinear overlap. */
function edgeCuts(a: ScreenPt, b: ScreenPt, c: ScreenPt, d: ScreenPt, cuts: number[]): void {
  const ux = b.x - a.x, uy = b.y - a.y, vx = d.x - c.x, vy = d.y - c.y;
  const x = c.x - a.x, y = c.y - a.y, det = cross(ux, uy, vx, vy);
  if (det === 0) {
    const len2 = ux * ux + uy * uy;
    if (!len2 || Math.abs(cross(ux, uy, x, y)) > EPS * (Math.abs(ux) + Math.abs(uy))) return;
    const lo = (x * ux + y * uy) / len2, hi = lo + (ux * vx + uy * vy) / len2;
    if (Math.max(lo, hi) >= 0 && Math.min(lo, hi) <= 1) cuts.push(Math.max(0, Math.min(lo, hi)), Math.min(1, Math.max(lo, hi)));
    return;
  }
  const t = cross(x, y, vx, vy) / det, s = cross(x, y, ux, uy) / det;
  if (t >= 0 && t <= 1 && s >= 0 && s <= 1) cuts.push(t);
}

function clipToViewport(poly: readonly ScreenPt[], vp: Viewport): readonly ScreenPt[] {
  let out = poly;
  for (const [axis, limit, sign] of [["x", 0, 1], ["x", vp.w, -1], ["y", 0, 1], ["y", vp.h, -1]] as const) {
    const next: ScreenPt[] = [];
    for (let i = 0, j = out.length - 1; i < out.length; j = i++) {
      const a = out[j], b = out[i], da = sign * (a[axis] - limit), db = sign * (b[axis] - limit);
      if ((da >= 0) !== (db >= 0)) {
        const t = da / (da - db);
        next.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), [axis]: limit });
      }
      if (db >= 0) next.push(b);
    }
    out = next;
  }
  return out;
}

export function faceAreaTest(area: ScreenArea, vp: Viewport) {
  const ring = "pts" in area ? area.pts : [
    { x: area.minX, y: area.minY }, { x: area.maxX, y: area.minY },
    { x: area.maxX, y: area.maxY }, { x: area.minX, y: area.maxY },
  ];
  const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const p of ring) {
    box.minX = Math.min(box.minX, p.x); box.minY = Math.min(box.minY, p.y);
    box.maxX = Math.max(box.maxX, p.x); box.maxY = Math.max(box.maxY, p.y);
  }
  const inBox = (p: ScreenPt): boolean => p.x >= box.minX && p.x <= box.maxX && p.y >= box.minY && p.y <= box.maxY;
  const contains = (p: ScreenPt): boolean => onScreen(vp, p) && inBox(p) && (!("pts" in area) || ringContains(ring, p));
  return {
    contains,
    encloses(r: readonly ScreenPt[]): boolean {
      if (!r.every(contains)) return false;
      if (!("pts" in area)) return true;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const a = r[j], b = r[i], cuts = [0, 1];
        for (let k = 0, l = ring.length - 1; k < ring.length; l = k++) edgeCuts(a, b, ring[l], ring[k], cuts);
        cuts.sort((x, y) => x - y);
        for (let k = 1; k < cuts.length; k++) {
          const t = (cuts[k - 1] + cuts[k]) / 2;
          if (!contains({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) })) return false;
        }
      }
      return true;
    },
    crosses(projected: readonly ScreenPt[]): boolean {
      if (projected.length < 3 || ring.length < 3
        || projected.every((p) => p.x < box.minX) || projected.every((p) => p.x > box.maxX)
        || projected.every((p) => p.y < box.minY) || projected.every((p) => p.y > box.maxY)) return false;
      const poly = vp.cells ? clipToViewport(projected, vp) : projected;
      if (!poly.length) return false;
      if (poly.some(contains) || ring.some((p) => onScreen(vp, p) && ringContains(poly, p))) return true;
      const cuts: number[] = [];
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        for (let k = 0, l = ring.length - 1; k < ring.length; l = k++) {
          edgeCuts(poly[j], poly[i], ring[l], ring[k], cuts);
          if (cuts.length) return true;
        }
      }
      return false;
    },
  };
}
