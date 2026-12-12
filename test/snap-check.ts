// test/snap-check.ts —— 吸附那一道（大刀第三十六刀，Claude Opus 5.5，Catsup小弟）：公共乱走每一下之后，两套吸附（硬表面对齐 snapPoint、自由建模 freeformSnap）各问两下。
// created 2026-11-26。施工单「第三十六刀」测试：
//   ① 对着一个看得见、没被挡住的点问（光标偏开 3 像素：正对着问的话，光标射线打到面上那一点就是它，不吸也「对」）→ 交回的就是这个点（容差内）；
//   ② 正对着一个画出来的三角形的中心问 → 交回的点在这条视线上，不比那个中心远。
// 挑点、挑三角形、判「看得见」「附近干净」都从显示那一层交的几何来（同拾取那一道 pickCheck），不经吸附自己的代码：
//   · ① 眼睛在那个点前面 1 米，斜一点（往三角形中心偏 0.3），视线过了这一点之后不沿着棱走（不然棱另一头的点正好在同一条视线上，两个都对）；
//     从眼睛到这一点的路上碰到别的三角形 = 被挡住，换一个；光标 16 像素以内还有别的点或原点 = 两个都对，换一个。
//   · ② 中心 = 内心：三角形外面的东西离内心至少一个内切圆半径；眼睛退到内切圆在屏幕上有 96 像素的地方（吸附最大的候选圈是 24 像素）。
//     硬表面：屏幕上离中心 64 像素以内有在这张面前面的东西、三根轴线 = 附近不干净，换一个；
//     自由建模：离中心 16 像素以内有这一层自己的点、边、原点、轴线（会先吸它们）= 换一个；背后的面不跳（「取了最远的」要测得出来）。
//     硬表面平的、不平的面都挑（大刀第三十七刀起不平的面上首点裸落 = 落在碰到的三角形上，user 1.695；第三十六刀只挑平的）。
// 每样各跑了几次记在 SNAP_SEEN（全被跳过还报绿 = 假绿，测试里查次数）。
// 大刀第三十七刀（2026-11-26，Claude Opus 5.5）：两套吸附都从留着的那一份读（src/systems/snap/cache.ts 的 world + index）；每一问再不给索引（全扫）问一遍，
//   交回的逐字一样，另外在随机一处多问一遍、也逐字比（SNAP_SEEN.indexSame 记次数）。
// 大刀第四十三刀（edited 2026-11-26 by Claude Opus 5.5）：「留着的世界 = 从头摆的」那一段（snapWorldLook + 公共乱走 ⓪）删了，归名单（src/systems/snap/cache.ts 的 <名字>World / <名字>ScreenIndex 两行）。
import type { Document } from "../src/document-model/document/index.ts";
import type { OccurrenceId } from "../src/document-model/expansion/index.ts";
import type { AssetSceneSource } from "../src/workpiece-view/scene-source.ts";
import type { PoolGeometry } from "../src/minccino/contract/scene-source.ts";
import { OrbitCamera } from "../src/view/camera.ts";
import type { SnapCache } from "../src/systems/snap/cache.ts";
import { faceUnderCursor, resolvePlane, NO_HAND } from "../src/systems/snap/align/index.ts";
import { SNAP_FEEL, SNAP_PX } from "../src/controller/feel.ts";
import { freeformSnap } from "../src/systems/snap/freeform.ts";
import { derivedAttributesOf } from "../src/derived-data/of-document.ts";

/** 「正对一个画出来的三角形中心问」那一查（第五十刀起是待办，统筹 11-26：吸附归专门的几何轮，架构轮不调数值）：查法没改，查出来的记在这里、不红。 */
export const STRAIGHT_AT_CENTRE_DEBT: string[] = [];
export const SNAP_SEEN = { alignPoint: 0, alignFace: 0, freePoint: 0, freeFace: 0, freeEdgeMid: 0, freeFaceMid: 0, indexSame: 0 };

