// src/systems/snap/freeform.ts —— 自由建模的吸附（大刀第三十六刀）：光标吸附圈里最近的点（含原点）> 线（边上最近的点、三根轴）> 光标射线打到的面；点的圈不超过它连着的线在屏幕上长度的三分之一、线的圈不超过它挨着的面在屏幕上宽度（面积 ÷ 线长）的三分之一（2026-12-07）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
// 判断照老的 src/editor/tools/mesh-snap.ts meshSnapTarget（user 10-27「点（包括原点）-线（包括轴）-面」），读几何的那一半照新数据重写：
//   · 只看现在在的这一层自己的几何（层级档 0）；拿着部件挪的时候（held）= 不在拿着的部件下面的每一份（2026-12-06）；帧 = SnapWorld.frame（这一层的原点和三根轴）；
//   · moving 里的点、连着它们的线段、环上有它们的面都不算；
//   · 不判遮挡（老的也不判）；距离按屏幕（pf.project），帧没有 project（VR）= 点和线都不出，只剩面（老的也是：投不上就跳过）。
//   吸到点、边、面时交回吸到的是哪一个（on；UX 表第 6 件，2026-11-30：拾取高亮画它）；吸到的是别的部件里的（held 那一路）= 不交 on（ElementRef 只说哪份几何，说不出哪一份摆放）。
//   on 带着吸到的是那一行的哪一次出现（ElementRef.motion；2026-12-09）：吸到镜出来的那一半，拾取高亮就画在那一半上。
// 和硬表面那一套（align/）是两个系统（user 定），只共用「吸附对象」（shape.ts）。现算、不留。
import { type Pt3, add3, dot3, normalize3, scale3, sub3 } from "../../utilities/exact-math/vec3.ts";
import type { PointerFrame, Viewport } from "../pointer-frame/index.ts";
import { forEachBoundaryLoop, motionAt, type ElementRef } from "../../derived-data/snap-target/index.ts";
import { liveOf } from "../../derived-data/snap-world/live.ts";
import type { SnapWorld } from "../../derived-data/snap-world/index.ts";
import { aimAt, onScreen } from "../pointer-frame/aim.ts";
import type { SnapKind } from "./align/solve.ts";
import { hitTri } from "./align/occlusion.ts";
import type { ScreenIndex } from "../../derived-data/screen-index/index.ts";
import { hypot } from "../../utilities/exact-math/index.ts";

