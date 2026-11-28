// src/freeform/ops/select-walk.ts —— 选成环用的几种「走法」（Blender 的 BMWalker：边环、边界、非流形的环、面环、边圈）。只读网格，不写。
// created 2026-11-28 by Claude Opus 5.5（上岸表第 14 件剩下的「选成环」；user 11-28「catsup: 加上选成环、扩选、软选择」）。
// 照 Blender 4.5.0 bmesh_walkers_impl.cc 一段一段搬（源码在 ~/jupyter/third-party/blender-source/knife-loopcut/bmesh_walkers_impl.cc）：
//   bmw_EdgeLoopWalker（含 f_hub「多边形当轴」、裸线、边界和 is_single）、bmw_EdgeboundaryWalker、bmw_NonManifoldedgeWalker、
//   bmw_FaceLoopWalker、bmw_EdgeringWalker（没开 BMW_EDGERING_NGON，和 Blender 发行版一样）。
// 对应（BMesh → 这里）：BMLoop = 角；l->v = cornerPoint；l->next / prev = nextCorner / prevCorner；l->f = cornerFace；l->e = cornerEdge；
//   e->l = 挂在这条边上行号最小的角；l->radial_next = 挂在同一条边上的角照行号排的下一个（绕回来）。
//   BM_loop_other_edge_loop(l, v) = l->v == v ? l->prev : l->next（Blender bmesh_query_inline.hh）。
// 和 Blender 不一样的地方：
//   · Blender 每一步查「藏起来的」不走（BMW_FLAG_TEST_HIDDEN）。我们的网格还没有把点线面藏起来的功能（hide_edge 是边的显示标记，不是这个），所以不查。
//   · 走法交回的是走到的元素，照 Blender 走的先后，去掉了重复（Blender 开头那一个会交两遍，选两遍没区别）。
import type { MeshView } from "../kernel/edit-mesh.ts";

// ---------- BMesh 的几问，用角的读法写一遍 ----------
/** 挂在这条边上的角（行号升序）= Blender 这条边的 radial 一圈。 */
function edgeLoops(m: MeshView, e: number): number[] {
  const [a, b] = m.edgePoints(e), out = new Set<number>();
  for (const p of [a, b]) for (const c of m.cornersOfPoint(p)) if (m.cornerEdge(c) === e) out.add(c);
  return [...out].sort((x, y) => x - y);
}
const faceCount = (m: MeshView, e: number) => edgeLoops(m, e).length;
const isBoundary = (m: MeshView, e: number) => faceCount(m, e) === 1;
const isManifold = (m: MeshView, e: number) => faceCount(m, e) === 2;
const isWire = (m: MeshView, e: number) => faceCount(m, e) === 0;
const otherVert = (m: MeshView, e: number, v: number): number => { const [a, b] = m.edgePoints(e); return a === v ? b : a; };
const firstLoop = (m: MeshView, e: number): number => { const l = edgeLoops(m, e); return l.length ? l[0] : -1; };
const radialNext = (m: MeshView, l: number): number => { const ls = edgeLoops(m, m.cornerEdge(l)); return ls[(ls.indexOf(l) + 1) % ls.length]; };
/** BM_loop_other_edge_loop：同一张面上、在点 v 那一头的另一个角。 */
const otherEdgeLoop = (m: MeshView, l: number, v: number): number => (m.cornerPoint(l) === v ? m.prevCorner(l) : m.nextCorner(l));
const faceLen = (m: MeshView, f: number) => m.ringCorners(f).length;
/** BM_vert_edge_count_nonwire：这个点上挨着面的边有几条。 */
const edgeCountNonwire = (m: MeshView, v: number) => m.edgesOfPoint(v).filter((e) => !isWire(m, e)).length;
/** BM_vert_face_count：这个点上有几个角（一张面绕回来两次算两次，同 Blender 数 loop）。 */
const vertFaceCount = (m: MeshView, v: number) => m.cornersOfPoint(v).length;
const edgeExists = (m: MeshView, a: number, b: number): number => m.edgeRowsOfPair(a, b)[0] ?? -1;
/** BM_face_other_vert_loop：面 f 上点 v 的那个角，往不是 vPrev 的那一边走一个。 */
function faceOtherVertLoop(m: MeshView, f: number, vPrev: number, v: number): number {
  const l = m.ringCorners(f).find((c) => m.cornerPoint(c) === v);
  if (l === undefined) return -1;
  if (m.cornerPoint(m.prevCorner(l)) === vPrev) return m.nextCorner(l);
  if (m.cornerPoint(m.nextCorner(l)) === vPrev) return m.prevCorner(l);
  return -1;
}
/** 交回的去重（照先后）。 */
const uniq = (xs: readonly number[]): number[] => [...new Set(xs)];

