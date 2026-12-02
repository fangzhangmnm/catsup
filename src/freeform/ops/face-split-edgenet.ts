// src/freeform/ops/face-split-edgenet.ts —— 拿一张面里的一组边把这张面切成几张（刀落刀用；面中间孤立的一圈先补线连出去）。算法只对着接口（../kernel/edit-mesh.ts）写。
// created 2026-11-28 by Claude Opus 5.5（上岸表第 13 件「切割、环切重写」）。
// 照 Blender 4.5 的 source/blender/bmesh/intern/bmesh_polygon_edgenet.cc 一段一段搬，函数名后面注 Blender 原名；源码拷在 ~/jupyter/third-party/blender-source/knife-loopcut/。
//   · faceSplitEdgenet = BM_face_split_edgenet：从面上一个点起，挑一条破口的边定方向、沿网走最贴着的那条，走回起点 = 一张新面；新面上的点再接着找。
//   · connectIslands = BM_face_split_edgenet_connect_islands（含 USE_PARTIAL_CONNECT）：网分成几块不连着的，一块一块按 x 排好，从每块最左、最右的点
//     往左、往右打一条射线，打到的边上找一个看得见的点连过去。
// 和 Blender 不一样的地方：
//   · Blender 新面先和原面叠着建，最后把原面的身体换成第一张新面、删掉第一张新面（bmesh_face_swap_data）；我们新面都「照着原面」建，最后删原面。几何一样，原面的行不留。
//   · 走网时分叉：Blender 两个小栈来回换（BLI_SMALLSTACK_SWAP），我们一个栈；第一条路一样（角度最大的先走），走不通退回去时先试哪个可能不一样。
//   · BVH 换成挨个试（结果一样，慢；一刀做完之前不量性能）。
//   · 「部分连着」（只靠一个点挂在别的块上的那一块）先拆成两个点：Blender 把那几条边的一头挪到新点上（BM_vert_separate_tested_edges）；
//     我们没有「挪边的一头」这一口，那几条边只是线、没有面，就删了在新点上重建（值是默认值；刀刚建的线本来就是默认值）。拼回去时 Blender 先拼再删重了的边，
//     我们的并点不许拼出重边，先删会重的那几条新连线再拼。
//   · 角上连续的值（UV）按位置插：新的线现在没有连续的角列，新点上的角是默认值（同中层设计第七节第 3 条，等第一列来时一起做）。
//   · 新面上同一个点出现两次（Blender BM_face_create_verts 也建不出来）= 跳过这一圈。
// 照搬下来、Blender 也有的毛病（报给 user，没改）：一块网只靠一个点挂在外圈上、那个点又正好是外圈最左（按投影 x、再按 y）的点时，
//   拆出来的点和外圈最左的点同一个位置，两块排序打平、按「最右的点」排，那一块排到了外圈前面；后面谁也不往它那边连，切出两张叠着的面
//   （test/freeform-knife.test.ts「挂在角上的一圈」上面的注释）。
import type { EditMesh } from "../kernel/edit-mesh.ts";
import { acos, hypot } from "../../utilities/exact-math/index.ts";
const sq = (v: number): number => v * v;   // 平方用乘法：`x ** 2` 和 Math.pow 一样是引擎近似，规范不保证逐位

type V3 = [number, number, number];
const sub = (a: readonly number[], b: readonly number[]): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: readonly number[], b: readonly number[]): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: readonly number[], b: readonly number[]): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: readonly number[]): number => hypot(a[0], a[1], a[2]);
const normalize = (a: V3): number => { const l = len(a); if (l > 0) { a[0] /= l; a[1] /= l; a[2] /= l; } return l; };

