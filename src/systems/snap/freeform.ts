// src/systems/snap/freeform.ts —— 自由建模的吸附（大刀第三十六刀）：光标吸附圈里最近的点（含原点）> 线（边上最近的点、三根轴）> 光标射线打到的面；点的圈不超过它连着的线在屏幕上长度的三分之一（2026-12-07）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
// 判断照老的 src/editor/tools/mesh-snap.ts meshSnapTarget（user 10-27「点（包括原点）-线（包括轴）-面」），读几何的那一半照新数据重写：
//   · 只看现在在的这一层自己的几何（层级档 0）；拿着部件挪的时候（held）= 不在拿着的部件下面的每一份（2026-12-06）；帧 = SnapWorld.frame（这一层的原点和三根轴）；
//   · moving 里的点、连着它们的线段、环上有它们的面都不算；
//   · 不判遮挡（老的也不判）；距离按屏幕（pf.project），帧没有 project（VR）= 点和线都不出，只剩面（老的也是：投不上就跳过）。
//   吸到点、边、面时交回吸到的是哪一个（on；UX 表第 6 件，2026-11-30：拾取高亮画它）；吸到的是别的部件里的（held 那一路）= 不交 on（ElementRef 只说哪份几何，说不出哪一份摆放）。
// 和硬表面那一套（align/）是两个系统（user 定），只共用「吸附对象」（shape.ts）。现算、不留。
import { type Pt3, add3, dot3, normalize3, scale3, sub3 } from "../../utilities/exact-math/vec3.ts";
import type { PointerFrame, Viewport } from "../pointer-frame/index.ts";
import type { ElementRef } from "../../derived-data/snap-target/index.ts";
import { liveOf } from "../../derived-data/snap-world/live.ts";
import type { SnapWorld } from "../../derived-data/snap-world/index.ts";
import type { SnapKind } from "./align/solve.ts";
import { hitTri } from "./align/occlusion.ts";
import type { ScreenIndex } from "../../derived-data/screen-index/index.ts";
import { hypot } from "../../utilities/exact-math/index.ts";

