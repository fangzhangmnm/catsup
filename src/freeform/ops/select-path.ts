// src/freeform/ops/select-path.ts —— 最短路径（Blender 的 Pick Shortest Path，Ctrl+点）和填满两头之间的区域（Fill Region，Ctrl+Shift+点）。只读网格，交回路径，不写。
// created 2026-11-30 by Claude Opus 5.5（user 11-30：「catsup 开一个worktree把欠的做了，只要做命令」）。
// 照 Blender 4.5.0（源码在 ~/jupyter/third-party/blender-source/select-path-similar/）：
//   bmesh_path.cc 的 BM_mesh_calc_path_vert / _edge / _face（Dijkstra，代价 = 走过的长度、拐弯加一点），
//   bmesh_path_region.cc 的 BM_mesh_calc_path_region_*（从两头各往外数层，两边层数加起来最小的那一圈；USE_EDGE_CHAIN 开着）。
// 和 Blender 不一样的地方：
//   · 没有「藏起来」，Blender 的 filter_fn 只挡藏着的，这里谁都能走。
//   · 同样代价的几条路选哪条看堆里的先后：这里的堆同代价按放进去的先后出，Blender 的 BLI_heapsimple 不保证，所以平局时可能挑了另一条一样短的。
//   · 边隔着面走时（faceStep）Blender 的 edgetag_cut_cost_face 把边的中点写成了 mid(v1, v1)（就是 v1），照抄。
//   · 两条线平行时 Blender 的 isect_line_line_v3 不写交点（读到的是没初始化的数）；这里退到边的中点。
import type { MeshView } from "../kernel/edit-mesh.ts";
import { hypot } from "../../utilities/exact-math/index.ts";
import { edgeLoops } from "./select-misc.ts";

type V3 = readonly [number, number, number];
const sub = (a: V3, b: V3): [number, number, number] => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: V3) => hypot(a[0], a[1], a[2]);
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dist = (a: V3, b: V3) => len(sub(a, b));

export interface PathParams { readonly faceStep: boolean; readonly topologyDistance: boolean }

/** step_cost_3_v3_ex：两段的长度和（skip 的那段不算），拐得越急越贵。 */
function stepCost(v1: V3, v2: V3, v3: V3, skip12 = false, skip23 = false): number {
  const d1 = sub(v2, v1), d2 = sub(v3, v2), c12 = len(d1), c23 = len(d2);
  const n1 = c12 > 0 ? d1.map((x) => x / c12) as unknown as V3 : [0, 0, 0] as V3, n2 = c23 > 0 ? d2.map((x) => x / c23) as unknown as V3 : [0, 0, 0] as V3;
  const cost = (skip12 ? 0 : c12) + (skip23 ? 0 : c23);
  return cost * (1 + 0.5 * (2 - Math.sqrt(Math.abs(dot(n1, n2)))));
}
/** BM_face_calc_center_median_weighted：每个角按两边的边长加权的平均。 */
function faceCenterWeighted(m: MeshView, f: number): V3 {
  const r = m.ringPoints(f).map((p) => m.pointAt(p)), n = r.length, c = [0, 0, 0];
  let tot = 0;
  for (let i = 0; i < n; i++) {
    const prev = r[(i + n - 1) % n], cur = r[i], next = r[(i + 1) % n], w = dist(cur, prev) + dist(cur, next);
    c[0] += cur[0] * w; c[1] += cur[1] * w; c[2] += cur[2] * w; tot += w;
  }
  return tot !== 0 ? [c[0] / tot, c[1] / tot, c[2] / tot] : [c[0], c[1], c[2]];
}

