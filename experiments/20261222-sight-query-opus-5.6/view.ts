// 视线查询原型：一次查询的样子（光标圈反投出来的锥体 / 圆柱），和一批固定种子的视角。Claude Opus 5.6 · 2026-12-21
// 相机用产品的 OrbitCamera（只读它的眼睛和三根轴）。长度单位 = 光标圈的半径（24 手感像素）。
import { OrbitCamera } from "../../src/view/camera.ts";
import { add, cross, dot, randomUnit, rng, sub, unit, type Model, type V3 } from "./model.ts";

export const VP = { w: 1280, h: 800 } as const, RADIUS_PX = 24, PIXEL = 1 / RADIUS_PX;

/**
 * 一次查询 = 三个仿射函数 a, b, w（透视：w = 深度；正交：w 恒 1、没有近平面）。
 * 点在圈里 ⇔ w ≥ near 且 a² + b² ≤ w²；离光标多远（圈半径为 1）= √(a² + b²) / w。
 */
export interface Query {
  /** a, b, w 各 4 个系数（xyz + 常数），再加 near、slack（盒子判「不相交」时让出的余量）。 */
  readonly m: Float64Array;
  readonly persp: boolean;
  /** 中心线 p(s) = O + s·D；透视 s = 深度。U、V = 沿 a、b 各走 1、w 不变的方向。 */
  readonly O: V3; readonly D: V3; readonly U: V3; readonly V: V3;
  readonly cam: OrbitCamera; readonly x: number; readonly y: number; readonly kind: string;
}
export const NEAR = 12, SLACK = 13;

const v = (p: { x: number; y: number; z: number }): V3 => [p.x, p.y, p.z];
export function query(m: Model, cam: OrbitCamera, x: number, y: number, kind: string): Query {
  const R = v(cam.right()), Up = v(cam.up()), F = v(cam.forward()), r = RADIUS_PX, q = new Float64Array(14);
  const persp = cam.projection === "persp", ox = VP.w / 2 - x, oy = VP.h / 2 - y;
  const row = (at: number, g: V3, o: V3, c: number): void => { q[at] = g[0]; q[at + 1] = g[1]; q[at + 2] = g[2]; q[at + 3] = c - dot(g, o); };
  const mix = (p: V3, i: number, s: V3, j: number): V3 => [p[0] * i + s[0] * j, p[1] * i + s[1] * j, p[2] * i + s[2] * j];
  let O: V3, D: V3, U: V3, V: V3;
  if (persp) {
    const f = VP.h / (2 * Math.tan(cam.fovY / 2)); O = v(cam.eye());
    row(0, mix(R, f / r, F, ox / r), O, 0); row(4, mix(Up, -f / r, F, oy / r), O, 0); row(8, F, O, 0);
    D = add(mix(F, 1, R, -ox / f), Up, oy / f); U = mix(R, r / f, R, 0); V = mix(Up, -r / f, R, 0); q[NEAR] = cam.nearClamp();
  } else {
    const k = VP.h / (2 * cam.halfH), T = v(cam.target);
    row(0, mix(R, k / r, F, 0), T, ox / r); row(4, mix(Up, -k / r, F, 0), T, oy / r); row(8, [0, 0, 0], T, 1);
    D = F; U = mix(R, r / k, R, 0); V = mix(Up, -r / k, R, 0); O = add(add(T, U, -ox / r), V, -oy / r); q[NEAR] = -Infinity;
  }
  const far = Math.hypot(...m.center) + m.radius;
  q[SLACK] = 1e-13 * (Math.hypot(q[0], q[1], q[2]) * far + Math.abs(q[3]) + Math.hypot(q[4], q[5], q[6]) * far + Math.abs(q[7]) + far + Math.abs(q[11]));
  return { m: q, persp, O, D, U, V, cam, x, y, kind };
}