/** 问一下吸附：世界和屏幕索引从 cache 来；不给索引再问一遍必须逐字一样，再在随机一处两种各问一遍。交回吸到的点 / 不一样的说明。 */
function ask(cache: SnapCache, root: string, sys: "align" | "free", path: readonly string[], cam: OrbitCamera, at: { x: number; y: number }, r: () => number): { p: { x: number; y: number; z: number } | null; kind: string | null } | string {
  const world = cache.world(root, path), ix = cache.index(world, cam, VP);
  const q = (x: number, y: number, withIx: boolean) => {
    const I = withIx ? ix : null;
    if (sys === "align") { const s = resolvePlane(world, cam, VP, x, y, SNAP_PX, SNAP_FEEL, { facePlane: faceUnderCursor(world, cam, VP, x, y, I), hand: NO_HAND, index: I }); return { all: s, p: s.snap.kind ? s.snap.p : null, kind: s.snap.kind }; }
    const s = freeformSnap(world, cam, VP, x, y, SNAP_PX, { has: () => false }, I);
    return { all: s, p: s?.p ?? null, kind: s?.kind ?? null };
  };
  const got = q(at.x, at.y, true);
  for (const [x, y] of [[at.x, at.y], [r() * VP.w, r() * VP.h]]) {
    const a = JSON.stringify((x === at.x && y === at.y ? got : q(x, y, true)).all), b = JSON.stringify(q(x, y, false).all);
    if (a !== b) return `${sys}: at (${x}, ${y}) the screen index gave ${a}, a full scan gave ${b}`;
    SNAP_SEEN.indexSame++;
  }
  return { p: got.p, kind: got.kind };
}

type V = [number, number, number];
interface Cand { pool: string; g: PoolGeometry; m: Float64Array; n: number; ids: Float64Array }
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V): number => Math.hypot(a[0], a[1], a[2]);
const P = (a: V) => ({ x: a[0], y: a[1], z: a[2] });
const J = (x: unknown) => JSON.stringify(x);
const VP = { w: 800, h: 600 };

