// src/freeform/ops/select-misc.ts —— 几样「照规矩挑出一批」的选择：选非流形、尖锐边、随机、隔一个取消（Checker Deselect）、镜像选。只读网格，交回行号，不写。
// created 2026-11-30 by Claude Opus 5.5（user 11-30：「catsup 开一个worktree把欠的做了，只要做命令，不需要接用户态层」，欠的 = Blender 键表「选」那一节新程序没有的几样）。
// 照 Blender 4.5.0（源码在 ~/jupyter/third-party/blender-source/）：
//   editmesh_select.cc 的 edbm_select_non_manifold_exec、edbm_select_sharp_edges_exec、edbm_select_random_exec、
//     walker_deselect_nth / deselect_nth_active（select-transform/）、EDBM_select_mirrored；
//   bmesh_query.cc 的 BM_vert_is_manifold、BM_vert_step_fan_loop（bmesh-operators/）；bmesh_query_inline.hh 的 BM_edge_is_contiguous；
//   bmesh_walkers_impl.cc 的 ConnectedVertex / VertShell / FaceShell / Island 四种走法（knife-loopcut/）；bmesh_walkers.cc 的深度记账；
//   wm_operator_props.cc 的 checker_interval；rand.cc + BLI_rand.hh 的 BLI_array_randomize；editmesh_utils.cc 的镜像表（select-path-similar/）。
// 和 Blender 不一样的地方（结构上的，同 select-more.ts 开头那段）：
//   · Blender 的选中点线面联动、按选择模式冲刷；我们点、边、面三列各记各的。Blender 只认一种选择模式的几样，这里由叫的人说是哪一种（kind），
//     或者三种各做一遍。
//   · 没有「藏起来」（网格还没有这个功能），Blender 跳过藏着的那几处不用。
//   · 没有「活动的那一个」（Blender 的 active element）：隔一个取消从叫的人给的那一个起，没给就从这一种里行号最小的选中的起
//     （同 Blender 没有活动元素时退到「第一个选着的」）。
import type { MeshView } from "../kernel/edit-mesh.ts";
import { asin, cos, hypot } from "../../utilities/exact-math/index.ts";

/** 一张面的法向（BM_face_calc_normal：一圈点的 Newell 法向归一；面积是零 = 0 0 0）。同 dissolve.ts 那一份，这里收 MeshView。 */
export function faceNormal(m: MeshView, f: number): readonly [number, number, number] {
  const P = m.ringPoints(f).map((p) => m.pointAt(p)), n = [0, 0, 0];
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const l = hypot(n[0], n[1], n[2]);
  return l > 0 ? [n[0] / l, n[1] / l, n[2] / l] : [0, 0, 0];
}

export type Kind = "point" | "edge" | "face";
type V3 = readonly [number, number, number];

// ---------- 共用的几问 ----------
/** 挂在这条边上的角（行号升序）= Blender 这条边的 radial 一圈（同 select-walk.ts）。 */
export function edgeLoops(m: MeshView, e: number): number[] {
  const [a, b] = m.edgePoints(e), out = new Set<number>();
  for (const p of [a, b]) for (const c of m.cornersOfPoint(p)) if (m.cornerEdge(c) === e) out.add(c);
  return [...out].sort((x, y) => x - y);
}
/** 所有活着的边 / 面（行号升序）：从所有点推（没有点的边和面不存在）。随整个网格走。 */
export function allEdges(m: MeshView): number[] {
  const s = new Set<number>();
  for (const p of m.allPoints()) for (const e of m.edgesOfPoint(p)) s.add(e);
  return [...s].sort((a, b) => a - b);
}
export function allFaces(m: MeshView): number[] {
  const s = new Set<number>();
  for (const p of m.allPoints()) for (const f of m.facesOfPoint(p)) s.add(f);
  return [...s].sort((a, b) => a - b);
}
export function allOf(m: MeshView, k: Kind): number[] { return k === "point" ? m.allPoints() : k === "edge" ? allEdges(m) : allFaces(m); }
const otherVert = (m: MeshView, e: number, v: number): number => { const [a, b] = m.edgePoints(e); return a === v ? b : a; };