/** 面的法向（Newell，归一）。 */
export function faceNormal(A: EditMesh, f: number): V3 {
  const P = A.ringPoints(f).map((p) => A.pointAt(p)), n: V3 = [0, 0, 0];
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  }
  normalize(n);
  return n;
}
/** ortho_basis_v3v3_v3 + axis_dominant_v3_to_m3：法向 n 定的平面上两根轴；投影 = (n1·v, n2·v)。 */
function axisBasis(n: readonly number[]): [V3, V3] {
  const f = n[0] * n[0] + n[1] * n[1];
  if (f > 1.1920929e-7) {
    const d = 1 / Math.sqrt(f), n1: V3 = [n[1] * d, -n[0] * d, 0];
    return [n1, [-n[2] * n1[1], n[2] * n1[0], n[0] * n1[1] - n[1] * n1[0]]];
  }
  return [[n[2] < 0 ? -1 : 1, 0, 0], [0, 1, 0]];
}
/** angle_signed_on_axis_v3v3v3_v3：在垂直 axis 的平面上，从 (v1 − v2) 转到 (v3 − v2) 的角，0 到 2π。 */
function angleSignedOnAxis(v1: readonly number[], v2: readonly number[], v3: readonly number[], axis: readonly number[]): number {
  const proj = (v: V3): V3 => { const k = dot(v, axis); return [v[0] - axis[0] * k, v[1] - axis[1] * k, v[2] - axis[2] * k]; };
  const a = proj(sub(v1, v2)), b = proj(sub(v3, v2));
  const la = len(a), lb = len(b);
  let angle = la > 0 && lb > 0 ? acos(Math.max(-1, Math.min(1, dot(a, b) / (la * lb)))) : 0;
  if (dot(cross(b, a), axis) < 0) angle = Math.PI * 2 - angle;
  return angle;
}

const otherOf = (A: EditMesh, e: number, v: number): number => { const [a, b] = A.edgePoints(e); return a === v ? b : a; };

