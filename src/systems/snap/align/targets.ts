// src/systems/snap/align/targets.ts —— 硬表面对齐的目标表：把吸附对象 + 工具情境排成一串约束（大刀第三十六刀）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
// 照老的 src/editor/solver.ts buildConstraints 重写（读几何的那一半）：出哪些目标、秩、ε、标签、层级档、出的先后都照老的；
//   约束的样子（Constraint / RANK / ε）住 solve.ts，一个字没改。
// 只在光标附近长（老的「局部性」#14：候选只从指针 radiusPx 以内长出来，求解按屏距 ≤ ε 取，radius ≥ 最大 ε 就是无损的）；
//   遮挡不在这里做（老的也是：给了光标就交给 solvePoint 懒判）。
// 现算、不留：每次问从 Live（这一次问的世界坐标）现排，不留任何东西到下一次问。
//
// ---- 没出的目标（位置留着；等的数据）----
//   · 参考点 / 参考线（老的 guides：秩 guidePoint 75 / guide 60）：等「参考几何」回到新的数据里（老的住每个池的 guides 表）。
//   · 参考圆 / 参考球（老的圆规 / 球规，guide-curves.ts）：同上，等参考几何里的圆和球。
//   · 格点（老的 grid：秩 20，snapPoint 里沿线的绝对格点 / 整格增量、自由落点的整角整格）：等网格的设置（格距、细分、开关、帧）回到新的数据里。
//   · 圆心（老的 centers：圆 / 弧曲线实体记着的圆心，秩同中点）：等曲线（圆 / 弧的参数）进新的几何。
//   · 洞（面里的内环）：新的几何里还没有，面只有一个环。
import { type Pt3, add3, cross3, dist3, dot3, planeBasis, ptKey3, rayPlane, scale3, sub3 } from "../../../utilities/exact-math/vec3.ts";
import type { PointerFrame, Viewport } from "../../pointer-frame/index.ts";
import type { Live, LivePart } from "../../../derived-data/snap-world/live.ts";
import { type AxName, type Constraint, type ToolTarget, RANK, carrierIntersect, lineFaceIntervals } from "./solve.ts";
import { intersect1D } from "./solve.ts";
import type { HandView, Own } from "./occlusion.ts";
import { faceDistance, inFace, trisOf } from "./faces.ts";
import { lineTriangleIntervals, type LineInterval } from "../../../utilities/geometry/index.ts";
import { hypot } from "../../../utilities/exact-math/index.ts";

export interface TargetQuery {
  readonly L: Live;
  readonly pf: PointerFrame;
  readonly vp: Viewport;
  readonly x: number;
  readonly y: number;
  readonly radiusPx: number;
  readonly eps: { point: number; edge: number; line: number };
  readonly plane: { readonly n: Pt3; readonly d: number };
  readonly basis?: { u: Pt3; v: Pt3 } | null;
  readonly anchor?: Pt3 | null;
  readonly alignSources?: readonly Pt3[] | null;
  readonly chargedEdges?: readonly { a: Pt3; b: Pt3 }[] | null;
  readonly toolTargets?: readonly ToolTarget[] | null;
  readonly xrayPoints?: readonly Pt3[] | null;
  readonly lines?: boolean;
  readonly hand: HandView;
  /** 候选的点 / 线起点 → 自己挨着的面（填进来给遮挡用）。 */
  readonly own: WeakMap<object, Own>;
}

/** 一条边链：两头（下标）+ 链里的线段（下标）。手里的点只把旧边切开时两侧并成一条（老的 2026-09-06 侧面拖矩形案）。 */
interface Chain { readonly lp: LivePart; readonly a: number; readonly b: number; readonly segs: readonly number[] }

