// src/systems/snap/align/occlusion.ts —— 挡没挡住：按三角形算（大刀第三十六刀）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
// 意思照老的 src/editor/solver.ts 的 occludedBy / occludedSpansOnLine（代码按新数据重写，规则没改）：
//   · 点 p 被挡 = 从 p 沿 pf.viewDir(p) 往眼睛那边，碰到一个三角形、而且碰到的地方离 p 超过共面容差（贴在面上的点不算被它挡；老的写死 10 微米同一个数），
//     并且在眼睛这一侧（离 p 不到 pf.viewDistance(p)；正交 = 不设上限）。
//     这一处和老代码不一样：老的注释写「p 与眼睛之间隔着某膜 → 被挡」，代码只有下限、没有到眼睛为止的上限，相机背后的面也算挡住
//     （人在屋里往前看，身后的墙会把前面的点判成看不见）。统筹 2026-11-26 定 A：让代码对上它自己写的规矩；老程序不补，记欠账。
//   · 线的遮挡 = 可见区间裁剪：每个三角形把直线切成几段（三角形的平面 + 眼睛到三条边的三个侧面，全是一次方程的根），每段取中点按它自己的视线判。
//   · 手里的面（手透明的时候）不挡；手不透明（pp 的帽）就照挡。
//   · 新加的一条（施工单）：一个点不被它自己挨着的面挡；一条边上的点不被这条边挨着的面挡（按环判挨着，同拾取 src/systems/pick）。
// 只看光标附近的三角形（屏幕上的包围框离光标在 r 之内）：这一次问里现挑一遍，不留（不是屏幕索引）；没有 project 的帧（VR）= 全部。
import { type Pt3, add3, cross3, dot3, scale3, sub3 } from "../../../utilities/exact-math/vec3.ts";
import type { PointerFrame } from "../../../view/pointer-frame.ts";
import type { Live, LivePart } from "../../../derived-data/snap-world/live.ts";
import type { AlignHand } from "./solve.ts";
import { NO_HAND } from "./solve.ts";

/** 自己挨着的面：哪一份摆放、哪几张面（面的下标）。 */
export interface Own { readonly lp: LivePart; readonly faces: ReadonlySet<number> }

/** 一次问里的手：点 / 面在不在手里（每份摆放算一次，这一次问里不再算）。 */
export interface HandView {
  readonly opaque: boolean;
  readonly empty: boolean;
  point(lp: LivePart, i: number): boolean;
  /** 面在手里：hand.faces 表态优先；否则由点推（环上有一个点在手里）。 */
  face(lp: LivePart, f: number): boolean;
}
export function handView(hand: AlignHand): HandView {
  if (hand === NO_HAND) return { opaque: hand.opaque, empty: true, point: () => false, face: () => false };
  const pts = new Map<LivePart, Uint8Array>(), fcs = new Map<LivePart, Uint8Array>();
  const pointsOf = (lp: LivePart): Uint8Array => {
    let a = pts.get(lp);
    if (!a) {
      const s = lp.shape, r = s.points.row; a = new Uint8Array(s.points.count);
      for (let i = 0; i < a.length; i++) a[i] = hand.has({ asset: s.asset, domain: "point", row: r[i] }) ? 1 : 0;
      pts.set(lp, a);
    }
    return a;
  };
  return {
    opaque: hand.opaque, empty: false,
    point: (lp, i) => pointsOf(lp)[i] === 1,
    face(lp, f) {
      let a = fcs.get(lp);
      if (!a) {
        const s = lp.shape, F = s.faces; a = new Uint8Array(F.count);
        if (hand.faces) for (let k = 0; k < F.count; k++) a[k] = hand.faces({ asset: s.asset, domain: "face", row: F.row[k] }) ? 1 : 0;
        else { const P = pointsOf(lp); for (let k = 0; k < F.count; k++) for (let j = F.loopStart[k]; j < F.loopStart[k + 1]; j++) if (P[F.loop[j]]) { a[k] = 1; break; } }
        fcs.set(lp, a);
      }
      return a[f] === 1;
    },
  };
}

/** 点挨着哪几张面（面的下标）：每份摆放第一次问时从环现算一次（两趟：先数、再填），这一次问里不再算。 */
export function adjacencyOf(): (lp: LivePart) => { facesOfPoint(i: number): Int32Array } {
  const got = new Map<LivePart, { facesOfPoint(i: number): Int32Array }>();
  return (lp) => {
    let a = got.get(lp);
    if (!a) {
      const F = lp.shape.faces, n = lp.shape.points.count, st = new Int32Array(n + 1);
      for (let j = 0; j < F.loop.length; j++) st[F.loop[j] + 1]++;
      for (let i = 0; i < n; i++) st[i + 1] += st[i];
      const fill = st.slice(0, n), list = new Int32Array(F.loop.length);
      for (let f = 0; f < F.count; f++) for (let j = F.loopStart[f]; j < F.loopStart[f + 1]; j++) list[fill[F.loop[j]]++] = f;
      a = { facesOfPoint: (i) => list.subarray(st[i], st[i + 1]) };
      got.set(lp, a);
    }
    return a;
  };
}