/** 拿网切面（BM_face_split_edgenet）。net = 网里的边（不在这张面上；可以是只有线的边）。交回新面（没建出来 = 空，原面不动；建出来了 = 原面删掉）。 */
export function faceSplitEdgenet(A: EditMesh, f: number, net: readonly number[]): number[] {
  if (!net.length) return [];
  const no = faceNormal(A, f), [n1, n2] = axisBasis(no);
  const netFaces = new Set<number>([f]);   // FACE_NET
  const ringEdges = A.ringCorners(f).map((c) => A.cornerEdge(c));
  const edgeNet = new Set<number>([...net, ...ringEdges]);   // EDGE_NET
  const flaggedCount = (e: number): number => { const [a, b] = A.edgePoints(e); return A.facesOnPair(a, b).filter((x) => netFaces.has(x)).length; };
  const flaggedFirst = (e: number): number => { const [a, b] = A.edgePoints(e); return A.facesOnPair(a, b).find((x) => netFaces.has(x)) ?? -1; };
  const netEdgesOf = (v: number): number[] => A.edgesOfPoint(v).filter((e) => edgeNet.has(e));
  const dir2 = (to: number, from: number): [number, number] => {   // normalize_v2_m3_v3v3
    const d = sub(A.pointAt(to), A.pointAt(from)), x = dot(n1, d), y = dot(n2, d), l = hypot(x, y);
    return l > 0 ? [x / l, y / l] : [0, 0];
  };

  /** bm_face_split_edgenet_find_loop_pair：一条破口的边（定方向）+ 一条线（没有就另一条破口）。 */
  const findLoopPair = (v: number): [number, number] | null => {
    const boundary: number[] = [], wire: number[] = [];
    for (const e of netEdgesOf(v)) { const k = flaggedCount(e); if (k === 1) boundary.push(e); else if (k === 0) wire.push(e); }
    if (!boundary.length) return null;
    const pair: [number, number] = [boundary.pop()!, -1];
    let search: number[] = [];
    if (!wire.length) {
      if (!boundary.length) return null;
      pair[1] = boundary.pop()!;
      if (boundary.length) search = boundary;
    } else {
      pair[1] = wire.pop()!;
      if (wire.length) search = wire;
    }
    if (search.length) {   // 挑和第一条夹角最小的
      const dPrev = dir2(otherOf(A, pair[0], v), v), dNext = dir2(otherOf(A, pair[1], v), v);
      let best = dNext[0] * dPrev[0] + dNext[1] * dPrev[1];
      while (search.length) {
        const e = search.pop()!, d = dir2(otherOf(A, e, v), v), c = dPrev[0] * d[0] + dPrev[1] * d[1];
        if (c > best) { best = c; pair[1] = e; }
      }
    }
    // 照方向换：挨着第一条的那张网里的面是原面 = 要换；那张面走这条边时从 v 出发 = 再换一次
    const lf = flaggedFirst(pair[0]);
    let swap = lf === f;
    const [a, b] = A.edgePoints(pair[0]), ring = A.ringPoints(lf), i = ring.indexOf(a);
    const lv = ring[(i + 1) % ring.length] === b ? a : b;   // 这张面走这条边时的起点（l_walk->v）
    if (lv !== v) swap = !swap;
    if (swap) { const t = pair[0]; pair[0] = pair[1]; pair[1] = t; }
    return pair;
  };
  /** bm_face_split_edgenet_find_loop_pair_exists。 */
  const loopPairExists = (v: number): boolean => {
    let nb = 0, nw = 0;
    for (const e of netEdgesOf(v)) { const k = flaggedCount(e); if (k === 1) nb++; else if (k === 0) nw++; }
    return nb > 0 && (nw > 0 || nb >= 2);
  };
  /** bm_face_split_edgenet_find_loop_walk：从 pair[0] 的另一头走到 pair[1] 的另一头，记下每个点是从哪条边来的。 */
  const walk = (vInit: number, pair: [number, number], prev: Map<number, number>): boolean => {
    const visit = new Set<number>();
    const start = otherOf(A, pair[0], vInit), dst = otherOf(A, pair[1], vInit);
    prev.set(start, pair[0]);
    const stack = [start];
    while (stack.length) {
      let v = stack.pop()!;
      for (;;) {   // walk_nofork
        if (v === dst) return true;
        const eFirst = prev.get(v)!, order: number[] = [];
        for (const e of netEdgesOf(v)) {
          if (e === eFirst || flaggedCount(e) >= 2) continue;
          const vn = otherOf(A, e, v);
          if (!visit.has(vn)) { order.push(vn); prev.set(vn, e); }
        }
        if (order.length === 1) { v = order[0]; continue; }
        if (order.length > 1) {   // 按角度排（大的先走），分叉的点记上走过
          const vp = A.pointAt(otherOf(A, prev.get(v)!, v)), vc = A.pointAt(v);
          const ang = new Map(order.map((x) => [x, angleSignedOnAxis(vp, vc, A.pointAt(x), no)] as const));
          order.sort((x, y) => ang.get(y)! - ang.get(x)!);
          visit.add(v);
        }
        for (let k = order.length - 1; k >= 0; k--) stack.push(order[k]);   // 角度大的在栈顶
        break;
      }
    }
    return false;
  };
  /** bm_face_split_edgenet_find_loop。 */
  const findLoop = (v: number): number[] | null => {
    const pair = findLoopPair(v);
    if (!pair) return null;
    const prev = new Map<number, number>();
    if (!walk(v, pair, prev)) return null;
    const out = [v];
    let x = otherOf(A, pair[1], v);
    while (x !== v) { out.push(x); if (out.length > 1e6) return null; x = otherOf(A, prev.get(x)!, x); }
    return out.length > 2 ? out : null;
  };

  const faces: number[] = [], queue: number[] = [], inQueue = new Set<number>();
  const first = A.ringPoints(f)[0];
  queue.push(first); inQueue.add(first);
  while (queue.length) {
    const v = queue.pop()!;
    inQueue.delete(v);
    const ring = findLoop(v);
    if (!ring || new Set(ring).size !== ring.length) continue;
    const fn = A.buildFaces([ring], [{ from: f }]).faces[0];
    faces.push(fn); netFaces.add(fn);
    for (const p of A.ringPoints(fn)) if (!inQueue.has(p) && loopPairExists(p)) { queue.push(p); inQueue.add(p); }
  }
  if (faces.length) A.deleteFaces([f]);
  return faces;
}