// ---------- 边环（bmw_EdgeLoopWalker） ----------
interface LoopState { cur: number; lastv: number; isBoundary: boolean; isSingle: boolean; hub: number }
/** bm_edge_is_single：多边形（五边以上）边界上的边，旁边还有一条边界边。 */
function edgeIsSingle(m: MeshView, e: number): boolean {
  if (!isBoundary(m, e)) return false;
  const l = firstLoop(m, e), f = m.cornerFace(l);
  return faceLen(m, f) > 4 && (isBoundary(m, m.cornerEdge(m.nextCorner(l))) || isBoundary(m, m.cornerEdge(m.prevCorner(l))));
}

/** 从一条边走出边环（Blender BMW_EDGELOOP）：照 Blender 走的先后交回边。 */
export function walkEdgeLoop(m: MeshView, e: number): number[] {
  if (!m.edgeAlive(e)) return [];
  const visit = new Set<number>(), stack: LoopState[] = [];
  const [v1, v2] = m.edgePoints(e);
  const vec = [edgeCountNonwire(m, v1), edgeCountNonwire(m, v2)], vfc = [vertFaceCount(m, v1), vertFaceCount(m, v2)];
  const start: LoopState = { cur: e, lastv: v1, isBoundary: isBoundary(m, e), isSingle: false, hub: -1 };
  start.isSingle = start.isBoundary && edgeIsSingle(m, e);
  if (!start.isBoundary && ((vec[0] === 3 && vfc[0] === 3) || (vec[1] === 3 && vfc[1] === 3))) {
    let best = -1;
    for (const l of edgeLoops(m, e)) { const f = m.cornerFace(l); if (best < 0 || faceLen(m, best) < faceLen(m, f)) best = f; }
    start.hub = best >= 0 && faceLen(m, best) > 4 ? best : -1;   // 五边以上才当轴，不然和普通的边环打架
  }
  stack.push(start); visit.add(e);
  const push = (o: LoopState, cur: number, lastv: number) => { stack.push({ cur, lastv, isBoundary: o.isBoundary, isSingle: o.isSingle, hub: o.hub }); visit.add(cur); };
  const step = (): number => {
    const o = stack.pop()!, ee = o.cur;
    let l = firstLoop(m, ee);
    if (o.hub >= 0) {   // 多边形当轴
      const v = otherVert(m, ee, o.lastv);
      if (edgeCountNonwire(m, v) === 3) {
        const lo = faceOtherVertLoop(m, o.hub, o.lastv, v);
        const nexte = lo >= 0 ? edgeExists(m, v, m.cornerPoint(lo)) : -1;
        if (nexte >= 0 && !visit.has(nexte) && !isBoundary(m, nexte)) push(o, nexte, v);   // 不踏上边界边
      }
    } else if (l < 0) {   // 裸线：两头连着的裸线全走
      for (const v of m.edgePoints(ee)) for (const ne of m.edgesOfPoint(v)) if (isWire(m, ne) && !visit.has(ne)) push(o, ne, v);
    } else if (!o.isBoundary) {   // 两侧有面
      const v = otherVert(m, ee, o.lastv), tot = edgeCountNonwire(m, v);
      if (tot === 4 || tot === 2) {
        const opposite = tot / 2;
        for (let i = 0; i !== opposite; i++) {
          l = otherEdgeLoop(m, l, v);
          if (isManifold(m, m.cornerEdge(l))) l = radialNext(m, l);
          else { l = -1; break; }
        }
      } else l = -1;
      if (l >= 0 && l !== firstLoop(m, ee) && !visit.has(m.cornerEdge(l))) push(o, m.cornerEdge(l), v);
    } else {   // 边界边
      const v = otherVert(m, ee, o.lastv), tot = edgeCountNonwire(m, v);
      if ((!o.isSingle && tot > 2) || (o.isSingle && tot === 2 && isBoundary(m, ee))) {
        for (;;) {   // 扇子里找下一条边界边
          l = otherEdgeLoop(m, l, v);
          const le = m.cornerEdge(l);
          if (isManifold(m, le)) l = radialNext(m, l);
          else if (isBoundary(m, le)) break;
          else { l = -1; break; }
        }
      } else l = -1;
      if (!o.isSingle && l >= 0 && edgeIsSingle(m, m.cornerEdge(l))) l = -1;
      if (l >= 0 && l !== firstLoop(m, ee) && !visit.has(m.cornerEdge(l))) push(o, m.cornerEdge(l), v);
    }
    return o.cur;
  };
  // 倒带：先一路走到头，再从走到的最后一条边往回走（同 Blender begin 里的 Rewind）
  let last = start;
  while (stack.length) { last = stack[stack.length - 1]; step(); }
  visit.clear(); visit.add(last.cur);
  stack.push({ ...last, lastv: otherVert(m, last.cur, last.lastv) });
  const out = [last.cur];
  while (stack.length) out.push(step());
  return uniq(out);
}