/** 每份摆放的边链：手是空的 = 一条线段一条链；手里有点 = 照老的 edgeTargets 并链（并查集：手里的点上两条反向共线的线段并成一条），链的一头在手里 = 整链退赛。 */
function chainsOf(lp: LivePart, hand: HandView): Chain[] {
  const S = lp.shape.segments, E = S.ends, out: Chain[] = [], N = lp.near?.segments;
  if (hand.empty) {
    // 有屏幕索引 = 只看指针附近的线段（一条线段一条链；离得远的反正过不了 nearSeg）
    for (let j = 0, m = N ? N.length : S.count; j < m; j++) { const s = N ? N[j] : j; if (S.soft?.[s]) continue; out.push({ lp, a: E[2 * s], b: E[2 * s + 1], segs: [s] }); }
    return out;
  }
  const par = new Int32Array(S.count);
  for (let s = 0; s < S.count; s++) par[s] = s;
  const find = (s: number): number => { while (par[s] !== s) { par[s] = par[par[s]]; s = par[s]; } return s; };
  const inc = new Map<number, number[]>();
  for (let s = 0; s < S.count; s++) for (const v of [E[2 * s], E[2 * s + 1]]) {
    if (S.soft?.[s] || !hand.point(lp, v)) continue;
    const l = inc.get(v); if (l) l.push(s); else inc.set(v, [s]);
  }
  for (const [v, ss] of inc) {
    const pv = lp.pt(v);
    const dirs = ss.map((s) => { const o = lp.pt(E[2 * s] === v ? E[2 * s + 1] : E[2 * s]); const l = dist3(o, pv); return l > 0 ? scale3(sub3(o, pv), 1 / l) : null; });
    const used = new Set<number>();
    for (let i = 0; i < ss.length; i++) {
      if (used.has(i) || !dirs[i]) continue;
      for (let j = i + 1; j < ss.length; j++) {
        if (used.has(j) || !dirs[j]) continue;
        if (dot3(dirs[i]!, dirs[j]!) < -(1 - 1e-9)) { par[find(ss[i])] = find(ss[j]); used.add(i); used.add(j); break; }
      }
    }
  }
  const comp = new Map<number, number[]>();
  for (let s = 0; s < S.count; s++) { if (S.soft?.[s]) continue; const r = find(s); const l = comp.get(r); if (l) l.push(s); else comp.set(r, [s]); }
  for (const ss of comp.values()) {
    const cnt = new Map<number, number>();
    for (const s of ss) for (const v of [E[2 * s], E[2 * s + 1]]) cnt.set(v, (cnt.get(v) ?? 0) + 1);
    const ends = [...cnt].filter(([, c]) => c === 1).map(([v]) => v);
    if (ends.length !== 2) continue;                                   // 退化（不应发生）
    if (hand.point(lp, ends[0]) || hand.point(lp, ends[1])) continue;  // 手势边：整链退赛
    out.push({ lp, a: ends[0], b: ends[1], segs: ss });
  }
  if (!N) return out;
  // 有屏幕索引：链里至少有一条线段在指针附近才留（链是首尾相接、共线的几段：整条离光标 ≤ R ⇒ 最近的那一点落在某一段上）
  const near = new Uint8Array(S.count);
  for (const s of N) near[s] = 1;
  return out.filter((c) => c.segs.some((s) => near[s]));
}

/** 一条线段自己的面（吸附对象里现成的那张表）。 */
function facesOfSeg(lp: LivePart, s: number, into: Set<number>): void {
  const S = lp.shape.segments;
  for (let i = S.faceStart[s]; i < S.faceStart[s + 1]; i++) into.add(S.face[i]);
}
function ownOfChain(c: Chain): Own {
  const faces = new Set<number>();
  for (const s of c.segs) facesOfSeg(c.lp, s, faces);
  return { lp: c.lp, faces };
}