// —— 孤岛连出去（BM_face_split_edgenet_connect_islands） ——

/** isect_seg_seg_v2_point_ex：两条线段的交点；交在两条上 = 交点，不然 null。 */
function isectSegSeg(v0: readonly number[], v1: readonly number[], v2: readonly number[], v3: readonly number[], bias: number): [number, number] | null {
  const lo = -bias, hi = 1 + bias, eps = 1e-6;
  let a0 = v0, a1 = v1, b0 = v2, b1 = v3;
  let s10 = [a1[0] - a0[0], a1[1] - a0[1]], s32 = [b1[0] - b0[0], b1[1] - b0[1]], s30 = [b1[0] - a0[0], b1[1] - a0[1]];
  const cr = (p: readonly number[], q: readonly number[]) => p[0] * q[1] - p[1] * q[0];
  const d = cr(s10, s32);
  if (d !== 0) {
    const u = cr(s30, s32) / d;
    let v = cr(s10, s30) / d;
    if (u >= lo && u <= hi && v >= lo && v <= hi) {
      const vi: [number, number] = [a0[0] + s10[0] * u, a0[1] + s10[1] * u];
      const s = [vi[0] - b0[0], vi[1] - b0[1]];
      v = (s32[0] * s[0] + s32[1] * s[1]) / (s32[0] * s32[0] + s32[1] * s32[1]);
      if (v >= lo && v <= hi) return vi;
    }
    return null;
  }
  if (cr(s10, s30) === 0 && cr(s32, s30) === 0) {   // 共线
    if (a0[0] === a1[0] && a0[1] === a1[1]) {
      if (sq(b1[0] - b0[0]) + sq(b1[1] - b0[1]) > eps * eps) {
        [a0, b0] = [b0, a0]; [a1, b1] = [b1, a1];
        s10 = [a1[0] - a0[0], a1[1] - a0[1]]; s30 = [b1[0] - a0[0], b1[1] - a0[1]];
      } else return a0[0] === b0[0] && a0[1] === b0[1] ? [a0[0], a0[1]] : null;
    }
    const s20 = [b0[0] - a0[0], b0[1] - a0[1]], ss = s10[0] * s10[0] + s10[1] * s10[1];
    let ua = (s20[0] * s10[0] + s20[1] * s10[1]) / ss, ub = (s30[0] * s10[0] + s30[1] * s10[1]) / ss;
    if (ua > ub) [ua, ub] = [ub, ua];
    if (ua > hi || ub < lo) return null;
    if (Math.max(0, ua) === Math.min(1, ub)) { const t = Math.max(0, ua); return [a0[0] + s10[0] * t, a0[1] + s10[1] * t]; }
  }
  return null;
}
/** isect_ray_seg_v2：射线打线段，交回沿射线的距离（射线方向是单位向量），打不到 = null。 */
function isectRaySeg(o: readonly number[], dir: readonly number[], v0: readonly number[], v1: readonly number[]): number | null {
  const a = [v0[0] - o[0], v0[1] - o[1]], b = [v1[0] - o[0], v1[1] - o[1]], s10 = [b[0] - a[0], b[1] - a[1]];
  const det = dir[0] * s10[1] - dir[1] * s10[0];
  if (det === 0) return null;
  const v = a[0] * b[1] - a[1] * b[0], p = [(dir[0] * v) / det, (dir[1] * v) / det];
  const t = (p[0] * dir[0] + p[1] * dir[1]) / (dir[0] * dir[0] + dir[1] * dir[1]);
  if (!(t >= 0)) return null;
  const h = [b[0] - p[0], b[1] - p[1]], u = (s10[0] * h[0] + s10[1] * h[1]) / (s10[0] * s10[0] + s10[1] * s10[1]);
  if (!(u >= 0 && u <= 1)) return null;
  return t;
}
const axisCmp = (a: readonly number[], b: readonly number[]): number => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0);