// ---------- 边界（bmw_EdgeboundaryWalker） ----------
/** 从一条边界边走出连着的整圈边界（Blender BMW_EDGEBOUNDARY）。不是边界边 = 空（Blender 断言）。 */
export function walkEdgeBoundary(m: MeshView, e: number): number[] {
  if (!m.edgeAlive(e) || !isBoundary(m, e)) return [];
  const visit = new Set<number>([e]), stack = [e], out: number[] = [];
  while (stack.length) {
    const x = stack.pop()!;
    for (const v of m.edgePoints(x)) for (const o of m.edgesOfPoint(v)) {
      if (o !== x && isBoundary(m, o) && !visit.has(o)) { visit.add(o); stack.push(o); }
    }
    out.push(x);
  }
  return out;
}

// ---------- 非流形的环（bmw_NonManifoldedgeWalker） ----------
/** 绕着点 v 隔着流形的边转，找挂着 faceCount 张面的那条边（bmw_NonManifoldLoop_find_next_around_vertex）。 */
function nextAroundVertex(m: MeshView, l: number, v: number, count: number): number {
  for (;;) {
    l = otherEdgeLoop(m, l, v);
    const le = m.cornerEdge(l);
    if (isManifold(m, le)) l = radialNext(m, l);
    else if (faceCount(m, le) === count) return l;
    else return -1;
  }
}
/** 从一条挂着三张以上面的边走（Blender BMW_EDGELOOP_NONMANIFOLD）：一路只走挂着同样多张面的边，岔路口停。 */
export function walkEdgeLoopNonManifold(m: MeshView, e: number): number[] {
  if (!m.edgeAlive(e)) return [];
  const startv = m.edgePoints(e)[0], count = faceCount(m, e);
  const visit = new Set<number>([e]), stack = [{ cur: e, lastv: startv }], out: number[] = [];
  while (stack.length) {
    const o = stack.pop()!;
    let lCur = -1, v = -1;
    for (let pass = 0; pass < 2; pass++) {   // 第二遍 = 这头走不下去，从起头那条边往另一头走（整个走法只会用一次）
      let ee = o.cur;
      v = otherVert(m, ee, o.lastv);
      if (pass === 1) { ee = e; v = startv; }
      const ls = edgeLoops(m, ee);
      let junction = false;
      for (const l of ls) {
        const ln = nextAroundVertex(m, l, v, count);
        if (ln >= 0 && !visit.has(m.cornerEdge(ln))) {
          if (lCur < 0) lCur = ln;
          else if (m.cornerEdge(lCur) !== m.cornerEdge(ln)) { lCur = -1; junction = true; break; }   // 不止一条可走 = 岔路口，停
        }
      }
      if (junction) lCur = -1;
      if (lCur >= 0) break;
    }
    if (lCur >= 0) { const ne = m.cornerEdge(lCur); visit.add(ne); stack.push({ cur: ne, lastv: v }); }
    out.push(o.cur);
  }
  return out;
}

