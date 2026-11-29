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
import { type Pt3, add3, cross3, dist3, dot3, planeBasis, ptKey3, scale3, sub3 } from "../../../utilities/exact-math/vec3.ts";
import { rayPlane } from "../../../view/camera.ts";
import type { PointerFrame, Viewport } from "../../../view/pointer-frame.ts";
import type { Live, LivePart } from "../../../derived-data/snap-world/live.ts";
import { type AxName, type Constraint, type ToolTarget, RANK, carrierIntersect, lineFaceIntervals } from "./solve.ts";
import { intersect1D } from "./solve.ts";
import type { HandView, Own } from "./occlusion.ts";
import { inFace } from "./faces.ts";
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
  /** 点挨着哪几张面（occlusion.ts adjacencyOf）。 */
  readonly adj: (lp: LivePart) => { facesOfPoint(i: number): Int32Array };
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
    for (let j = 0, m = N ? N.length : S.count; j < m; j++) { const s = N ? N[j] : j; out.push({ lp, a: E[2 * s], b: E[2 * s + 1], segs: [s] }); }
    return out;
  }
  const par = new Int32Array(S.count);
  for (let s = 0; s < S.count; s++) par[s] = s;
  const find = (s: number): number => { while (par[s] !== s) { par[s] = par[par[s]]; s = par[s]; } return s; };
  const inc = new Map<number, number[]>();
  for (let s = 0; s < S.count; s++) for (const v of [E[2 * s], E[2 * s + 1]]) {
    if (!hand.point(lp, v)) continue;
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
  for (let s = 0; s < S.count; s++) { const r = find(s); const l = comp.get(r); if (l) l.push(s); else comp.set(r, [s]); }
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

/** 一条线段挨着的面（两头都在环上、而且在环上挨着）。 */
function facesOfSeg(q: TargetQuery, lp: LivePart, s: number, into: Set<number>): void {
  const E = lp.shape.segments.ends, a = E[2 * s], b = E[2 * s + 1], F = lp.shape.faces, A = q.adj(lp);
  for (const f of A.facesOfPoint(a)) {
    const lo = F.loopStart[f], hi = F.loopStart[f + 1], m = hi - lo;
    for (let j = 0; j < m; j++) {
      const u = F.loop[lo + j], v = F.loop[lo + ((j + 1) % m)];
      if ((u === a && v === b) || (u === b && v === a)) { into.add(f); break; }
    }
  }
}
function ownOfChain(q: TargetQuery, c: Chain): Own {
  const faces = new Set<number>();
  for (const s of c.segs) facesOfSeg(q, c.lp, s, faces);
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
    const tier = L.world.tier(lp.k), A = q.adj(lp), N = lp.near?.points;
    for (let j = 0, m = N ? N.length : lp.shape.points.count; j < m; j++) {
      const i = N ? N[j] : j;
      if (hand.point(lp, i)) continue;
      const s = lp.screen(i);
      if (s ? hypot(s.x - q.x, s.y - q.y) > R : !nearPt(lp.pt(i))) continue;
      const p = lp.pt(i);
      own(p, { lp, faces: new Set(A.facesOfPoint(i)) });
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
    const o = (s.own = ownOfChain(q, s.c));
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
    const near: { lp: LivePart; f: number; ring: Pt3[] }[] = [];
    for (const lp of L.parts) {
      const Fc = lp.shape.faces, N = lp.near?.faces;
      for (let j = 0, m = N ? N.length : Fc.count; j < m; j++) {
        const f = N ? N[j] : j;
        if (!Fc.planar[f] || hand.face(lp, f)) continue;
        if (!faceNearCursor(q, lp, f)) continue;
        const ring: Pt3[] = [];
        for (let j = Fc.loopStart[f]; j < Fc.loopStart[f + 1]; j++) ring.push(lp.pt(Fc.loop[j]));
        if (pf.distToRing(q.x, q.y, ring, vp) <= R) { near.push({ lp, f, ring }); continue; }
        const pl = lp.plane(f), hit = rayPlane(ray.origin, ray.dir, pl.n, pl.d);
        if (hit && inFace(lp, f, hit)) near.push({ lp, f, ring });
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
    if (!s) return true;
    if (s.x < x0) x0 = s.x; if (s.x > x1) x1 = s.x; if (s.y < y0) y0 = s.y; if (s.y > y1) y1 = s.y;
  }
  return !(x0 - R > q.x || x1 + R < q.x || y0 - R > q.y || y1 + R < q.y);
}

/** 面 × 面交线段：两张面的平面相交的直线，裁到两张面里（老的 faceCrossSegments：投到各自的基上，用 lineFaceIntervals 取区间再取交）。 */
function faceCross(A: { lp: LivePart; f: number; ring: Pt3[] }, B: { lp: LivePart; f: number; ring: Pt3[] }): { a: Pt3; dir: Pt3; len: number }[] {
  const r1 = A.lp.plane(A.f), r2 = B.lp.plane(B.f);
  const n3 = cross3(r1.n, r2.n), nn = dot3(n3, n3);
  if (nn < 1e-12) return [];   // 平行 / 共面
  const p0 = scale3(add3(scale3(cross3(r2.n, n3), r1.d), scale3(cross3(n3, r1.n), r2.d)), 1 / nn);
  const dir = scale3(n3, 1 / Math.sqrt(nn));
  const iv = (pl: { n: Pt3; d: number }, ring: Pt3[]): [number, number][] => {
    const b = planeBasis(pl), to2 = (p: Pt3) => ({ x: dot3(p, b.u), y: dot3(p, b.v) });
    return lineFaceIntervals(to2(p0), { x: dot3(dir, b.u), y: dot3(dir, b.v) }, [ring.map(to2)]);
  };
  const iv1 = iv(r1, A.ring), iv2 = iv(r2, B.ring), segs: { a: Pt3; dir: Pt3; len: number }[] = [];
  for (const [a1, b1] of iv1) for (const [a2, b2] of iv2) {
    const lo = Math.max(a1, a2), hi = Math.min(b1, b2);
    if (hi - lo < 1e-9) continue;
    segs.push({ a: { x: p0.x + dir.x * lo, y: p0.y + dir.y * lo, z: p0.z + dir.z * lo }, dir, len: hi - lo });
  }
  return segs;
}