/** 吸到的一点：p = 世界坐标；kind = 吸到哪一类；on = 吸到的是这一层的哪个点 / 边 / 面（拾取高亮画它；原点、轴没有）。 */
/** 屏幕上两个点算同一处的距离（像素）。 */
const SAME_PX = 0.5;
export interface FreeformSnap { readonly p: Pt3; readonly kind: SnapKind; readonly on?: ElementRef }
export function freeformSnap(world: SnapWorld, pf: PointerFrame, vp: Viewport, x: number, y: number, radiusPx: number,
  moving: { has(point: ElementRef): boolean },
  /** 屏幕索引（src/systems/snap/cache.ts 给的）：点、线、三角形只看指针附近的格；不给 = 全扫。结果一样。 */
  index?: ScreenIndex | null,
  /** 拿着的部件（从根下来的路径；UX 表第 70 件 / 上岸表第 153 件，2026-12-06）：给了（可以是空的：复制时新的那几份还没有）= 吸附的世界里不在它们下面的每一份都参赛（别的部件、外面的、兄弟），拿着的那几份不吸自己；
   *  不给 = 只看现在在的这一层自己的几何（层级档 0）。 */
  held?: readonly (readonly string[])[]): FreeformSnap | null {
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
  /** 吸到的那个点是哪一份的第几个（原点 = null）。 */
  let bestPoint: { k: number; i: number } | null = null;
  // 点
  L.parts.forEach((lp, k) => {
    const N = lp.near?.points;
    for (let j = 0, m = N ? N.length : lp.shape.points.count; j < m; j++) {
      const i = N ? N[j] : j;
      if (mov[k][i]) continue;
      const q = lp.screen(i); if (!q) continue;
      const d = hypot(q.x - x, q.y - y);
      if (d <= bd) { bd = d; bestPoint = { k, i }; best = { p: lp.pt(i), kind: "endpoint", ...(world.tier(lp.k) === 0 ? { on: { asset: lp.shape.asset, domain: "point" as const, row: lp.shape.points.row[i] } } : {}) }; }
    }
  });
  const F = world.frame, qo = pf.project?.(F.origin, vp);   // 原点也是「点」
  if (qo) { const d = hypot(qo.x - x, qo.y - y); if (d <= bd) { bd = d; bestPoint = null; best = { p: F.origin, kind: "origin" }; } }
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
        if (mov[k][a] || mov[k][b]) continue;
        const qa = lp.screen(a), qb = lp.screen(b); if (!qa || !qb) continue;
        // 这条线的一头在屏幕上就是吸到的那个点（同一个点，或者同一处没焊在一起的另一个点）
        if (hypot(qa.x - qp.x, qa.y - qp.y) > SAME_PX && hypot(qb.x - qp.x, qb.y - qp.y) > SAME_PX) continue;
        const ux = qb.x - qa.x, uy = qb.y - qa.y, L2 = ux * ux + uy * uy; if (L2 < 1e-9) continue;
        const u = ((x - qa.x) * ux + (y - qa.y) * uy) / L2;
        if (u < 1 / 3 || u > 2 / 3) continue;
        const d = hypot(qa.x + ux * u - x, qa.y + uy * u - y);
        if (d <= md) { md = d; const pa = lp.pt(a), pb = lp.pt(b); mid = { p: add3(pa, scale3(sub3(pb, pa), u)), kind: "on-edge", ...(world.tier(lp.k) === 0 ? { on: { asset: lp.shape.asset, domain: "edge" as const, row: S.row[sg] } } : {}) }; }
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
      if (d <= bd) { bd = d; best = { p, kind }; }
    }
  }
  // 线：线段（两头都不在 moving 里），屏幕上的最近点
  L.parts.forEach((lp, k) => {
    const S = lp.shape.segments, N = lp.near?.segments;
    for (let j = 0, m = N ? N.length : S.count; j < m; j++) {
      const s = N ? N[j] : j;
      const a = S.ends[2 * s], b = S.ends[2 * s + 1];
      if (mov[k][a] || mov[k][b]) continue;
      const qa = lp.screen(a), qb = lp.screen(b); if (!qa || !qb) continue;
      const ux = qb.x - qa.x, uy = qb.y - qa.y, L2 = ux * ux + uy * uy; if (L2 < 1e-9) continue;
      const u = Math.max(0, Math.min(1, ((x - qa.x) * ux + (y - qa.y) * uy) / L2)), d = hypot(qa.x + ux * u - x, qa.y + uy * u - y);
      if (d <= bd) { bd = d; const pa = lp.pt(a), pb = lp.pt(b); best = { p: add3(pa, scale3(sub3(pb, pa), u)), kind: "on-edge", ...(world.tier(lp.k) === 0 ? { on: { asset: lp.shape.asset, domain: "edge" as const, row: S.row[s] } } : {}) }; }
    }
  });
  if (best) return best;
  // 面：光标射线先碰到的三角形（三个角都不在 moving 里）
  const ray = pf.ray(x, y, vp), o = ray.origin, dv = ray.dir;
  let bt = Infinity, bon: ElementRef | null = null;
  L.parts.forEach((lp, k) => {
    const T = lp.shape.tris, C = T.corners, N = lp.near?.tris;
    for (let j = 0, m = N ? N.length : T.count; j < m; j++) {
      const t = N ? N[j] : j;
      const A = C[3 * t], B = C[3 * t + 1], D = C[3 * t + 2];
      if (mov[k][A] || mov[k][B] || mov[k][D]) continue;
      const s = hitTri(o.x, o.y, o.z, dv.x, dv.y, dv.z, lp.wp, A, B, D);
      if (s > 1e-9 && s < bt) { bt = s; bon = world.tier(lp.k) === 0 ? { asset: lp.shape.asset, domain: "face", row: lp.shape.faces.row[T.face[t]] } : null; }
    }
  });
  return Number.isFinite(bt) ? { p: add3(o, scale3(dv, bt)), kind: "on-face", ...(bon ? { on: bon } : {}) } : null;
}