/** 一次问的遮挡现场。 */
export interface Occ {
  readonly L: Live;
  readonly pf: PointerFrame;
  readonly hand: HandView;
  readonly tol: number;
  /** 光标附近的三角形：两个一组（第几份摆放、第几个三角形）；null = 全部。 */
  readonly near: Int32Array | null;
  /** 和 near 同顺序、每个三角形在屏幕上的框（四个一组：x 最小、x 最大、y 最小、y 最大；有角投不上 = 无穷大的框）；near 是 null 时也是 null。 */
  readonly nearBox: Float64Array | null;
  /** 投到屏幕（同 pf.project）；没有 = VR 帧。点的遮挡先看它落不落在三角形的屏幕框里：落不进的不可能挡住它（从点往眼睛的视线投到屏幕上只是一个点）。 */
  readonly project: ((p: Pt3) => { x: number; y: number } | null) | null;
  /** 候选的点 / 线起点（对象身份）→ 它自己挨着的面；只在这一次问里有。 */
  readonly own: WeakMap<object, Own>;
}

/** 三角形在屏幕上的包围框离 (x, y) 在 r 之内（有一个角投不上 = 算进来）；帧没有 project = null（全部）。
 *  box = 同顺序每个三角形的屏幕框（这一次问里用，不留）。 */
export function nearTris(L: Live, x: number, y: number, r: number): { tris: Int32Array; box: Float64Array } | null {
  if (!L.projected) return null;
  const out: number[] = [], bx: number[] = [];
  for (let k = 0; k < L.parts.length; k++) {
    const lp = L.parts[k], T = lp.shape.tris, C = T.corners, N = lp.near?.tris;   // 有屏幕索引 = 只看指针附近的候选（超集，同一个判定）
    for (let j = 0, m = N ? N.length : T.count; j < m; j++) {
      const t = N ? N[j] : j;
      const a = lp.screen(C[3 * t]), b = lp.screen(C[3 * t + 1]), c = lp.screen(C[3 * t + 2]);
      // 有一个角投不上、或者投影靠不住（离眼睛比近平面还近，按近平面深度夹过；大刀第三十七刀修：以前只认 null，夹过的框是错的会被漏筛）= 算进来、框无穷大
      if (!a || !b || !c || !lp.exact(C[3 * t]) || !lp.exact(C[3 * t + 1]) || !lp.exact(C[3 * t + 2])) { out.push(k, t); bx.push(-Infinity, Infinity, -Infinity, Infinity); continue; }
      const x0 = Math.min(a.x, b.x, c.x), x1 = Math.max(a.x, b.x, c.x), y0 = Math.min(a.y, b.y, c.y), y1 = Math.max(a.y, b.y, c.y);
      if (x0 - r > x || x1 + r < x || y0 - r > y || y1 + r < y) continue;
      out.push(k, t); bx.push(x0, x1, y0, y1);
    }
  }
  return { tris: Int32Array.from(out), box: Float64Array.from(bx) };
}

/** 射线 o + t·d 和世界里的三角形（两面都算）：碰到 = t，没碰到 = NaN。Möller–Trumbore（同拾取）。 */
export function hitTri(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, w: Float64Array, a: number, b: number, c: number): number {
  const ax = w[3 * a], ay = w[3 * a + 1], az = w[3 * a + 2];
  const e1x = w[3 * b] - ax, e1y = w[3 * b + 1] - ay, e1z = w[3 * b + 2] - az, e2x = w[3 * c] - ax, e2y = w[3 * c + 1] - ay, e2z = w[3 * c + 2] - az;
  const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < 1e-18) return NaN;
  const inv = 1 / det, tx = ox - ax, ty = oy - ay, tz = oz - az, u = (tx * px + ty * py + tz * pz) * inv;
  if (u < 0 || u > 1) return NaN;
  const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) * inv;
  if (v < 0 || u + v > 1) return NaN;
  return (e2x * qx + e2y * qy + e2z * qz) * inv;
}