/** 孤岛连出去（BM_face_split_edgenet_connect_islands，use_partial_connect = true，同刀）。交回 net = 原来的网（照先后；拆点时重建过的边换成新行）、added = 新连的线；没有孤岛 = added 空。 */
export function connectIslands(A: EditMesh, f: number, netInit: readonly number[]): { readonly net: number[]; readonly added: number[] } {
  const no = faceNormal(A, f), [n1, n2] = axisBasis(no);
  const edgeArr = [...netInit, ...A.ringCorners(f).map((c) => A.cornerEdge(c))];
  const inArr = () => new Set(edgeArr);
  const faceEdges = new Set(A.ringCorners(f).map((c) => A.cornerEdge(c)));
  const edgeInFace = (e: number) => faceEdges.has(e);

  // USE_PARTIAL_CONNECT：只靠一个点挂着的那一块，先在那个点上拆开
  type TempPair = { orig: number; temp: number };
  const temps: TempPair[] = [];
  const net = [...netInit];
  for (let i = 0; i < net.length; i++) {
    for (const vDelimit of A.edgePoints(net[i])) {
      for (;;) {
        const vSplit = partialConnect(A, vDelimit, f, edgeArr, edgeInFace);
        if (vSplit === null) break;
        temps.push({ orig: vDelimit, temp: vSplit.point });
        for (const [old, now] of vSplit.moved) { const k = edgeArr.indexOf(old); if (k >= 0) edgeArr[k] = now; const j = net.indexOf(old); if (j >= 0) net[j] = now; }
      }
    }
  }

  // 分块：从后往前（面的一圈先成一块）
  const arr = inArr(), seenE = new Set<number>(), seenV = new Set<number>();
  type Group = { edges: number[]; verts: number[]; min: number; max: number; minAxis: [number, number]; maxAxis: [number, number]; hasPrevEdge: boolean };
  const groups: Group[] = [];
  for (let idx = edgeArr.length - 1; idx >= 0; idx--) {
    if (seenE.has(edgeArr[idx])) continue;
    const g: Group = { edges: [], verts: [], min: -1, max: -1, minAxis: [Infinity, Infinity], maxAxis: [-Infinity, -Infinity], hasPrevEdge: false };
    const v0 = A.edgePoints(edgeArr[idx])[0];
    const vstack = [v0]; seenV.add(v0);
    while (vstack.length) {
      const v = vstack.pop()!;
      g.verts.push(v);
      for (const e of A.edgesOfPoint(v)) {
        if (!arr.has(e) || seenE.has(e)) continue;
        seenE.add(e); g.edges.push(e);
        const o = otherOf(A, e, v);
        if (!seenV.has(o)) { seenV.add(o); vstack.push(o); }
      }
    }
    groups.push(g);
  }
  let added: number[] = [];
  if (groups.length > 1) {
    // 每块最左、最右的点（按投影到面里的 x，再按 y）
    const ax = (p: number): [number, number] => { const c = A.pointAt(p); return [dot(n1, c), dot(n2, c)]; };
    for (const g of groups) {
      const [a, b] = A.edgePoints(g.edges[0]);
      g.min = a; g.max = b;
      for (const e of g.edges) for (const v of A.edgePoints(e)) {
        const k = ax(v);
        if (axisCmp(k, g.minAxis) === -1) { g.min = v; g.minAxis = k; }
        if (axisCmp(k, g.maxAxis) === 1) { g.max = v; g.maxAxis = k; }
      }
    }
    groups.sort((x, y) => axisCmp(x.minAxis, y.minAxis) || axisCmp(x.maxAxis, y.maxAxis));
    // 点的表：每块一段；坐标换成面里的二维（相对第一个角，提高精度）
    const ref = A.pointAt(A.ringPoints(f)[0]);
    const index = new Map<number, number>(), vertArr: number[] = [], groupOf: number[] = [], co: [number, number][] = [];
    groups.forEach((g, gi) => {
      for (const e of g.edges) for (const v of A.edgePoints(e)) {
        if (index.has(v)) continue;
        index.set(v, vertArr.length); vertArr.push(v); groupOf.push(gi);
        const d = sub(A.pointAt(v), ref); co.push([dot(n1, d), dot(n2, d)]);
      }
    });
    const C = (v: number) => co[index.get(v)!];
    const remap = new Map<number, number>();   // temp → orig
    for (const t of temps) remap.set(t.temp, t.orig);
    const valid = new Set(vertArr);   // VERT_IS_VALID
    const newEdges: number[] = [];
    const range: [number, number] = [0, groups[0].verts.length];
    const firstPoint = (e: number) => index.get(A.edgePoints(e)[0])!;
    const outside = (e: number) => { const i0 = firstPoint(e); return i0 < range[0] || i0 >= range[1]; };
    const segOf = (e: number) => { const [a, b] = A.edgePoints(e); return [C(a), C(b), a, b] as const; };
    /** test_edges_isect_2d_ray。 */
    const rayHit = (o: number, dir: [number, number]): number => {
      let hit = -1, best = Infinity;
      for (const e of edgeArr) {
        const [p, q, a, b] = segOf(e), d = isectRaySeg(C(o), dir, p, q);
        if (d !== null && d < best && d > 0 && a !== o && b !== o && outside(e)) { best = d; hit = e; }
      }
      if (hit !== -1) for (const e of newEdges) {
        const [p, q, a, b] = segOf(e), d = isectRaySeg(C(o), dir, p, q);
        if (d !== null && a !== o && b !== o && d < best) { best = d; hit = e; }
      }
      return hit;
    };
    /** test_edges_isect_2d_vert：o 到 x 这一段被哪条边挡着。 */
    const vertHit = (o: number, x: number): number => {
      const po = C(o), px = C(x), dist = hypot(px[0] - po[0], px[1] - po[1]);
      const blocks = (e: number): number | null => {
        const [p, q, a, b] = segOf(e);
        if (a === o || b === o || a === x || b === x) return null;
        const vi = isectSegSeg(po, px, p, q, 1e-4);
        if (!vi) return null;
        const dx = px[0] - po[0], dy = px[1] - po[1], dd = dx * dx + dy * dy;
        return dd > 0 ? ((vi[0] - po[0]) * dx + (vi[1] - po[1]) * dy) / dd : 0;   // line_point_factor_v2
      };
      let hit = -1, best = dist;
      for (const e of edgeArr) { const t = blocks(e); if (t !== null) { const dn = dist * t; if (dn < best && dn > 0 && outside(e)) { best = dn; hit = e; } } }
      if (hit === -1) { let tb = 1; for (const e of newEdges) { const t = blocks(e); if (t !== null && t < tb) { tb = t; hit = e; } } }
      return hit;
    };
    /** bm_face_split_edgenet_find_connection：往左（false）/ 往右（true）找一个看得见的点。 */
    const findConnection = (o: number, sign: boolean): number => {
      let eHit = rayHit(o, [sign ? 1 : -1, 0]);
      if (eHit === -1) return -1;
      const search: number[] = [], black: number[] = [];
      let other: number | undefined, fallback: number | undefined;
      const ox = C(o)[0];
      do {
        const [a, b] = A.edgePoints(eHit), da = sq(C(a)[0] - ox) + sq(C(a)[1] - C(o)[1]), db = sq(C(b)[0] - ox) + sq(C(b)[1] - C(o)[1]);
        const pair = da > db ? [a, b] : [b, a];   // 近的后压、先出
        for (const v of pair) if (valid.has(v) && (sign ? C(v)[0] > ox : C(v)[0] < ox)) { search.push(v); black.push(v); valid.delete(v); }
        fallback = other;
        other = search.pop();
      } while (other !== undefined && (eHit = vertHit(o, other)) !== -1);
      if (other === undefined) other = fallback;
      for (const v of black) valid.add(v);
      return other === undefined ? -1 : other;
    };
    const overlap = (a: number, b: number) => remap.get(a) === b || remap.get(b) === a;   // bm_vert_partial_connect_check_overlap
    for (let gi = 1; gi < groups.length; gi++) {
      const g = groups[gi];
      range[0] = range[1]; range[1] += g.verts.length;
      if (!g.hasPrevEdge) {
        const o = g.min, x = findConnection(o, false);
        if (x !== -1 && !(temps.length && overlap(o, x))) newEdges.push(A.addEdges([[o, x]]).rows[0]);
      }
      const o = g.max, x = findConnection(o, true);
      if (x !== -1) {
        if (!(temps.length && overlap(o, x))) newEdges.push(A.addEdges([[o, x]]).rows[0]);
        groups[groupOf[index.get(x)!]].hasPrevEdge = true;
      }
    }
    added = newEdges;
  }
  // 拆开的点拼回去；会拼出重边的新连线先删（Blender 拼完再删重了的）
  for (const { orig, temp } of temps) {
    if (!A.pointAlive(temp) || A.edgeRowsOfPair(orig, temp).length) continue;
    const nbOrig = new Set(A.edgesOfPoint(orig).map((e) => otherOf(A, e, orig)));
    const dup = A.edgesOfPoint(temp).filter((e) => nbOrig.has(otherOf(A, e, temp)) && added.includes(e));
    if (dup.length) { A.deleteEdges(dup); added = added.filter((e) => !dup.includes(e)); }
    A.splicePoints([{ from: temp, into: orig }]);
  }
  return { net: net.filter((e) => A.edgeAlive(e)), added: added.filter((e) => A.edgeAlive(e)) };
}