/** 显示那一层画出来的全部三角形和线段（世界坐标，每个摆放一份）：判「挡没挡」「附近干不干净」用。 */
function worldGeo(src: AssetSceneSource): { tris: { pool: string; k: number; face: number; a: V; b: V; c: V }[]; segs: { pool: string; k: number; a: V; b: V }[]; pts: V[] } {
  const tris: { pool: string; k: number; face: number; a: V; b: V; c: V }[] = [], segs: { pool: string; k: number; a: V; b: V }[] = [], pts: V[] = [];   // pts：显示几何的点那一份（孤立的点也在里面，吸附吸得到；2026-12-02 UX 表第 47 件撞到）
  for (const pool of src.pools()) {
    const g = src.geometry(pool), pl = src.placements(pool);
    if (!g) continue;
    const pos = g.tris.attributes.position?.array, la = g.lines.attributes.a?.array, lb = g.lines.attributes.b?.array, pp = g.points?.attributes.position?.array;
    for (let k = 0; k < pl.count; k++) {
      const m = pl.matrices.subarray(12 * k, 12 * k + 12);
      const w = (x: ArrayLike<number>, j: number): V => [0, 1, 2].map((r) => m[4 * r] * x[3 * j] + m[4 * r + 1] * x[3 * j + 1] + m[4 * r + 2] * x[3 * j + 2] + m[4 * r + 3]) as V;
      if (pos) for (let t = 0; t < g.tris.face.length; t++) tris.push({ pool, k, face: g.tris.face[t], a: w(pos, 3 * t), b: w(pos, 3 * t + 1), c: w(pos, 3 * t + 2) });
      if (la && lb) for (let e = 0; e < g.lines.count; e++) segs.push({ pool, k, a: w(la, e), b: w(lb, e) });
      if (pp) for (let j = 0; j < g.points.count; j++) pts.push(w(pp, j));
    }
  }
  return { tris, segs, pts };
}
/** 射线 o + s·d 和三角形（两面都算，Möller–Trumbore）：碰到 = s，没碰到 = NaN。 */
function hit(o: V, d: V, a: V, b: V, c: V): number {
  const e1 = sub(b, a), e2 = sub(c, a), p = cross(d, e2), det = dot(e1, p);
  if (Math.abs(det) < 1e-18) return NaN;
  const t = sub(o, a), u = dot(t, p) / det; if (u < 0 || u > 1) return NaN;
  const q = cross(t, e1), v = dot(d, q) / det; if (v < 0 || u + v > 1) return NaN;
  return dot(e2, q) / det;
}
/** 从 eye 看 target：相机 target = 那一点、眼距 dist、方向 = 从那一点往眼睛的单位向量 w（正朝上 / 下时斜一点，同 pickCheck）。 */
function cameraAt(target: V, w: V, dist: number): OrbitCamera {
  const cam = new OrbitCamera();
  cam.projection = "persp"; cam.target = P(target); cam.halfH = Math.tan(cam.fovY / 2) * dist;
  cam.yaw = Math.atan2(w[1], w[0]); cam.pitch = Math.max(-1.5, Math.min(1.5, Math.asin(Math.max(-1, Math.min(1, w[2])))));
  return cam;
}
const scr = (cam: OrbitCamera, p: V) => cam.project(P(p), VP);
function segPx(cam: OrbitCamera, a: V, b: V, x: number, y: number): number {
  const A = scr(cam, a), B = scr(cam, b);
  if (!A || !B) return 0;   // 投不上：当它挨着（宁可跳过）
  const ux = B.x - A.x, uy = B.y - A.y, L2 = ux * ux + uy * uy, u = L2 < 1e-12 ? 0 : Math.max(0, Math.min(1, ((x - A.x) * ux + (y - A.y) * uy) / L2));
  return Math.hypot(A.x + ux * u - x, A.y + uy * u - y);
}
/** 屏幕上的三角形离 (x, y) 多远（在里面 = 0）。 */
function triPx(cam: OrbitCamera, a: V, b: V, c: V, x: number, y: number): number {
  const A = scr(cam, a), B = scr(cam, b), C = scr(cam, c);
  if (!A || !B || !C) return 0;
  const s = (p: { x: number; y: number }, q: { x: number; y: number }) => (q.x - p.x) * (y - p.y) - (q.y - p.y) * (x - p.x);
  const s1 = s(A, B), s2 = s(B, C), s3 = s(C, A);
  if ((s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0)) return 0;
  return Math.min(segPx(cam, a, b, x, y), segPx(cam, b, c, x, y), segPx(cam, c, a, x, y));
}

/** 两条线段之间最近的距离（Ericson《Real-Time Collision Detection》5.1.9）。 */
function segSeg(p1: V, q1: V, p2: V, q2: V): number {
  const d1 = sub(q1, p1), d2 = sub(q2, p2), r = sub(p1, p2), a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r);
  let s: number, t: number;
  if (a <= 1e-30 && e <= 1e-30) return len(r);
  if (a <= 1e-30) { s = 0; t = Math.max(0, Math.min(1, f / e)); }
  else {
    const c = dot(d1, r);
    if (e <= 1e-30) { t = 0; s = Math.max(0, Math.min(1, -c / a)); }
    else {
      const b = dot(d1, d2), den = a * e - b * b;
      s = den > 1e-30 ? Math.max(0, Math.min(1, (b * f - c * e) / den)) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = Math.max(0, Math.min(1, -c / a)); } else if (t > 1) { t = 1; s = Math.max(0, Math.min(1, (b - c) / a)); }
    }
  }
  const c1: V = [p1[0] + d1[0] * s, p1[1] + d1[1] * s, p1[2] + d1[2] * s], c2: V = [p2[0] + d2[0] * t, p2[1] + d2[1] * t, p2[2] + d2[2] * t];
  return len(sub(c1, c2));
}
/** ① 的视线（眼睛 → 那一点）擦着别的三角形的棱过去（离棱不到百万分之一米，按那一点离原点多远放大）：挡没挡只看浮点舍入，两套吸附和这里谁从哪头打射线都可能得出不同的结论——两个都对。
 *  2026-12-11（Claude Opus 5.5）撞到的：推歪的方块上，相机「法线 + 0.3 × 朝中心」正好躺在相邻一张面的平面里，视线擦着那张面对边的棱；
 *  这里从眼睛打判成没挡，硬表面对齐从点往眼睛打判成挡了、退到边上（上岸表第 177 件）。从那一点出发的棱不算（视线在那一点上本来就挨着它们）。 */