// ---------- 选非流形（edbm_select_non_manifold_exec） ----------
/** BM_vert_is_manifold：散点、挂着裸线或三张面以上的边、三条以上的边界、绕着点的面分成两扇以上 = 不是流形。 */
function vertIsManifold(m: MeshView, v: number): boolean {
  const es = m.edgesOfPoint(v);
  if (!es.length) return false;   // loose vert
  let loopNum = 0, boundaryNum = 0, lFirst = -1;
  for (const e of es) {
    const ls = edgeLoops(m, e);
    if (ls.length === 0 || ls.length > 2) return false;   // 裸线、或三张面以上
    if (m.cornerPoint(ls[0]) === v) loopNum++;
    if (ls.length === 2) { if (m.cornerPoint(ls[1]) === v) loopNum++; }
    else { lFirst = ls[0]; if (++boundaryNum === 3) return false; }
  }
  if (lFirst < 0) lFirst = edgeLoops(m, es[0])[0];
  // 从 lFirst 起绕着点走一扇（BM_vert_step_fan_loop），数走到几个角
  let ePrev = m.cornerEdge(lFirst);
  const start = m.cornerPoint(lFirst) === v ? lFirst : m.nextCorner(lFirst);
  let l = start, region = 0;
  for (;;) {
    region++;
    const eNext = m.cornerEdge(l) === ePrev ? m.cornerEdge(m.prevCorner(l)) : m.cornerEdge(m.prevCorner(l)) === ePrev ? m.cornerEdge(l) : -1;
    if (eNext < 0) break;
    const ls = edgeLoops(m, eNext);
    if (ls.length !== 2) break;
    ePrev = eNext;
    // BM_edge_other_loop(e, l)：l 在 e 上的那个角（l 自己或 l 的前一个）的 radial_next；它的点不是 v 就取它的下一个
    const onE = m.cornerEdge(l) === eNext ? l : m.prevCorner(l), other = ls[0] === onE ? ls[1] : ls[0];
    l = m.cornerPoint(other) === v ? other : m.nextCorner(other);
    if (l === start || region > loopNum) break;   // 绕回起点；走得比这个点上的角还多 = 不是一扇（Blender 那边走不到这里）
  }
  return loopNum === region;
}
/** BM_edge_is_contiguous：两张面、两边的走向对得上（不是一正一反）。 */
function edgeIsContiguous(m: MeshView, e: number): boolean {
  const ls = edgeLoops(m, e);
  return ls.length === 2 && m.cornerPoint(ls[0]) !== m.cornerPoint(ls[1]);
}
export interface NonManifoldOptions { readonly wire: boolean; readonly boundary: boolean; readonly multiFace: boolean; readonly nonContiguous: boolean; readonly verts: boolean }
/** 交回不是流形的点（verts 开时）和边（四种各自开关）。 */
export function selectNonManifold(m: MeshView, o: NonManifoldOptions): { points: number[]; edges: number[] } {
  const points = o.verts ? m.allPoints().filter((v) => !vertIsManifold(m, v)) : [];
  const edges: number[] = [];
  if (o.wire || o.boundary || o.multiFace || o.nonContiguous) {
    for (const e of allEdges(m)) {
      const n = edgeLoops(m, e).length;
      if ((o.wire && n === 0) || (o.boundary && n === 1) || (o.nonContiguous && n === 2 && !edgeIsContiguous(m, e)) || (o.multiFace && n > 2)) edges.push(e);
    }
  }
  return { points, edges };
}

// ---------- 尖锐边（edbm_select_sharp_edges_exec） ----------
/** 正好两张面、两张面的朝向夹角大于 sharpness（弧度）的边。 */
export function selectSharpEdges(m: MeshView, sharpness: number): number[] {
  const limitCos = cos(sharpness), out: number[] = [];
  for (const e of allEdges(m)) {
    const ls = edgeLoops(m, e);
    if (ls.length !== 2) continue;
    const a = faceNormal(m, m.cornerFace(ls[0])), b = faceNormal(m, m.cornerFace(ls[1]));
    if (a[0] * b[0] + a[1] * b[1] + a[2] * b[2] < limitCos) out.push(e);
  }
  return out;
}