/** bm_face_split_edgenet_partial_connect：vDelimit 上挂着一块只靠它连着的网 = 拆出一个新点、把那一块的边挪过去。不是 = null。 */
function partialConnect(A: EditMesh, vDelimit: number, f: number, edgeArr: readonly number[], edgeInFace: (e: number) => boolean): { point: number; moved: [number, number][] } | null {
  const arr = new Set(edgeArr);
  const mine = A.edgesOfPoint(vDelimit).filter((e) => arr.has(e));
  if (mine.length <= 2) return null;   // 普通的一串
  const faceInit = mine.find((e) => edgeInFace(e));
  const inStack = new Set<number>([vDelimit]);
  const start = otherOf(A, faceInit ?? mine[0], vDelimit);
  const search = [start]; inStack.add(start);
  while (search.length) {
    const v = search.pop()!;
    for (const e of A.edgesOfPoint(v)) {
      if (!arr.has(e)) continue;
      const s = otherOf(A, e, v);
      if (!inStack.has(s)) { inStack.add(s); search.push(s); }
    }
  }
  // 没走到、又不在面上的边 = 那一块
  const island = mine.filter((e) => !inStack.has(otherOf(A, e, vDelimit)) && !edgeInFace(e));
  if (!island.length) return null;
  // 挪：这几条边只是线（还没有面），删了在新点上重建
  for (const e of island) { const [a, b] = A.edgePoints(e); if (A.facesOnPair(a, b).length) return null; }
  const point = A.addPoints(A.pointAt(vDelimit))[0];
  const others = island.map((e) => otherOf(A, e, vDelimit));
  A.deleteEdges(island);
  const now = A.addEdges(others.map((o) => [point, o] as const)).rows;
  void f;
  return { point, moved: island.map((e, i) => [e, now[i]] as [number, number]) };
}