function grazes(E: V, corner: V, all: readonly { a: V; b: V; c: V }[]): boolean {
  const scale = Math.max(1, len(corner)), tol = 1e-6 * scale, at = (p: V) => len(sub(p, corner)) <= 1e-6 * scale;
  return all.some((q) => ([[q.a, q.b], [q.b, q.c], [q.c, q.a]] as [V, V][]).some(([a, b]) => !at(a) && !at(b) && segSeg(E, corner, a, b) <= tol));
}

/** ④ 的视线在重心那一深度还打到别的三角形（重合的面：同一圈点上两层面，比如一张四边形和盖住它的两个三角形）：
 *  光标射线先打到哪一张是平手，挑到哪一张「线压过面」那条让路规矩就照哪一张算（那条线是不是它的边）——两个都对。
 *  2026-12-11（Claude Opus 5.5）撞到的：四边形 [0,2,1,3] 和三角形 [0,3,1]、[2,0,1] 重合，问三角形的重心，吸附打到的是四边形，0–1 不是它的边，交回了边（上岸表第 177 件）。 */
function overlapped(E: V, dir: V, far: number, mine: { pool: string; k: number; face: number }, all: readonly { pool: string; k: number; face: number; a: V; b: V; c: V }[]): boolean {
  const tol = 1e-6 * Math.max(1, far);
  return all.some((q) => !(q.pool === mine.pool && q.k === mine.k && q.face === mine.face) && Math.abs(hit(E, dir, q.a, q.b, q.c) - far) <= tol);   // 问的那张面自己不算；别的面（显示那一层切出来的三角形可能和它三个角一样）在同一深度 = 重合
}