// ---------- 面环（bmw_FaceLoopWalker） ----------
interface FaceState { l: number; noCalc: boolean }
/** 从一条边走出面环（Blender BMW_FACELOOP）：穿过这条边、一路隔着对边走的那一串面。起不了（裸线、非流形、边界边旁边那张不是四边面）= 空。 */
export function walkFaceLoop(m: MeshView, e: number): number[] {
  if (!m.edgeAlive(e)) return [];
  const visit = new Set<number>(), visitAlt = new Set<number>(), stack: FaceState[] = [];
  const include = (l: number): boolean => { const f = m.cornerFace(l); return faceLen(m, f) === 4 && !(visit.has(f) && visitAlt.has(m.cornerEdge(l))); };
  // bmw_FaceLoopWalker_edge_begins_loop
  if (isWire(m, e)) return [];
  if (isBoundary(m, e) && !include(firstLoop(m, e))) return [];
  if (!isManifold(m, e)) return [];
  const step = (): number => {
    const o = stack.pop()!, f = m.cornerFace(o.l);
    if (o.noCalc) return f;
    let l = radialNext(m, o.l);
    if (!include(l)) {
      l = m.nextCorner(m.nextCorner(o.l));
      if (!isManifold(m, m.cornerEdge(l))) l = m.prevCorner(m.prevCorner(l));
      l = radialNext(m, l);
    }
    if (include(l)) {
      const nf = m.cornerFace(l);
      stack.push(faceLen(m, nf) !== 4 ? { l: o.l, noCalc: true } : { l, noCalc: false });
      visitAlt.add(m.cornerEdge(l)); visit.add(nf);
    }
    return f;
  };
  const l0 = firstLoop(m, e);
  stack.push({ l: l0, noCalc: false }); visit.add(m.cornerFace(l0));
  let last = stack[0];
  while (stack.length) { last = stack[stack.length - 1]; step(); }
  visitAlt.clear(); visitAlt.add(m.cornerEdge(last.l));
  visit.clear(); visit.add(m.cornerFace(last.l));
  stack.push({ l: last.l, noCalc: false });
  const out = [m.cornerFace(last.l)];
  while (stack.length) out.push(step());
  return uniq(out);
}

// ---------- 边圈（bmw_EdgeringWalker） ----------
/** 从一条边走出边圈（Blender BMW_EDGERING）：隔着四边面的对边一路走。裸线 = 只有它自己。 */
export function walkEdgeRing(m: MeshView, e: number): number[] {
  if (!m.edgeAlive(e)) return [];
  const l0 = firstLoop(m, e);
  if (l0 < 0) return [e];
  const visit = new Set<number>([e]), stack: number[] = [l0];
  const check = (x: number) => isBoundary(m, x) || isManifold(m, x);
  const step = (): number => {
    const lo = stack.pop()!, ee = m.cornerEdge(lo);
    if (!check(ee)) return ee;   // 起头在非流形的边上：不往外走（非流形的边和流形的边不会在同一个边圈里）
    let l = m.nextCorner(m.nextCorner(radialNext(m, lo)));
    if (faceLen(m, m.cornerFace(l)) !== 4 || !check(m.cornerEdge(l))) l = m.nextCorner(m.nextCorner(lo));
    if (faceLen(m, m.cornerFace(l)) === 4 && check(m.cornerEdge(l)) && !visit.has(m.cornerEdge(l))) { stack.push(l); visit.add(m.cornerEdge(l)); }
    return ee;
  };
  let last = l0;
  while (stack.length) { last = stack[stack.length - 1]; step(); }
  let ls = last;
  if (faceLen(m, m.cornerFace(ls)) !== 4) ls = radialNext(m, ls);
  visit.clear(); visit.add(m.cornerEdge(ls));
  stack.push(ls);
  const out = [m.cornerEdge(ls)];
  while (stack.length) out.push(step());
  return uniq(out);
}

/** 挂着几张面（选成环的入口要分：挂三张以上 = 非流形的走法；只挂一张 = 边界，能在边环 / 整圈边界之间换）。 */
export const edgeFaceCount = faceCount;