/** 这一个三角形挡不挡：手里的面（手透明）、自己挨着的面不挡。 */
function skips(o: Occ, lp: LivePart, f: number, own: Own | undefined): boolean {
  if (!o.hand.opaque && !o.hand.empty && o.hand.face(lp, f)) return true;
  return own !== undefined && own.lp === lp && own.faces.has(f);
}
type Seen = { readonly a: { x: number; y: number }; readonly b: { x: number; y: number } };
/** 屏幕上的线段 a→b 碰不碰框 [x0, x1] × [y0, y1]（Liang–Barsky 裁剪）。 */
function segMeetsBox(s: Seen, x0: number, x1: number, y0: number, y1: number): boolean {
  let lo = 0, hi = 1;
  const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y;
  for (const [p, q] of [[-dx, s.a.x - x0], [dx, x1 - s.a.x], [-dy, s.a.y - y0], [dy, y1 - s.a.y]] as const) {
    if (p === 0) { if (q < 0) return false; continue; }
    const r = q / p;
    if (p < 0) { if (r > hi) return false; if (r > lo) lo = r; } else { if (r < lo) return false; if (r < hi) hi = r; }
  }
  return true;
}
/** at = 一个点在屏幕上 / 一条线段在屏幕上（两头都在眼睛前面才给）：落不进三角形屏幕框（多留 1 像素）的三角形挡不住它，不打射线。 */
function eachTri(o: Occ, fn: (lp: LivePart, t: number) => boolean | void, at?: { x: number; y: number } | Seen | null): void {
  const P = o.L.parts, B = o.nearBox;
  if (o.near) {
    for (let i = 0; i < o.near.length; i += 2) {
      if (at && B) {
        const x0 = B[2 * i] - 1, x1 = B[2 * i + 1] + 1, y0 = B[2 * i + 2] - 1, y1 = B[2 * i + 3] + 1;
        if ("a" in at ? !segMeetsBox(at, x0, x1, y0, y1) : at.x < x0 || at.x > x1 || at.y < y0 || at.y > y1) continue;
      }
      if (fn(P[o.near[i]], o.near[i + 1]) === true) return;
    }
    return;
  }
  for (const lp of P) for (let t = 0; t < lp.shape.tris.count; t++) if (fn(lp, t) === true) return;
}

/** 点 p 被挡住（own = 它自己挨着的面；不给 = 查候选身份表）。 */
export function occludedBy(o: Occ, p: Pt3, own: Own | undefined = o.own.get(p)): boolean {
  const d = o.pf.viewDir(p), lim = o.pf.viewDistance(p);
  let hit = false;
  eachTri(o, (lp, t) => {
    const T = lp.shape.tris;
    if (skips(o, lp, T.face[t], own)) return;
    const s = hitTri(p.x, p.y, p.z, d.x, d.y, d.z, lp.wp, T.corners[3 * t], T.corners[3 * t + 1], T.corners[3 * t + 2]);
    if (s > o.tol && s < lim) { hit = true; return true; }
  }, o.project?.(p));
  return hit;
}

/** 直线 a + t·dir 在 [tMin, tMax] 里被挡住的区间（升序、已合并）。own 不给 = 查候选身份表（按 a）。 */
export function occludedSpansOnLine(o: Occ, a: Pt3, dir: Pt3, tMin: number, tMax: number, own: Own | undefined = o.own.get(a)): [number, number][] {
  const spans: [number, number][] = [];
  const at = (t: number): Pt3 => add3(a, scale3(dir, t));
  // 两头都有限、都投得上（都在眼睛前面）→ 整段投到屏幕上是一条直线段，拿它筛三角形
  const qa = Number.isFinite(tMin) ? o.project?.(at(tMin)) : null, qb = qa && Number.isFinite(tMax) ? o.project?.(at(tMax)) : null;
  eachTri(o, (lp, t) => {
    const T = lp.shape.tris;
    if (skips(o, lp, T.face[t], own)) return;
    const ia = T.corners[3 * t], ib = T.corners[3 * t + 1], ic = T.corners[3 * t + 2];
    const A = lp.pt(ia), B = lp.pt(ib), C = lp.pt(ic), n = cross3(sub3(B, A), sub3(C, A));
    if (dot3(n, n) < 1e-30) return;
    const cuts: number[] = [];
    const cutPlane = (m: Pt3, p0: Pt3): void => { const den = dot3(m, dir); if (Math.abs(den) > 1e-12) cuts.push(dot3(m, sub3(p0, a)) / den); };
    cutPlane(n, A);                                                       // 穿过三角形的平面
    for (const [p1, p2] of [[A, B], [B, C], [C, A]] as const) cutPlane(cross3(sub3(p2, p1), o.pf.viewDir(p1)), p1);   // 棱锥侧面
    const ts = [...new Set(cuts.filter((x) => Number.isFinite(x) && x > tMin + 1e-9 && x < tMax - 1e-9))].sort((x, y) => x - y);
    const ends = [tMin, ...ts, tMax];
    for (let i = 0; i + 1 < ends.length; i++) {
      const lo = ends[i], hi = ends[i + 1];
      if (hi - lo < 1e-9) continue;
      const tm = Number.isFinite(lo) && Number.isFinite(hi) ? (lo + hi) / 2 : Number.isFinite(lo) ? lo + Math.max(1, Math.abs(lo)) : Number.isFinite(hi) ? hi - Math.max(1, Math.abs(hi)) : 0;
      const p = at(tm), e = o.pf.viewDir(p);
      const s = hitTri(p.x, p.y, p.z, e.x, e.y, e.z, lp.wp, ia, ib, ic);
      if (s > o.tol && s < o.pf.viewDistance(p)) spans.push([lo, hi]);   // 眼睛这一侧才算（同 occludedBy）
    }
  }, qa && qb ? { a: qa, b: qb } : null);
  spans.sort((x, y) => x[0] - y[0]);
  const merged: [number, number][] = [];
  for (const sp of spans) {
    const last = merged[merged.length - 1];
    if (last && sp[0] <= last[1] + 1e-9) last[1] = Math.max(last[1], sp[1]);
    else merged.push([sp[0], sp[1]]);
  }
  return merged;
}