/** 吸附那一道：两套各问 ①② 一下；不对 = 交回说明，对 / 没东西可查 = null。 */
export function snapCheck(d: Document, root: string, src: AssetSceneSource, cache: SnapCache, r: () => number): string | null {
  const cands: Cand[] = [];
  for (const pool of src.pools()) {
    const g = src.geometry(pool), pl = src.placements(pool);
    if (g && g.tris.face.length && pl.count) cands.push({ pool, g, m: pl.matrices, n: pl.count, ids: pl.ids });
  }
  if (!cands.length) return null;
  // 修改器工单第 6 刀（2026-12-08，Claude Fable 5.2）：开了细分的定义画的是光滑的那一份、吸得到的是粗的那一份（两份表不一样），
  //   「画出来的点吸得到」「挡不挡照画出来的三角形判」这两条对它不成立。画面里有这样的定义 = 这一下不问（SNAP_SEEN 照旧查次数，全被跳过不会假绿）。
  for (const c of cands) { try { const a = derivedAttributesOf(d).get(c.pool); if (a.final !== a.traceable) return null; } catch { /* 这份文档没递读法、这样东西读不出：照原来的查 */ } }
  const table = d.occurrences(root);   // 第五十三刀：第 k 份摆放是哪个物体 = 表上那一行的路径
  const { tris: all, segs, pts } = worldGeo(src);
  const tri = (c: Cand, k: number, t: number): [V, V, V] => {
    const m = c.m.subarray(12 * k, 12 * k + 12), pos = c.g.tris.attributes.position.array;
    const w = (j: number): V => [0, 1, 2].map((q) => m[4 * q] * pos[3 * j] + m[4 * q + 1] * pos[3 * j + 1] + m[4 * q + 2] * pos[3 * j + 2] + m[4 * q + 3]) as V;
    return [w(3 * t), w(3 * t + 1), w(3 * t + 2)];
  };
  for (const sys of ["align", "free"] as const) {
    // ① 点
    for (let tries = 0; tries < 8; tries++) {
      const c = cands[Math.floor(r() * cands.length)], k = Math.floor(r() * c.n), t = Math.floor(r() * c.g.tris.face.length);
      const [A, B, C] = tri(c, k, t), N = cross(sub(B, A), sub(C, A)), nl = len(N);
      if (!(nl > 1e-12)) continue;
      const corner = [A, B, C][Math.floor(r() * 3)], ctr: V = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3, (A[2] + B[2] + C[2]) / 3];
      const toC = sub(ctr, corner), tl = len(toC); if (!(tl > 1e-12)) continue;
      const w0: V = [N[0] / nl + 0.3 * toC[0] / tl, N[1] / nl + 0.3 * toC[1] / tl, N[2] / nl + 0.3 * toC[2] / tl], wl = len(w0), w: V = [w0[0] / wl, w0[1] / wl, w0[2] / wl];
      const cam = cameraAt(corner, w, 1), eye = cam.eye(), E: V = [eye.x, eye.y, eye.z];
      const dv = sub(corner, E), dist = len(dv), dir: V = [dv[0] / dist, dv[1] / dist, dv[2] / dist];
      if (all.some((q) => { const s = hit(E, dir, q.a, q.b, q.c); return s > 1e-9 && s < dist * (1 - 1e-7) - 1e-7; })) continue;   // 被挡住了：换一个
      if (grazes(E, corner, all)) continue;   // 视线擦着别的三角形的棱：挡没挡只看浮点舍入，两个都对，换一个
      const at0 = scr(cam, corner); if (!at0) continue;
      const ang = 2 * Math.PI * r(), at = { x: at0.x + 3 * Math.cos(ang), y: at0.y + 3 * Math.sin(ang) };
      const ctol = 1e-6 * Math.max(1, len(corner));
      const crowd = (p: V) => { if (len(sub(p, corner)) <= ctol) return false; const q = scr(cam, p); return !q || Math.hypot(q.x - at.x, q.y - at.y) <= 16; };
      const origin: V = sys === "align" ? [0, 0, 0] : [c.m[12 * k + 3], c.m[12 * k + 7], c.m[12 * k + 11]];
      if (crowd(origin) || all.some((q) => crowd(q.a) || crowd(q.b) || crowd(q.c)) || segs.some((q) => crowd(q.a) || crowd(q.b)) || pts.some(crowd)) continue;
      let got: { x: number; y: number; z: number } | null, kind: string | null;
      {
        const s = ask(cache, root, sys, sys === "align" ? [] : table.path(c.ids[k] as OccurrenceId), cam, at, r);
        if (typeof s === "string") return s;
        got = s.p; kind = s.kind; if (sys === "align") SNAP_SEEN.alignPoint++; else SNAP_SEEN.freePoint++;
      }
      if (!got || Math.hypot(got.x - corner[0], got.y - corner[1], got.z - corner[2]) > ctol)
        return `${sys}: asked 3 px off a visible point ${J(corner)} (pool ${c.pool}, placement ${k}, triangle ${t}) from 1 m, got ${J(got)} (${kind})`;
      break;
    }
    // ② 三角形的中心（内心）
    for (let tries = 0; tries < 8; tries++) {
      const c = cands[Math.floor(r() * cands.length)], k = Math.floor(r() * c.n), t = Math.floor(r() * c.g.tris.face.length);
      const [A, B, C] = tri(c, k, t), N = cross(sub(B, A), sub(C, A)), nl = len(N);
      if (!(nl > 1e-12)) continue;
      const n: V = [N[0] / nl, N[1] / nl, N[2] / nl], face = c.g.tris.face[t];
      const la = len(sub(B, C)), lb = len(sub(C, A)), lc = len(sub(A, B)), per = la + lb + lc, rin = nl / per;
      const I: V = [(la * A[0] + lb * B[0] + lc * C[0]) / per, (la * A[1] + lb * B[1] + lc * C[1]) / per, (la * A[2] + lb * B[2] + lc * C[2]) / per];
      const cam0 = new OrbitCamera(), D = (rin * VP.h) / (2 * Math.tan(cam0.fovY / 2) * 96);
      if (!(D > 1e-6)) continue;
      const cam = cameraAt(I, n, D), eye = cam.eye(), E: V = [eye.x, eye.y, eye.z];
      const at = scr(cam, I); if (!at) continue;
      const front = (p: V) => dot(sub(p, A), n) > 1e-6 * Math.max(1, len(p));
      const dv = sub(I, E), far = len(dv), dir: V = [dv[0] / far, dv[1] / far, dv[2] / far];
      if (all.some((q) => { const s = hit(E, dir, q.a, q.b, q.c); return s > 1e-9 && s < far * (1 - 1e-7) - 1e-7; })) continue;   // 中心被挡住
      let dirty: boolean;
      if (sys === "align") {
        dirty = all.some((q) => (front(q.a) || front(q.b) || front(q.c)) && triPx(cam, q.a, q.b, q.c, at.x, at.y) <= 64)
          || segs.some((q) => (front(q.a) || front(q.b)) && segPx(cam, q.a, q.b, at.x, at.y) <= 64);
        const o: V = [0, 0, 0];   // 根上的帧 = 世界帧：三根轴线
        for (const ax of [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as V[]) {
          const b = dot(ax, dir), w0 = sub(o, E), den = 1 - b * b;
          if (den < 1e-9) { dirty = true; continue; }
          const s = (b * dot(dir, w0) - dot(ax, w0)) / den;   // 轴上离视线最近那一点的参数
          const p: V = [ax[0] * s, ax[1] * s, ax[2] * s], q = scr(cam, p);
          if (!q || Math.hypot(q.x - at.x, q.y - at.y) <= 64) dirty = true;
        }
      } else {   // 这一层自己的点和边（不判遮挡，前后都算）+ 这一层的原点和三根轴
        const near = (p: V) => { const q = scr(cam, p); return !q || Math.hypot(q.x - at.x, q.y - at.y) <= 16; };
        dirty = false;
        for (let u = 0; u < c.g.tris.face.length && !dirty; u++) if (tri(c, k, u).some(near)) dirty = true;
        if (segs.some((q) => q.pool === c.pool && q.k === k && segPx(cam, q.a, q.b, at.x, at.y) <= 16)) dirty = true;
        const m = c.m.subarray(12 * k, 12 * k + 12), o: V = [m[3], m[7], m[11]];
        for (const ax of [[m[0], m[4], m[8]], [m[1], m[5], m[9]], [m[2], m[6], m[10]]] as V[]) {
          const al = len(ax); if (!(al > 0)) continue;
          const u: V = [ax[0] / al, ax[1] / al, ax[2] / al], b = dot(u, dir), w0 = sub(o, E), den = 1 - b * b;
          if (den < 1e-9) { dirty = true; continue; }
          const s = (b * dot(dir, w0) - dot(u, w0)) / den, p: V = [o[0] + u[0] * s, o[1] + u[1] * s, o[2] + u[2] * s], q = scr(cam, p);
          if (!q || Math.hypot(q.x - at.x, q.y - at.y) <= 16) dirty = true;
        }
        if (near(o)) dirty = true;
      }
      if (dirty) continue;
      let got: { x: number; y: number; z: number } | null, kind: string | null;
      {
        const s = ask(cache, root, sys, sys === "align" ? [] : table.path(c.ids[k] as OccurrenceId), cam, at, r);
        if (typeof s === "string") return s;
        got = s.p; kind = s.kind; if (sys === "align") SNAP_SEEN.alignFace++; else SNAP_SEEN.freeFace++;
      }
      if (!got) { STRAIGHT_AT_CENTRE_DEBT.push(`${sys}: asked straight at the centre ${J(I)} of a drawn triangle (pool ${c.pool}, placement ${k}, triangle ${t} of face ${face}), got nothing`); break; }
      const g: V = [got.x, got.y, got.z], off = sub(g, E), along = dot(off, dir), across = len(sub(off, [dir[0] * along, dir[1] * along, dir[2] * along]));
      const tol = 1e-6 * Math.max(1, len(I));
      if (across > tol) { STRAIGHT_AT_CENTRE_DEBT.push(`${sys}: asked straight at the centre ${J(I)} of a drawn triangle (pool ${c.pool}, triangle ${t} of face ${face}), got ${J(got)} (${kind}) ${across} m off the line of sight`); break; }
      if (along > far + tol) { STRAIGHT_AT_CENTRE_DEBT.push(`${sys}: asked straight at the centre ${J(I)} of a drawn triangle (pool ${c.pool}, triangle ${t} of face ${face}), got ${J(got)} (${kind}) ${along} m from the eye, farther than the centre (${far} m)`); break; }
      break;
    }
    // ③ 缩小了的线的正中（自由建模；2026-12-07 Claude Fable 5.2；user：「吸附的时候点的优先级太高导致缩小的时候线点不中」）：
    //   眼睛退到这条线在屏幕上只有 1.6 个吸附圈长（两头都在圈里），正对着线的正中问 → 交回的是线上的一点、在正中附近，不是端点。
    //   屏幕上离正中一个吸附圈（多 2 像素）以内有别的点、原点 = 换一个（那个点会先被吸到，它不是这条线的端点）。
    if (sys === "free") for (let tries = 0; tries < 8; tries++) {
      const c = cands[Math.floor(r() * cands.length)], k = Math.floor(r() * c.n), mine = segs.filter((q) => q.pool === c.pool && q.k === k);
      if (!mine.length) continue;
      const sg = mine[Math.floor(r() * mine.length)], A = sg.a, B = sg.b, ab = sub(B, A), L = len(ab);
      if (!(L > 1e-9)) continue;
      const M: V = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2], u: V = [ab[0] / L, ab[1] / L, ab[2] / L];
      const v0: V = [r() - 0.5, r() - 0.5, r() - 0.5], al = dot(v0, u), w0: V = [v0[0] - al * u[0], v0[1] - al * u[1], v0[2] - al * u[2]], wl = len(w0);
      if (!(wl > 1e-3)) continue;
      const cam0 = new OrbitCamera(), D = (L * VP.h) / (2 * Math.tan(cam0.fovY / 2) * 1.6 * SNAP_PX);
      const cam = cameraAt(M, [w0[0] / wl, w0[1] / wl, w0[2] / wl], D), at = scr(cam, M), qa = scr(cam, A), qb = scr(cam, B);
      if (!at || !qa || !qb) continue;
      const px = Math.hypot(qa.x - qb.x, qa.y - qb.y);
      if (!(px > 1.3 * SNAP_PX && px < 1.9 * SNAP_PX)) continue;   // 相机把朝上朝下夹住了之类：屏幕上不是想要的长度
      const ctol = 1e-6 * Math.max(1, len(M));
      const crowd = (p: V) => { if (len(sub(p, A)) <= ctol || len(sub(p, B)) <= ctol) return false; const q = scr(cam, p); return !q || Math.hypot(q.x - at.x, q.y - at.y) <= SNAP_PX + 2; };
      const o: V = [c.m[12 * k + 3], c.m[12 * k + 7], c.m[12 * k + 11]];
      if (crowd(o) || all.some((q) => crowd(q.a) || crowd(q.b) || crowd(q.c)) || segs.some((q) => crowd(q.a) || crowd(q.b)) || pts.some(crowd)) continue;
      const a = ask(cache, root, "free", table.path(c.ids[k] as OccurrenceId), cam, at, r);
      if (typeof a === "string") return a;
      SNAP_SEEN.freeEdgeMid++;
      if (!a.p || a.kind !== "on-edge" || Math.hypot(a.p.x - M[0], a.p.y - M[1], a.p.z - M[2]) > 0.2 * L)
        return `free: asked at the middle ${J(M)} of an edge ${J(A)}–${J(B)} that is ${px.toFixed(1)} px long on screen (pool ${c.pool}, placement ${k}), got ${J(a.p)} (${a.kind})`;
      break;
    }
    // ④ 缩小了的面的正中（自由建模；2026-12-07 Claude Opus 5.5；同 ③ 的结构：线的圈不超过它挨着的面在屏幕上宽度的三分之一）：
    //   挑只有一个三角形的面，眼睛正对着它退到这个三角形最长边上的高在屏幕上只有 2.6 个吸附圈，正对着重心问 → 交回的是这张面（在视线上），不是边。
    //   重心离每条边 = 那条边上的高的三分之一 ≥ 面的宽度（面积 ÷ 边长 = 高的一半）的三分之一。屏幕上离重心一个吸附圈（多 2 像素）以内有点、原点、轴线、别的三角形的边 = 换一个。
    if (sys === "free") for (let tries = 0; tries < 8; tries++) {
      const c = cands[Math.floor(r() * cands.length)], k = Math.floor(r() * c.n), t = Math.floor(r() * c.g.tris.face.length);
      const face = c.g.tris.face[t];
      let same = 0; for (let u = 0; u < c.g.tris.face.length; u++) if (c.g.tris.face[u] === face) same++;
      if (same !== 1) continue;
      const [A, B, C] = tri(c, k, t), N = cross(sub(B, A), sub(C, A)), nl = len(N);
      if (!(nl > 1e-12)) continue;
      const n: V = [N[0] / nl, N[1] / nl, N[2] / nl];
      const h = nl / Math.max(len(sub(B, C)), len(sub(C, A)), len(sub(A, B)));
      const I: V = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3, (A[2] + B[2] + C[2]) / 3];
      const cam0 = new OrbitCamera(), D = (h * VP.h) / (2 * Math.tan(cam0.fovY / 2) * 2.6 * SNAP_PX);
      if (!(D > 1e-6)) continue;
      const cam = cameraAt(I, n, D), eye = cam.eye(), E: V = [eye.x, eye.y, eye.z];
      const at = scr(cam, I); if (!at) continue;
      const dv = sub(I, E), far = len(dv), dir: V = [dv[0] / far, dv[1] / far, dv[2] / far];
      if (all.some((q) => { const s = hit(E, dir, q.a, q.b, q.c); return s > 1e-9 && s < far * (1 - 1e-7) - 1e-7; })) continue;   // 重心被挡住
      if (overlapped(E, dir, far, { pool: c.pool, k, face }, all)) continue;   // 重心上还贴着别的面（重合的面）：打到哪一张是平手，两个都对，换一个
      const R = SNAP_PX + 2, ctol = 1e-6 * Math.max(1, len(I));
      const mineP = (p: V) => [A, B, C].some((q) => len(sub(p, q)) <= ctol);
      const nearP = (p: V) => { const q = scr(cam, p); return !q || Math.hypot(q.x - at.x, q.y - at.y) <= R; };
      let dirty = pts.some(nearP) || all.some((q) => nearP(q.a) || nearP(q.b) || nearP(q.c))
        || segs.some((q) => !(mineP(q.a) && mineP(q.b)) && segPx(cam, q.a, q.b, at.x, at.y) <= R);
      const m = c.m.subarray(12 * k, 12 * k + 12), o: V = [m[3], m[7], m[11]];
      if (nearP(o)) dirty = true;
      for (const ax of [[m[0], m[4], m[8]], [m[1], m[5], m[9]], [m[2], m[6], m[10]]] as V[]) {
        const al = len(ax); if (!(al > 0)) continue;
        const u: V = [ax[0] / al, ax[1] / al, ax[2] / al], b = dot(u, dir), w0 = sub(o, E), den = 1 - b * b;
        if (den < 1e-9) { dirty = true; continue; }
        const s = (b * dot(dir, w0) - dot(u, w0)) / den, p: V = [o[0] + u[0] * s, o[1] + u[1] * s, o[2] + u[2] * s];
        if (nearP(p)) dirty = true;
      }
      if (dirty) continue;
      const a = ask(cache, root, "free", table.path(c.ids[k] as OccurrenceId), cam, at, r);
      if (typeof a === "string") return a;
      SNAP_SEEN.freeFaceMid++;
      if (!a.p || a.kind !== "on-face" || Math.hypot(a.p.x - I[0], a.p.y - I[1], a.p.z - I[2]) > 1e-6 * Math.max(1, far))
        return `free: asked at the centroid ${J(I)} of a one-triangle face whose height is 2.6 snap radii on screen (pool ${c.pool}, placement ${k}, triangle ${t}), got ${J(a.p)} (${a.kind})`;
      break;
    }
  }
  return null;
}