/** 最小堆（同代价先进先出）。 */
class Heap {
  #a: { k: number; s: number; v: number }[] = [];
  #seq = 0;
  get size() { return this.#a.length; }
  push(k: number, v: number) {
    const a = this.#a; a.push({ k, s: this.#seq++, v });
    let i = a.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (this.#lt(a[i], a[p])) { [a[i], a[p]] = [a[p], a[i]]; i = p; } else break; }
  }
  pop(): number {
    const a = this.#a, top = a[0], last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) { const l = 2 * i + 1, r = l + 1; let s = i; if (l < a.length && this.#lt(a[l], a[s])) s = l; if (r < a.length && this.#lt(a[r], a[s])) s = r; if (s === i) break; [a[i], a[s]] = [a[s], a[i]]; i = s; }
    }
    return top.v;
  }
  #lt(x: { k: number; s: number }, y: { k: number; s: number }) { return x.k < y.k || (x.k === y.k && x.s < y.s); }
}

/** 通用的 Dijkstra：从 src 走到 dst，adjacent(a, relax) 对 a 的每个邻居叫 relax(b, 这一步的代价)。走不到 = null。交回从 src 到 dst 的一串。 */
function dijkstra(src: number, dst: number, adjacent: (a: number, relax: (b: number, cut: number) => void, visited: Set<number>, prev: Map<number, number>) => void,
  onVisit?: (a: number) => void): number[] | null {
  const cost = new Map<number, number>([[src, 0]]), prev = new Map<number, number>(), visited = new Set<number>(), heap = new Heap();
  heap.push(0, src);
  let x = -1;
  while (heap.size) {
    x = heap.pop();
    if (x === dst) break;
    if (visited.has(x)) continue;
    visited.add(x);
    onVisit?.(x);
    const ca = cost.get(x)!;
    adjacent(x, (b, cut) => {
      if (visited.has(b)) return;
      const nc = ca + cut;
      if ((cost.get(b) ?? Infinity) > nc) { cost.set(b, nc); prev.set(b, x); heap.push(nc, b); }
    }, visited, prev);
  }
  if (x !== dst) return null;
  const path = [x];
  while (prev.has(x)) { x = prev.get(x)!; path.unshift(x); }
  return path;
}

/** BM_mesh_calc_path_vert：顺着边走；faceStep = 还能隔着四边以上的面走到不挨着的角。 */
export function pathPoints(m: MeshView, src: number, dst: number, p: PathParams): number[] | null {
  return dijkstra(src, dst, (a, relax, visited) => {
    const at = m.pointAt(a);
    for (const e of m.edgesOfPoint(a)) { const [u, w] = m.edgePoints(e), b = u === a ? w : u; if (!visited.has(b)) relax(b, p.topologyDistance ? 1 : dist(at, m.pointAt(b))); }
    if (p.faceStep) for (const l of m.cornersOfPoint(a)) {
      const ring = m.ringCorners(m.cornerFace(l));
      if (ring.length <= 3) continue;
      for (let c = m.nextCorner(m.nextCorner(l)); c !== m.prevCorner(l); c = m.nextCorner(c)) {
        const b = m.cornerPoint(c);
        if (!visited.has(b)) relax(b, p.topologyDistance ? 1 : dist(at, m.pointAt(b)));
      }
    }
  });
}

/** BM_mesh_calc_path_edge：顺着共用的点走到别的边（不往回走上一条边那头、不压到走过的点上）；faceStep = 改成隔着面走（走出边环那样的一排），裸线照旧顺着点。 */
export function pathEdges(m: MeshView, src: number, dst: number, p: PathParams): number[] | null {
  const tagged = new Set<number>();   // 走过的边的两头（Blender #137456：防止路径压到自己）
  const otherV = (e: number, v: number) => { const [a, b] = m.edgePoints(e); return a === v ? b : a; };
  return dijkstra(src, dst, (ea, relax, visited, prev) => {
    const loops = edgeLoops(m, ea);
    if (!p.faceStep || loops.length === 0) {
      const pe = prev.get(ea);
      for (const v of m.edgePoints(ea)) {
        if (pe !== undefined && m.edgePoints(pe).includes(v)) continue;   // 不往上一条边那头走
        for (const eb of m.edgesOfPoint(v)) {
          if (visited.has(eb) || tagged.has(otherV(eb, v))) continue;
          let cut = 1;
          if (!p.topologyDistance) cut = stepCost(m.pointAt(otherV(ea, v)), m.pointAt(v), m.pointAt(otherV(eb, v)));
          relax(eb, cut);
        }
      }
    } else {
      const v1a = m.pointAt(m.edgePoints(ea)[0]);
      for (const l of loops) {
        const f = m.cornerFace(l);
        for (let c = m.nextCorner(l); c !== l; c = m.nextCorner(c)) {
          const eb = m.cornerEdge(c);
          if (visited.has(eb)) continue;
          const cut = p.topologyDistance ? 1 : stepCost(v1a, m.pointAt(m.edgePoints(eb)[0]), faceCenterWeighted(m, f));   // 照抄 Blender 的 mid(v1, v1)
          relax(eb, cut);
        }
      }
    }
  }, (e) => { for (const v of m.edgePoints(e)) tagged.add(v); });
}

/** isect_line_line_v3 的第一条线上的那个最近点；平行 = null。 */
function closestOnFirstLine(v1: V3, v2: V3, v3: V3, v4: V3): V3 | null {
  const a = sub(v2, v1), b = sub(v4, v3), c = sub(v3, v1), ab = cross(a, b), div = dot(ab, ab);
  if (div === 0) return null;
  const t = dot(cross(c, b), ab) / div;
  return [v1[0] + a[0] * t, v1[1] + a[1] * t, v1[2] + a[2] * t];
}
/** BM_mesh_calc_path_face：隔着边走到挨着的面；faceStep = 还能隔着共用的点走。代价量面心到面心，两头的面不算自己那一半。 */
export function pathFaces(m: MeshView, src: number, dst: number, p: PathParams): number[] | null {
  const centers = new Map<number, V3>(), center = (f: number) => centers.get(f) ?? (centers.set(f, faceCenterWeighted(m, f)), centers.get(f)!);
  const costEdge = (fa: number, fb: number, e: number): number => {
    const ca = center(fa), cb = center(fb), [u, w] = m.edgePoints(e), pu = m.pointAt(u), pw = m.pointAt(w);
    const ix = closestOnFirstLine(pu, pw, ca, cb);
    let ec: V3;
    if (!ix) ec = [(pu[0] + pw[0]) / 2, (pu[1] + pw[1]) / 2, (pu[2] + pw[2]) / 2];
    else {
      const d = sub(pw, pu), dd = dot(d, d), t = dd > 0 ? dot(d, sub(ix, pu)) / dd : 0;
      ec = t < 0 ? pu : t > 1 ? pw : ix;
    }
    return stepCost(ca, ec, cb, fa === src, fb === dst);
  };
  return dijkstra(src, dst, (fa, relax, visited) => {
    for (const la of m.ringCorners(fa)) {
      const ls = edgeLoops(m, m.cornerEdge(la)), i = ls.indexOf(la);
      for (let k = 0; k < ls.length; k++) {
        const fb = m.cornerFace(ls[(i + k) % ls.length]);
        if (!visited.has(fb)) relax(fb, p.topologyDistance ? 1 : costEdge(fa, fb, m.cornerEdge(la)));
      }
    }
    if (p.faceStep) for (const la of m.ringCorners(fa)) {
      const v = m.cornerPoint(la);
      for (const lb of m.cornersOfPoint(v)) {
        if (lb === la) continue;
        const ea = m.cornerEdge(la), eb = m.cornerEdge(lb);   // BM_loop_share_edge_check
        if (ea === eb || ea === m.cornerEdge(m.prevCorner(lb)) || eb === m.cornerEdge(m.prevCorner(la))) continue;
        const fb = m.cornerFace(lb);
        if (!visited.has(fb)) relax(fb, p.topologyDistance ? 1 : stepCost(center(fa), m.pointAt(v), center(fb), fa === src, fb === dst));
      }
    }
  });
}

// ---------- 填满区域（mesh_calc_path_region_elem） ----------
export type PathKind = "point" | "edge" | "face";
/** 交回 src 和 dst 之间的那一片（这一种的行号，升序）；两头不连着 = null。 */
export function pathRegion(m: MeshView, kind: PathKind, src: number, dst: number): number[] | null {
  const vertsOf = (x: number): number[] => (kind === "face" ? m.ringPoints(x) : kind === "edge" ? [...m.edgePoints(x)] : [x]);
  // 不往外走的点（Blender 的 BM_ELEM_TAG）：边模式 = 没有边的点；面模式 = 不在任何面上的点；点模式 = 谁都走
  const blocked = (v: number) => (kind === "edge" ? m.edgesOfPoint(v).length === 0 : kind === "face" ? m.cornersOfPoint(v).length === 0 : false);
  const pairManifold = (v: number) => { const es = m.edgesOfPoint(v); return es.length === 2 && edgeLoops(m, es[0]).length === 2 && edgeLoops(m, es[1]).length === 2; };
  const otherEdge = (e: number, v: number) => { const es = m.edgesOfPoint(v); return es[0] === e ? es[1] : es[0]; };
  const otherV = (e: number, v: number) => { const [a, b] = m.edgePoints(e); return a === v ? b : a; };
  /** bm_vert_pair_ends：顺着只有两条边的点一直走到两头；绕成一圈 = null。 */
  const pairEnds = (pivot: number): [number, number] | null => {
    const out: number[] = [];
    for (const e of m.edgesOfPoint(pivot)) {
      let ec = e, vo = otherV(e, pivot);
      while (pairManifold(vo)) { const en = otherEdge(ec, vo); vo = otherV(en, vo); if (vo === pivot) return null; ec = en; }
      out.push(vo);
    }
    return [out[0], out[1]];
  };
  const ends = [vertsOf(src), vertsOf(dst)];
  const depths: Map<number, number>[] = [];
  let pass = 0, foundAll = false;
  for (let side = 0; side < 2; side++) {
    const d = new Map<number, number>(); depths.push(d);
    let stack: number[] = [], other: number[] = [];
    for (const v of ends[side]) { d.set(v, 0); if (m.edgesOfPoint(v).length && !blocked(v)) stack.push(v); }
    if (kind !== "face") for (const v of ends[side]) {
      const pe = pairManifold(v) ? pairEnds(v) : null;
      if (pe) for (const x of pe) if (!d.has(x)) { d.set(x, 0); if (!blocked(x)) stack.push(x); }
    }
    foundAll = false;
    for (pass = 1; stack.length; pass++) {
      while (stack.length) {
        const va = stack.pop()!;
        for (const e of m.edgesOfPoint(va)) {
          let vb = otherV(e, va);
          if (d.has(vb)) continue;
          let ec = e;
          while (pairManifold(vb) && !d.has(vb)) { d.set(vb, pass); const en = otherEdge(ec, vb); vb = otherV(en, vb); ec = en; }   // 顺着链走到三条边以上的点
          if (!d.has(vb)) { d.set(vb, pass); if (!blocked(vb)) other.push(vb); }
        }
      }
      foundAll = ends[1 - side].every((v) => d.has(v));
      if (foundAll) { pass++; break; }
      [stack, other] = [other, stack];
    }
    if (!foundAll) return null;
  }
  const inRegion = (v: number) => { const a = depths[0].get(v), b = depths[1].get(v); return a !== undefined && b !== undefined && a + b < pass; };
  const inRegionChain = (v: number) => {
    if (inRegion(v)) return true;
    const pe = pairManifold(v) ? pairEnds(v) : null;
    return !!pe && inRegion(pe[0]) && inRegion(pe[1]);
  };
  const out: number[] = [];
  if (kind === "point") { for (const v of m.allPoints()) if (inRegionChain(v)) out.push(v); }
  else if (kind === "edge") {
    const es = new Set<number>(); for (const v of m.allPoints()) for (const e of m.edgesOfPoint(v)) es.add(e);
    for (const e of es) if (m.edgePoints(e).every(inRegionChain)) out.push(e);
  } else {
    const fs = new Set<number>(); for (const v of m.allPoints()) for (const f of m.facesOfPoint(v)) fs.add(f);
    for (const f of fs) {
      const ring = m.ringPoints(f);
      let tries = ring.length > 3 ? 1 : 0, ok = true;   // 四边以上的面许一个点不在（少留缝）
      for (const v of ring) if (!inRegionChain(v)) { if (tries === 0) { ok = false; break; } tries--; }
      if (ok) out.push(f);
    }
  }
  return out.sort((a, b) => a - b);
}