export function buildTargets(q: TargetQuery): Constraint[] {
  const out: Constraint[] = [];
  const { L, pf, vp, hand } = q, E = q.eps, F = L.world.frame, O = F.origin, R = q.radiusPx;
  const nearPt = (p: Pt3): boolean => pf.distTo(q.x, q.y, p, vp) <= R;
  const nearSeg = (a: Pt3, b: Pt3, infinite = false): boolean => pf.distToSeg(q.x, q.y, a, b, vp, infinite).d <= R;
  const own = (p: object, o: Own): void => { q.own.set(p, o); };
  // 点（端点）：每份摆放的每个点，手里的不进
  for (const lp of L.parts) {
    const tier = L.world.tier(lp.k), PF = lp.shape.points, N = lp.near?.points;
    for (let j = 0, m = N ? N.length : lp.shape.points.count; j < m; j++) {
      const i = N ? N[j] : j;
      if (PF.snapExcluded?.[i] || hand.point(lp, i)) continue;
      const s = lp.screen(i);
      if (s ? hypot(s.x - q.x, s.y - q.y) > R : !nearPt(lp.pt(i))) continue;
      const p = lp.pt(i);
      own(p, { lp, faces: new Set(PF.face.subarray(PF.faceStart[i], PF.faceStart[i + 1])) });
      out.push({ locus: { dim: 0, p }, rank: RANK.endpoint, eps: E.point, tag: { kind: "endpoint" }, tier });
    }
  }
  if (nearPt(O)) out.push({ locus: { dim: 0, p: O }, rank: RANK.origin, eps: E.point, tag: { kind: "origin" } });
  // 边链（离光标远的不进）→ 中点 + 边上
  const segs: { a: Pt3; b: Pt3; tier: 0 | 1 | 2; own: Own | null; c: Chain }[] = [];
  for (const lp of L.parts) for (const c of chainsOf(lp, hand)) {
    const a = lp.pt(c.a), b = lp.pt(c.b);
    if (nearSeg(a, b)) segs.push({ a, b, tier: L.world.tier(lp.k), own: null, c });
  }
  for (const s of segs) {
    const { a, b, tier } = s, len = dist3(a, b);
    if (len <= 0) continue;
    const o = (s.own = ownOfChain(s.c));
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 };
    own(mid, o); own(a, o);
    out.push({ locus: { dim: 0, p: mid }, rank: RANK.midpoint, eps: E.point, tag: { kind: "midpoint" }, tier });
    out.push({ locus: { dim: 1, a, dir: scale3(sub3(b, a), 1 / len), len }, rank: RANK.edge, eps: E.edge, tag: { kind: "edge" }, tier });
  }
  // 轴对齐 1-D：源 = anchor（axis）+ 原点（align）+ 充能点（align）；方向 = 帧的三轴 ∪ 不和轴平行的画面基（老的规矩照旧）
  const dirs: { axis: AxName; dir: Pt3 }[] = [{ axis: "x", dir: F.x }, { axis: "y", dir: F.y }, { axis: "z", dir: F.z }];
  if (q.basis) {
    const axisAligned = (d: Pt3): boolean => Math.abs(dot3(d, F.x)) > 0.999 || Math.abs(dot3(d, F.y)) > 0.999 || Math.abs(dot3(d, F.z)) > 0.999;
    if (!axisAligned(q.basis.u)) dirs.push({ axis: "u", dir: q.basis.u });
    if (!axisAligned(q.basis.v)) dirs.push({ axis: "v", dir: q.basis.v });
  }
  const seen = new Set<string>();
  const addLines = (src: Pt3, kind: "axis" | "align"): void => {
    const key = ptKey3(src);
    if (seen.has(key)) return;
    seen.add(key);
    for (const { axis, dir } of dirs) out.push({ locus: { dim: 1, a: src, dir }, rank: RANK.axisLine, eps: E.line, tag: { kind, src, axis } });
  };
  if (q.lines !== false) {
    if (q.anchor) addLines(q.anchor, "axis");
    addLines(O, "align");
    for (const src of q.alignSources ?? []) addLines(src, "align");
    // 坐标轴 × 面（只平的面；手里的面在手透明时不算）/ 坐标轴 × 边
    const AX: { axis: "x" | "y" | "z"; dir: Pt3 }[] = [{ axis: "x", dir: F.x }, { axis: "y", dir: F.y }, { axis: "z", dir: F.z }];
    for (const lp of L.parts) {
      const Fc = lp.shape.faces, N = lp.near?.faces;
      for (let j = 0, m = N ? N.length : Fc.count; j < m; j++) {
        const f = N ? N[j] : j;
        if (!Fc.planar[f] || (!hand.opaque && hand.face(lp, f))) continue;
        const pl = lp.plane(f);
        for (const { axis, dir } of AX) {
          const den = dot3(pl.n, dir);
          if (Math.abs(den) < 1e-9) continue;
          const p = add3(O, scale3(dir, (pl.d - dot3(pl.n, O)) / den));
          if (!nearPt(p) || !inFace(lp, f, p)) continue;
          own(p, { lp, faces: new Set([f]) });
          out.push({ locus: { dim: 0, p }, rank: RANK.intersection, eps: E.point, tag: { kind: "axisCross", axis, label: `${axis.toUpperCase()} 轴 × 面` }, tier: L.world.tier(lp.k) });
        }
      }
    }
    for (const s of segs) {
      const { a, b } = s, len = dist3(a, b);
      if (len <= 0) continue;
      for (const { axis, dir } of AX) {
        const p = intersect1D({ a: O, dir }, { a, dir: scale3(sub3(b, a), 1 / len), len });
        if (!p || !nearPt(p)) continue;
        if (s.own) own(p, s.own);
        out.push({ locus: { dim: 0, p }, rank: RANK.intersection, eps: E.point, tag: { kind: "axisCross", axis, label: `${axis.toUpperCase()} 轴 × 边` }, tier: s.tier });
      }
    }
  }
  // 〔参考点 / 参考线：没出，见文件头〕
  // 〔圆心：没出，见文件头〕
  // 透视点（选中的组 / 部件的轴原点）：不判遮挡
  for (const p of q.xrayPoints ?? []) { if (!nearPt(p)) continue; out.push({ locus: { dim: 0, p }, rank: RANK.poolOrigin, eps: E.point, tag: { kind: "poolOrigin" }, xray: true }); }
  // 工具自带目标：按工具给的秩 / 轨迹原样登记
  for (const t of q.toolTargets ?? []) {
    if (t.locus.dim === 0 && !nearPt(t.locus.p)) continue;
    out.push({ locus: t.locus, rank: t.rank, eps: t.eps === "point" || t.locus.dim === 0 ? E.point : E.line, tag: { kind: "tool", label: t.label, ...(t.src ? { src: t.src } : {}) } });
  }
  // 〔格点：没出，见文件头〕
  // 延长线：只有充能过的边出——它的无限载线、它和附近边链的交点、两条充能载线的交点
  {
    const CE = (q.chargedEdges ?? []).map(({ a, b }) => { const l = dist3(a, b); return l > 0 ? { a, b, dir: scale3(sub3(b, a), 1 / l) } : null; }).filter((x) => x !== null);
    for (const ce of CE) {
      if (nearSeg(ce.a, ce.b, true)) out.push({ locus: { dim: 1, a: ce.a, dir: ce.dir }, rank: RANK.axisLine, eps: E.line, tag: { kind: "edgeExt", src: ce.a } });
      for (const s of segs) {
        const { a, b } = s, l = dist3(a, b);
        if (l <= 0) continue;
        const p = intersect1D({ a: ce.a, dir: ce.dir }, { a, dir: scale3(sub3(b, a), 1 / l), len: l });
        if (!p || !nearPt(p)) continue;
        if ([ce.a, ce.b, a, b].some((x) => dist3(p, x) <= 1e-6)) continue;
        if (s.own) own(p, s.own);
        out.push({ locus: { dim: 0, p }, rank: RANK.intersection, eps: E.point, tag: { kind: "intersection" }, tier: s.tier });
      }
    }
    for (let i = 0; i < CE.length; i++) for (let j = i + 1; j < CE.length; j++) {
      const p = carrierIntersect(CE[i]!, CE[j]!);
      if (!p || !nearPt(p)) continue;
      if ([CE[i]!.a, CE[i]!.b, CE[j]!.a, CE[j]!.b].some((x) => dist3(p, x) <= 1e-6)) continue;
      out.push({ locus: { dim: 0, p }, rank: RANK.intersection, eps: E.point, tag: { kind: "intersection" } });
    }
  }
  // 〔参考圆 / 参考球：没出，见文件头〕
  // 面 × 面交线：两张面都在光标附近、都平、都不在手里；交线裁到两张面里
  {
    const ray = pf.ray(q.x, q.y, vp);
    const near: FaceOccurrence[] = [];
    for (const lp of L.parts) {
      const Fc = lp.shape.faces, N = lp.near?.faces;
      for (let j = 0, m = N ? N.length : Fc.count; j < m; j++) {
        const f = N ? N[j] : j;
        if (!Fc.planar[f] || hand.face(lp, f)) continue;
        if (!faceNearCursor(q, lp, f)) continue;
        if (faceDistance(lp, f, pf, vp, q.x, q.y) <= R) { near.push({ lp, f }); continue; }
        const pl = lp.plane(f), hit = rayPlane(ray.origin, ray.dir, pl.n, pl.d);
        if (hit && inFace(lp, f, hit)) near.push({ lp, f });
      }
    }
    for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) {
      for (const seg of faceCross(near[i], near[j])) out.push({ locus: { dim: 1, a: seg.a, dir: seg.dir, len: seg.len }, rank: RANK.cross, eps: E.line, tag: { kind: "cross" } });
    }
  }
  out.push({ locus: { dim: 2, plane: q.plane }, rank: RANK.plane, eps: Infinity, tag: { kind: "plane" } });
  return out;
}