/** 吸到的一点：p = 世界坐标；kind = 吸到哪一类；on = 吸到的是这一层的哪个点 / 边 / 面（拾取高亮画它；原点、轴没有）。 */
/** 屏幕上两个点算同一处的距离（像素）。 */
const SAME_PX = 0.5;
export interface FreeformSnap { readonly p: Pt3; readonly kind: SnapKind; readonly on?: ElementRef }
export function freeformSnap(world: SnapWorld, pf: PointerFrame, vp: Viewport, cx: number, cy: number, radiusPx: number,
  moving: { has(point: ElementRef): boolean },
  /** 屏幕索引（src/systems/snap/cache.ts 给的）：点、线、三角形只看指针附近的格；不给 = 全扫。结果一样。 */
  index?: ScreenIndex | null,
  /** 拿着的部件（从根下来的路径；UX 表第 70 件 / 上岸表第 153 件，2026-12-06）：给了（可以是空的：复制时新的那几份还没有）= 吸附的世界里不在它们下面的每一份都参赛（别的部件、外面的、兄弟），拿着的那几份不吸自己；
   *  不给 = 只看现在在的这一层自己的几何（层级档 0）。 */
  held?: readonly (readonly string[])[],
  /** 镜像面（世界坐标的一点和法向；2026-12-09，修改器收尾，试行）：给了 = 光标射线打到镜像面、落点在这一层看得见的几何（两半）的外框里，算一个目标「在镜像面上」，
   *  和面同一档（点、线都没吸到时，和光标射线打到的面比谁近）。不给 = 没有。拿着部件挪的时候（held）不看。 */
  planes?: readonly { readonly origin: Pt3; readonly normal: Pt3 }[]): FreeformSnap | null {
  const aim = aimAt(vp, cx, cy);   // 指着的那一格的正中（拾取基座 src/systems/pointer-frame/aim.ts）
  if (!aim) return null;   // 光标在屏外：没有格 = 没有吸附的候选。下面每个候选投到屏上的那一点也得在屏里（onScreen）
  const { x, y } = aim;
  const own: number[] = [];
  const under = (p: readonly string[]) => held!.some((h) => h.length <= p.length && h.every((x, i) => p[i] === x));
  for (let k = 0; k < world.count; k++) if (held ? !under(world.path(k)) : world.tier(k) === 0) own.push(k);
  const L = liveOf(world, pf.project ? (p) => pf.project!(p, vp) : undefined, index?.prepare(x, y, radiusPx), undefined, own);
  const mov = L.parts.map((lp) => {
    const s = lp.shape, a = new Uint8Array(s.points.count);
    for (let i = 0; i < a.length; i++) a[i] = moving.has({ asset: s.asset, domain: "point", row: s.points.row[i] }) ? 1 : 0;
    return a;
  });
  let best: FreeformSnap | null = null, bd = radiusPx;
  let face: { snap: FreeformSnap; k: number; f: number; t: number } | null | undefined;
  /** 吸到的那个点是哪一份的第几个（原点 = null）。 */
  let bestPoint: { k: number; i: number } | null = null;
  // 点
  L.parts.forEach((lp, k) => {
    const N = lp.near?.points;
    for (let j = 0, m = N ? N.length : lp.shape.points.count; j < m; j++) {
      const i = N ? N[j] : j;
      if (lp.shape.points.snapExcluded?.[i] || mov[k][i]) continue;
      const q = lp.screen(i); if (!q) continue;
      const d = hypot(q.x - x, q.y - y);
      if (d <= bd && onScreen(vp, q)) { bd = d; bestPoint = { k, i }; best = { p: lp.pt(i), kind: "endpoint", ...(world.tier(lp.k) === 0 ? { on: { asset: lp.shape.asset, domain: "point" as const, row: lp.shape.points.row[i], ...motionAt(lp.shape.motion.points, i) } } : {}) }; }
    }
  });
  const F = world.frame, qo = pf.project?.(F.origin, vp);   // 原点也是「点」
  if (qo) { const d = hypot(qo.x - x, qo.y - y); if (d <= bd && onScreen(vp, qo)) { bd = d; bestPoint = null; best = { p: F.origin, kind: "origin" }; } }
  // 点的圈不超过它连着的线在屏幕上长度的三分之一（2026-12-07 Claude Fable 5.2；user：「吸附的时候点的优先级太高导致缩小的时候线点不中」）：
  //   吸到的点在屏幕上是一条线的端点（同一处没焊在一起的另一个点也算）、光标在这条线上的落点在中间三分之一、离线在吸附圈里 = 交回线（几条都是 = 离光标最近的那一条）。
  //   线在屏幕上长过三个吸附圈时落点在中间三分之一就已经出了点的圈，这一段不起作用；缩小了才生效。
  if (best && bestPoint) {
    const bp: { k: number; i: number } = bestPoint, qp = L.parts[bp.k].screen(bp.i)!;
    let mid: FreeformSnap | null = null, md = radiusPx;
    L.parts.forEach((lp, k) => {
      const S = lp.shape.segments, N = lp.near?.segments;
      for (let j = 0, m = N ? N.length : S.count; j < m; j++) {
        const sg = N ? N[j] : j, a = S.ends[2 * sg], b = S.ends[2 * sg + 1];
        if (S.soft?.[sg] || mov[k][a] || mov[k][b]) continue;
        const qa = lp.screen(a), qb = lp.screen(b); if (!qa || !qb) continue;
        // 这条线的一头在屏幕上就是吸到的那个点（同一个点，或者同一处没焊在一起的另一个点）
        if (hypot(qa.x - qp.x, qa.y - qp.y) > SAME_PX && hypot(qb.x - qp.x, qb.y - qp.y) > SAME_PX) continue;
        const ux = qb.x - qa.x, uy = qb.y - qa.y, L2 = ux * ux + uy * uy; if (L2 < 1e-9) continue;
        const u = ((x - qa.x) * ux + (y - qa.y) * uy) / L2;
        if (u < 1 / 3 || u > 2 / 3) continue;
        const d = hypot(qa.x + ux * u - x, qa.y + uy * u - y);
        if (d <= md && onScreen(vp, { x: qa.x + ux * u, y: qa.y + uy * u })) { md = d; const pa = lp.pt(a), pb = lp.pt(b); mid = { p: add3(pa, scale3(sub3(pb, pa), u)), kind: "on-edge", ...(world.tier(lp.k) === 0 ? { on: { asset: lp.shape.asset, domain: "edge" as const, row: S.row[sg], ...motionAt(lp.shape.motion.segments, sg) } } : {}) }; }
      }
    });
    if (mid) return mid;
  }
  if (best) return best;
  // 线：三根轴（光标射线离轴线最近的那一点，投到屏幕上在吸附圈里）
  {
    const ray = pf.ray(x, y, vp);
    for (const [ax, kind] of [[F.x, "axis-x"], [F.y, "axis-y"], [F.z, "axis-z"]] as const) {
      const u = normalize3(ax), w0 = sub3(F.origin, ray.origin), b = dot3(u, ray.dir), cc = dot3(ray.dir, ray.dir), dd = dot3(u, w0), ee = dot3(ray.dir, w0), den = cc - b * b;
      if (den < 1e-9) continue;
      const t = (b * ee - cc * dd) / den, p = add3(F.origin, scale3(u, t)), q = pf.project?.(p, vp);
      if (!q) continue;
      const d = hypot(q.x - x, q.y - y);
      if (d <= bd && onScreen(vp, q)) { bd = d; best = { p, kind }; }
    }
  }
  // 线：线段（两头都不在 moving 里），屏幕上的最近点
  /** 吸到的那条线段是哪一份的第几条（轴 = null）。 */
  let bestSeg: { k: number; s: number } | null = null;
  L.parts.forEach((lp, k) => {
    const S = lp.shape.segments, N = lp.near?.segments;
    for (let j = 0, m = N ? N.length : S.count; j < m; j++) {
      const s = N ? N[j] : j;
      const a = S.ends[2 * s], b = S.ends[2 * s + 1];
      if (S.soft?.[s] || mov[k][a] || mov[k][b]) continue;
      const qa = lp.screen(a), qb = lp.screen(b); if (!qa || !qb) continue;
      const ux = qb.x - qa.x, uy = qb.y - qa.y, L2 = ux * ux + uy * uy; if (L2 < 1e-9) continue;
      const u = Math.max(0, Math.min(1, ((x - qa.x) * ux + (y - qa.y) * uy) / L2)), d = hypot(qa.x + ux * u - x, qa.y + uy * u - y);
      if (d <= bd && onScreen(vp, { x: qa.x + ux * u, y: qa.y + uy * u })) { bd = d; bestSeg = { k, s }; const pa = lp.pt(a), pb = lp.pt(b); best = { p: add3(pa, scale3(sub3(pb, pa), u)), kind: "on-edge", ...(world.tier(lp.k) === 0 ? { on: { asset: lp.shape.asset, domain: "edge" as const, row: S.row[s], ...motionAt(lp.shape.motion.segments, s) } } : {}) }; }
    }
  });
  if (best && bestSeg) {
    // 线的圈不超过它挨着的面在屏幕上宽度的三分之一（2026-12-07 Claude Opus 5.5；同上面点压过线那一条的结构，UX 表第 99 件末尾记的「线压过面」）：
    //   光标射线打到的面把吸到的线当成自己的一条边（同一条线段，或者屏幕上同一处没焊在一起的另一条）、
    //   光标离这条线（屏幕上的直线）的距离不小于这张面垂直于这条线的宽度（屏幕上的面积 ÷ 这条线在屏幕上的长度）的三分之一 = 交回面。
    //   面在屏幕上宽过三个吸附圈时光标在吸附圈里就到不了三分之一，这一段不起作用；缩小了才生效。
    const h = faceHit();
    if (h && h.k >= 0) {
      const bs: { k: number; s: number } = bestSeg, sp = L.parts[bs.k], S0 = sp.shape.segments;
      const qa = sp.screen(S0.ends[2 * bs.s])!, qb = sp.screen(S0.ends[2 * bs.s + 1])!;
      const fp = L.parts[h.k], fs = fp.shape, FS = fs.segments, FN = fp.near?.segments;
      const sameEnds = (a: { x: number; y: number }, b: { x: number; y: number }) =>
        (hypot(a.x - qa.x, a.y - qa.y) <= SAME_PX && hypot(b.x - qb.x, b.y - qb.y) <= SAME_PX) || (hypot(a.x - qb.x, a.y - qb.y) <= SAME_PX && hypot(b.x - qa.x, b.y - qa.y) <= SAME_PX);
      let edgeOfFace = false;
      for (let j = 0, m = FN ? FN.length : FS.count; j < m && !edgeOfFace; j++) {
        const sg = FN ? FN[j] : j;
        let mine = false;
        for (let q = FS.faceStart[sg]; q < FS.faceStart[sg + 1]; q++) if (FS.face[q] === h.f) { mine = true; break; }
        if (!mine || FS.soft?.[sg]) continue;
        if (h.k === bs.k && sg === bs.s) { edgeOfFace = true; break; }
        const ra = fp.screen(FS.ends[2 * sg]), rb = fp.screen(FS.ends[2 * sg + 1]);
        if (ra && rb && sameEnds(ra, rb)) edgeOfFace = true;
      }
      const ux = qb.x - qa.x, uy = qb.y - qa.y, len = hypot(ux, uy);
      if (edgeOfFace && len > 1e-9) {
        // 面的宽度 = 屏幕上的面积 ÷ 这条线在屏幕上的长度（垂直于这条线的平均宽度；长方形 = 它的宽，三角形 = 高的一半）。
        //   不用「离这条线最远的点」：三角形三条边各吃掉自己那一侧高的三分之一，就只剩重心一个点归面。
        //   面积用环（一圈，带洞的面进洞出洞的两段抵消）在屏幕上的鞋带公式；环上有投不上的点 = 这一段不起作用。
        let area2 = 0, ok = true;
        forEachBoundaryLoop(fs.faces, h.f, (a, b) => {
          for (let q = a; q < b && ok; q++) {
            const r0 = fp.screen(fs.faces.loop[q]), r1 = fp.screen(fs.faces.loop[q + 1 < b ? q + 1 : a]);
            if (!r0 || !r1) ok = false; else area2 += r0.x * r1.y - r1.x * r0.y;
          }
        });
        const w = Math.abs(area2) / 2 / len, d = Math.abs((x - qa.x) * uy - (y - qa.y) * ux) / len;
        if (ok && d >= w / 3) return h.snap;
      }
    }
  }
  if (best) return best;
  const fh = faceHit(), ph = planeHit();
  return ph && (!fh || ph.t < fh.t) ? ph.snap : fh?.snap ?? null;
  /** 镜像面：光标射线打到哪一个镜像面最近、落点在这一层自己的几何的外框（世界坐标，两半都算）里。 */
  function planeHit(): { snap: FreeformSnap; t: number } | null {
    if (!planes?.length || held) return null;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const lp of L.parts) for (let i = 0; i < lp.shape.points.count; i++) { const q = lp.pt(i), v = [q.x, q.y, q.z]; for (let a = 0; a < 3; a++) { if (v[a] < lo[a]) lo[a] = v[a]; if (v[a] > hi[a]) hi[a] = v[a]; } }
    if (!(lo[0] <= hi[0])) return null;
    const ray = pf.ray(x, y, vp);
    let out: { snap: FreeformSnap; t: number } | null = null;
    for (const pl of planes) {
      const den = dot3(pl.normal, ray.dir);
      if (Math.abs(den) < 1e-12) continue;
      const t = dot3(pl.normal, sub3(pl.origin, ray.origin)) / den;
      if (!(t > 1e-9) || (out && t >= out.t)) continue;
      const p = add3(ray.origin, scale3(ray.dir, t)), v = [p.x, p.y, p.z], pad = 1e-9 * Math.max(1, ...hi.map((h, a) => h - lo[a]));
      if (v.some((c, a) => c < lo[a] - pad || c > hi[a] + pad)) continue;
      out = { snap: { p, kind: "on-mirror-plane" }, t };
    }
    return out;
  }
  /** 面：光标射线先碰到的三角形（三个角都不在 moving 里）；k = 哪一份、f = 那一份里的第几张面。只算一次。 */
  function faceHit(): { snap: FreeformSnap; k: number; f: number; t: number } | null {
    if (face !== undefined) return face;
    const ray = pf.ray(x, y, vp), o = ray.origin, dv = ray.dir;
    let bt = Infinity, bon: ElementRef | null = null, bk = -1, bf = -1;
    L.parts.forEach((lp, k) => {
      const T = lp.shape.tris, C = T.corners, N = lp.near?.tris;
      for (let j = 0, m = N ? N.length : T.count; j < m; j++) {
        const t = N ? N[j] : j;
        const A = C[3 * t], B = C[3 * t + 1], D = C[3 * t + 2];
        if (mov[k][A] || mov[k][B] || mov[k][D]) continue;
        const s = hitTri(o.x, o.y, o.z, dv.x, dv.y, dv.z, lp.wp, A, B, D);
        if (s > 1e-9 && s < bt) { bt = s; bk = k; bf = T.face[t]; bon = world.tier(lp.k) === 0 ? { asset: lp.shape.asset, domain: "face", row: lp.shape.faces.row[T.face[t]], ...motionAt(lp.shape.motion.faces, T.face[t]) } : null; }
      }
    });
    return face = Number.isFinite(bt) ? { snap: { p: add3(o, scale3(dv, bt)), kind: "on-face", ...(bon ? { on: bon } : {}) }, k: bk, f: bf, t: bt } : null;
  }
}