const at = (m: Model, i: number): V3 => [m.P[3 * i], m.P[3 * i + 1], m.P[3 * i + 2]];
function look(eye: V3, to: V3, near: number): OrbitCamera {
  const c = new OrbitCamera(), d = sub(eye, to), l = Math.hypot(d[0], d[1], d[2]);
  c.projection = "persp"; c.target = { x: to[0], y: to[1], z: to[2] }; c.pitch = Math.asin(Math.max(-1, Math.min(1, d[2] / l))); c.yaw = Math.atan2(d[1], d[0]);
  c.halfH = l * Math.tan(c.fovY / 2); c.nearMin = near; return c;
}
/** 光标：投影落在视口里的随机一个元素附近（1.5 个圈以内）；试 200 次都没有 = 视口里随便一点。 */
function aim(m: Model, cam: OrbitCamera, r: () => number): [number, number] {
  const f = v(cam.forward()), e = v(cam.eye()), near = cam.projection === "persp" ? cam.nearClamp() : -Infinity;
  for (let i = 0; i < 200; i++) {
    const k = Math.floor(r() * m.ne), t = r(), p = add(at(m, m.E[2 * k]), sub(at(m, m.E[2 * k + 1]), at(m, m.E[2 * k])), t);
    if (dot(sub(p, e), f) < near) continue;
    const s = cam.angularPx({ x: p[0], y: p[1], z: p[2] }, VP);
    if (s.x < 0 || s.y < 0 || s.x > VP.w || s.y > VP.h) continue;
    const g = 2 * Math.PI * r(), d = 1.5 * RADIUS_PX * r(); return [s.x + d * Math.cos(g), s.y + d * Math.sin(g)];
  }
  return [VP.w * r(), VP.h * r()];
}
/** 一批查询：四成环绕、三成走在里面、两成贴着一张面擦过去看、一成正交。 */
export function queries(m: Model, count: number, seed = 1): Query[] {
  const r = rng(seed), out: Query[] = [], pt = (): V3 => at(m, Math.floor(r() * m.np));
  for (let i = 0; i < count; i++) {
    const u = i % 10; let cam: OrbitCamera, kind: string;
    if (u < 4) { kind = "orbit"; const t = pt(), l = m.radius * 0.1 * Math.pow(25, r()); cam = look(add(t, randomUnit(r), l), t, 0.5); }
    else if (u < 7) { kind = "walk"; const e = add(pt(), randomUnit(r), 1.5 * r()), g = 2 * Math.PI * r(), z = 0.8 * (r() - 0.5); cam = look(e, add(e, [Math.cos(g), Math.sin(g), z], 8), 0.05); }
    else if (u < 9) {   // 眼睛离一张面的平面 0.5 到 3 度
      kind = "graze"; const f = Math.floor(r() * m.nf), l0 = m.loopStart[m.faceLoop[f]], c = at(m, m.loop[l0]), N: V3 = [m.plane[4 * f], m.plane[4 * f + 1], m.plane[4 * f + 2]];
      const t = unit(cross(N, randomUnit(r))), g = ((0.5 + 2.5 * r()) * Math.PI) / 180, l = Math.pow(20, r()); cam = look(add(add(c, t, l * Math.cos(g)), N, l * Math.sin(g)), c, 0.05);
    } else { kind = "ortho"; const t = pt(); cam = look(add(t, randomUnit(r), 1), t, 0.5); cam.projection = "ortho"; cam.halfH = m.radius * 0.05 * Math.pow(20, r()); }
    const [x, y] = aim(m, cam, r); out.push(query(m, cam, x, y, kind));
  }
  return out;
}
/** 拥挤：从远处看，整个模型的投影半径 8 到 22 像素，光标离它的中心 3 像素以内。 */
export function crowded(m: Model, count: number, seed = 2): Query[] {
  const r = rng(seed), out: Query[] = [], f = VP.h / (2 * Math.tan((25 * Math.PI) / 180));
  for (let i = 0; i < count; i++) {
    const cam = look(add(m.center, randomUnit(r), (m.radius * f) / (8 + 14 * r())), m.center, 0.5);
    out.push(query(m, cam, VP.w / 2 + 6 * (r() - 0.5), VP.h / 2 + 6 * (r() - 0.5), "crowd"));
  }
  return out;
}
/**
 * 只给对拍用：面碰到圈，却没有边碰到、中心线也打不中。要两样同时成立：
 *   近平面上那个小圆切到这张面的平面；中心线背着平面走，夹角比圈的半张角（1.6 度）大——小的话交出来的那一块伸到无穷远，有界的面一定有边碰到圈。
 */
export function skimming(m: Model, count: number, seed = 3): Query[] {
  const r = rng(seed), out: Query[] = [], near = 0.05, disc = (near * RADIUS_PX) / 857.8;
  for (let i = 0; i < count; i++) {
    const k = Math.floor(r() * m.pieceFace.length), f = m.pieceFace[k], s = m.pieceStart[k], n = m.pieceStart[k + 1] - s; let c: V3 = [0, 0, 0];
    for (let j = 0; j < n; j++) c = add(c, at(m, m.pieceVert[s + j]), 1 / n);
    const N: V3 = [m.plane[4 * f], m.plane[4 * f + 1], m.plane[4 * f + 2]], t = unit(cross(N, randomUnit(r))), tilt = (r() < 0.5 ? -1 : 1) * (0.03 + 0.4 * r()), F = unit(add(t, N, tilt));
    const on = add(c, N, 1.3 * disc * (2 * r() - 1)), eye = add(on, F, -near), cam = look(eye, add(eye, F, 8), near);
    out.push(query(m, cam, VP.w / 2 + 4 * (r() - 0.5), VP.h / 2 + 4 * (r() - 0.5), "skim"));
  }
  return out;
}