/** 一张面在不在光标附近的粗筛：屏幕上的包围框离光标在 radiusPx 之内（有一个角投不上 = 算附近）；帧没有 project = 都算。 */
function faceNearCursor(q: TargetQuery, lp: LivePart, f: number): boolean {
  if (!q.L.projected) return true;
  const Fc = lp.shape.faces, R = q.radiusPx;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let j = Fc.loopStart[f]; j < Fc.loopStart[f + 1]; j++) {
    const s = lp.screen(Fc.loop[j]);
    if (!s || (lp.shape.planarBrep && !lp.exact(Fc.loop[j]))) return true;
    if (s.x < x0) x0 = s.x; if (s.x > x1) x1 = s.x; if (s.y < y0) y0 = s.y; if (s.y > y1) y1 = s.y;
  }
  return !(x0 - R > q.x || x1 + R < q.x || y0 - R > q.y || y1 + R < q.y);
}

interface FaceOccurrence { readonly lp: LivePart; readonly f: number }

function coveredIntervals(A: FaceOccurrence, p0: Pt3, dir: Pt3): LineInterval[] {
  const { lp, f } = A, basis = planeBasis(lp.plane(f)), [lo, hi] = trisOf(lp, f), C = lp.shape.tris.corners;
  const to2 = (i: number) => {
    const p = sub3(lp.pt(i), p0);
    return { x: dot3(p, basis.u), y: dot3(p, basis.v) };
  };
  function* triangles(): Generator<readonly [ReturnType<typeof to2>, ReturnType<typeof to2>, ReturnType<typeof to2>]> {
    for (let t = lo; t < hi; t++) yield [to2(C[3 * t]), to2(C[3 * t + 1]), to2(C[3 * t + 2])];
  }
  // 世界平移后，相减前的坐标已各自舍入一次。只容纳这一级误差。
  const noise = Math.max(1e-12, 2 * Number.EPSILON * Math.max(Math.abs(p0.x), Math.abs(p0.y), Math.abs(p0.z)));
  return lineTriangleIntervals({ x: dot3(dir, basis.u), y: dot3(dir, basis.v) }, triangles(), noise);
}