// ---------- 随机（edbm_select_random_exec + BLI_array_randomize） ----------
/** Blender 的 RandomNumberGenerator（48 位线性同余，同 drand48）：seed、get_uint32。 */
class Rng48 {
  #x: bigint;
  constructor(seed: number) { this.#x = (BigInt(seed >>> 0) << 16n) | 0x330En; }
  uint32(): number { this.#x = (0x5DEECE66Dn * this.#x + 0xBn) & 0xFFFFFFFFFFFFn; return Number(this.#x >> 17n) >>> 0; }
}
/** 这一种的所有活着的元素照行号排好、用 seed 洗一遍（BLI_rng_shuffle_array），取前 ratio 那么多（向零取整）。 */
export function selectRandom(m: MeshView, kind: Kind, ratio: number, seed: number): number[] {
  const a = allOf(m, kind), n = a.length;
  if (n > 1) {
    const rng = new Rng48(seed);
    for (let i = n - 1; i >= 0; i--) { const j = rng.uint32() % n; if (i !== j) { const t = a[i]; a[i] = a[j]; a[j] = t; } }
  }
  return a.slice(0, Math.trunc(n * Math.fround(ratio))).sort((x, y) => x - y);
}

// ---------- 隔一个取消（walker_deselect_nth） ----------
export interface CheckerInterval { readonly skip: number; readonly nth: number; readonly offset: number }
/** WM_operator_properties_checker_interval_from_op + _test：nth 个留、skip 个去，offset 挪起点（模 nth + skip 取正）。 */
export function checkerTest(p: CheckerInterval, depth: number): boolean {
  const n = p.skip + p.nth, off = ((p.offset % n) + n) % n;
  return p.skip === 0 || (off + depth) % n >= p.skip;   // C 的 % 对负数截断，JS 一样
}
/** 只在选着的那几个里，从 start 起一层一层往外走（Blender 走法的 BREADTH_FIRST），交回每个走到的元素和它的层数（start = 0）。
 *  点 = 顺着边（ConnectedVertex）；边 = 旁边没有别的选着的边时隔着面走（FaceShell，能走边环一样的一排），不然顺着共用的点走（VertShell）；
 *  面 = 隔着边走（Island：每条边只走到 radial 上下一个能走的面，同 Blender）。 */
function walkDepths(m: MeshView, kind: Kind, start: number, sel: ReadonlySet<number>): Map<number, number> {
  const depth = new Map<number, number>([[start, 0]]), queue = [start];
  const visit = (x: number, d: number) => { if (!depth.has(x) && sel.has(x)) { depth.set(x, d); queue.push(x); } };
  let faceShell = false;
  if (kind === "edge") {
    faceShell = true;
    for (const v of m.edgePoints(start)) for (const e2 of m.edgesOfPoint(v)) if (e2 !== start && sel.has(e2)) faceShell = false;   // bm_edge_is_select_isolated
  }
  for (let qi = 0; qi < queue.length; qi++) {
    const x = queue[qi], d = depth.get(x)! + 1;
    if (kind === "point") for (const e of m.edgesOfPoint(x)) visit(otherVert(m, e, x), d);
    else if (kind === "edge") {
      if (!faceShell) for (const v of m.edgePoints(x)) for (const e2 of m.edgesOfPoint(v)) visit(e2, d);
      else for (const l of edgeLoops(m, x)) for (const c of m.ringCorners(m.cornerFace(l))) { const e2 = m.cornerEdge(c); if (e2 !== x) visit(e2, d); }
    } else {
      for (const c of m.ringCorners(x)) {
        const ls = edgeLoops(m, m.cornerEdge(c)), i = ls.indexOf(c);
        for (let k = 1; k < ls.length; k++) {   // l_radial_iter = l_iter->radial_next ... 直到绕回自己
          const f = m.cornerFace(ls[(i + k) % ls.length]);
          if (!sel.has(f) || f === x || depth.has(f)) continue;
          visit(f, d); break;
        }
      }
    }
  }
  return depth;
}
/** 交回要拿掉的（层数不合 checker 的）。sel = 这一种现在选着的；start 必须在 sel 里。 */
export function checkerDeselect(m: MeshView, kind: Kind, start: number, sel: ReadonlySet<number>, p: CheckerInterval): number[] {
  const out: number[] = [];
  for (const [x, d] of walkDepths(m, kind, start, sel)) if (!checkerTest(p, d)) out.push(x);
  return out.sort((a, b) => a - b);
}

// ---------- 镜像选（EDBM_select_mirrored，不用拓扑镜像） ----------
/** Blender 的 BM_SEARCH_MAXDIST_MIRR：镜过去的位置和最近的点差这么多以内才算对上（米）。 */
export const MIRROR_MAX_DIST = 0.00002;
/** 每个点镜过去（axis 那一格取反）最近的点，差 MIRROR_MAX_DIST 以内才算；对不上 = -1。格子查，格子边长 = MIRROR_MAX_DIST。 */
function mirrorTable(m: MeshView, axis: 0 | 1 | 2): (v: number) => number {
  const pts = m.allPoints(), h = MIRROR_MAX_DIST, grid = new Map<string, number[]>();
  const key = (x: number, y: number, z: number) => `${x},${y},${z}`;
  for (const p of pts) { const q = m.pointAt(p), k = key(Math.floor(q[0] / h), Math.floor(q[1] / h), Math.floor(q[2] / h)); (grid.get(k) ?? grid.set(k, []).get(k)!).push(p); }
  const memo = new Map<number, number>();
  return (v) => {
    const got = memo.get(v);
    if (got !== undefined) return got;
    const q = m.pointAt(v), co: [number, number, number] = [q[0], q[1], q[2]];
    co[axis] = -co[axis];
    const cx = Math.floor(co[0] / h), cy = Math.floor(co[1] / h), cz = Math.floor(co[2] / h);
    let best = -1, bestD = Infinity;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      for (const p of grid.get(key(cx + dx, cy + dy, cz + dz)) ?? []) {
        const r = m.pointAt(p), dx0 = r[0] - co[0], dy0 = r[1] - co[1], dz0 = r[2] - co[2], d = dx0 * dx0 + dy0 * dy0 + dz0 * dz0;
        if (d < bestD || (d === bestD && p < best)) { bestD = d; best = p; }
      }
    }
    const out = best >= 0 && bestD < h * h ? best : -1;
    memo.set(v, out);
    return out;
  };
}
/** 每一种选着的元素的镜像（EDBM_verts_mirror_get / _get_edge / _get_face），交回镜到的和镜不到的个数。 */
export function selectMirror(m: MeshView, axis: 0 | 1 | 2, sel: { readonly points: readonly number[]; readonly edges: readonly number[]; readonly faces: readonly number[] }):
  { points: number[]; edges: number[]; faces: number[]; mirrored: number; failed: number } {
  const mir = mirrorTable(m, axis);
  let mirrored = 0, failed = 0;
  const points = new Set<number>(), edges = new Set<number>(), faces = new Set<number>();
  for (const v of sel.points) { const w = mir(v); if (w >= 0) { points.add(w); mirrored++; } else failed++; }
  for (const e of sel.edges) {
    const [a, b] = m.edgePoints(e), ma = mir(a), mb = mir(b);
    const got = ma >= 0 && mb >= 0 && ma !== mb ? (m.edgeRowsOfPair(ma, mb)[0] ?? -1) : -1;
    if (got >= 0) { edges.add(got); mirrored++; } else failed++;
  }
  for (const f of sel.faces) {
    const ring = m.ringPoints(f).map(mir);
    let got = -1;
    if (ring.every((x) => x >= 0)) {   // BM_face_exists：这一圈点上有没有一张面正好是这一圈（不看起点和走向）
      const want = new Set(ring);
      if (want.size === ring.length) for (const g of m.facesOfPoint(ring[0])) { const r = m.ringPoints(g); if (r.length === ring.length && r.every((x) => want.has(x))) { got = g; break; } }
    }
    if (got >= 0) { faces.add(got); mirrored++; } else failed++;
  }
  const s = (x: Set<number>) => [...x].sort((a, b) => a - b);
  return { points: s(points), edges: s(edges), faces: s(faces), mirrored, failed };
}

/** 面的法向量是单位长（faceNormal）；这里给别的文件用的一个小工具：两单位向量的夹角（angle_normalized_v3v3 的数值稳的写法）。 */
export function angleNormalized(a: V3, b: V3): number {
  const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  if (d >= 0) return 2 * asin(Math.min(1, hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 2));
  return Math.PI - 2 * asin(Math.min(1, hypot(a[0] + b[0], a[1] + b[1], a[2] + b[2]) / 2));
}