/** 同一次摆放上，两个面的共用软边不能以交线的身份重新参赛。 */
function sharedSoftIntervals(A: FaceOccurrence, B: FaceOccurrence, p0: Pt3, dir: Pt3): LineInterval[] {
  if (A.lp !== B.lp) return [];
  const soft = A.lp.shape.softBoundaries;
  if (!soft) return [];
  const out: LineInterval[] = [], tol = A.lp.shape.coplanarTol;
  for (let s = 0; s < soft.ends.length / 2; s++) {
    const faces = soft.face.subarray(soft.faceStart[s], soft.faceStart[s + 1]);
    if (!faces.includes(A.f) || !faces.includes(B.f)) continue;
    const a = sub3(A.lp.pt(soft.ends[2 * s]), p0), b = sub3(A.lp.pt(soft.ends[2 * s + 1]), p0);
    if (dist3(cross3(a, dir), { x: 0, y: 0, z: 0 }) > tol || dist3(cross3(b, dir), { x: 0, y: 0, z: 0 }) > tol) continue;
    const t = dot3(a, dir), u = dot3(b, dir);
    out.push([Math.min(t, u), Math.max(t, u)]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}

function meshIntervals(A: FaceOccurrence, p0: Pt3, dir: Pt3): LineInterval[] {
  const { lp, f } = A, b = planeBasis(lp.plane(f)), F = lp.shape.faces, ring = [];
  const to2 = (p: Pt3) => ({ x: dot3(p, b.u), y: dot3(p, b.v) });
  for (let j = F.loopStart[f]; j < F.loopStart[f + 1]; j++) ring.push(to2(lp.pt(F.loop[j])));
  return lineFaceIntervals(to2(p0), to2(dir), [ring]);
}

/** 两张面的平面相交的直线，裁到各自覆盖的区间。 */
function faceCross(A: FaceOccurrence, B: FaceOccurrence): { a: Pt3; dir: Pt3; len: number }[] {
  const r1 = A.lp.plane(A.f), r2 = B.lp.plane(B.f);
  const n3 = cross3(r1.n, r2.n), nn = dot3(n3, n3);
  if (nn < 1e-12) return [];   // 平行 / 共面
  const brep = A.lp.shape.planarBrep || B.lp.shape.planarBrep;
  const F = A.lp.shape.faces, origin = brep ? A.lp.pt(F.loop[F.loopStart[A.f]]) : { x: 0, y: 0, z: 0 };
  const a = r1.point ? dot3(r1.n, sub3(r1.point, origin)) : r1.d - dot3(r1.n, origin);
  const b = r2.point ? dot3(r2.n, sub3(r2.point, origin)) : r2.d - dot3(r2.n, origin);
  const p0 = add3(origin, scale3(add3(scale3(cross3(r2.n, n3), a), scale3(cross3(n3, r1.n), b)), 1 / nn));
  const dir = scale3(n3, 1 / Math.sqrt(nn)), intervals = brep ? coveredIntervals : meshIntervals;
  const iv1 = intervals(A, p0, dir), iv2 = intervals(B, p0, dir), hidden = sharedSoftIntervals(A, B, p0, dir);
  const segs: { a: Pt3; dir: Pt3; len: number }[] = [];
  const append = (lo: number, hi: number): void => {
    if (hi - lo >= 1e-9) segs.push({ a: add3(p0, scale3(dir, lo)), dir, len: hi - lo });
  };
  for (let i = 0, j = 0; i < iv1.length && j < iv2.length; ) {
    const [a1, b1] = iv1[i], [a2, b2] = iv2[j], hi = Math.min(b1, b2);
    let lo = Math.max(a1, a2);
    for (const [s, e] of hidden) {
      if (s >= hi) break;
      if (e <= lo) continue;
      append(lo, s);
      lo = e;
    }
    append(lo, hi);
    if (b1 <= b2) i++;
    if (b2 <= b1) j++;
  }
  return segs;
}
