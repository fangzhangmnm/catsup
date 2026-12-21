// src/utilities/geometry/triangulate.ts —— 凹的面切三角：耳切（vendored earcut）起步，再按空圆准则翻对角线 = 约束 Delaunay（没有能避免的细长条）。
// created 2026-11-28 by Claude Fable 5.2（上岸表第 54 件，user 11-28「catsup 清扫新的线对老内核的依赖」）。
// 新的线自己的这一份：以前借老的 src/format/triangulate.ts，它带进老内核的 geom.ts / cdt.ts / exact/*（原生的开方，两个世界共用所以谁也改不了）。
//   算法照老的（earcut + Lawson 翻边，user 2026-10-27「能不能用一个更均匀，regular的triangulation」），和老的差三处：
//   · 开方从数学小库拿（每台机器每一位都一样）；定向判定用数学小库里精确的 orient2dD；
//   · 不自己求平面：法向由叫的人给（面几何手里已经有 Newell 法向），所以没有「一圈点求平面」「规范化符号再翻回来」那两步；
//   · mesh 的 ringTriangles 走原来的单圈入口；带平面和洞的入口走保角的耳切（BRep 第 11 刀）。
// 2026-11-28 edited by Claude Fable 5.2（上岸表第 62 件）：从 src/freeform/kernel/triangulate.ts 原样搬来，算法没动，只改了 import 的路径。
import earcut from "../../vendor/earcut/earcut.js";
import { hypot } from "../exact-math/index.ts";
import { len3, normalize3, orient2dD, planeBasis, type Pt } from "../exact-math/vec3.ts";

type Tri = [number, number, number];
const key = (a: number, b: number): string => (a < b ? `${a}-${b}` : `${b}-${a}`);
/** 翻边最多扫这么多轮（数值退化时不死循环）。 */
const PASSES = 64;

/**
 * 一个环（P 里前 m 个点，三个数一个点，米）沿单位法向 n 压平了切三角：环上的位置三个一组写进 out，交回三角形个数。
 * 绕向不保证（叫的人自己对着法向摆）。切不出来（压平之后面积是零之类）= 0。
 */
export function triangulateRing(P: ArrayLike<number>, m: number, n: ArrayLike<number>, out: Int32Array | number[]): number {
  if (m < 3) return 0;
  const { u, v } = planeBasis({ n: { x: n[0], y: n[1], z: n[2] }, d: 0 });
  const flat: number[] = [], q: Pt[] = [];
  for (let i = 0; i < m; i++) {
    const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2];
    const a = x * u.x + y * u.y + z * u.z, b = x * v.x + y * v.y + z * v.z;
    flat.push(a, b); q.push({ x: a, y: b });
  }
  const ear = earcut(flat, null, 2);
  const tris: Tri[] = [];
  for (let i = 0; i + 2 < ear.length; i += 3) tris.push([ear[i], ear[i + 1], ear[i + 2]]);
  const ringEdges = new Set<string>();
  for (let i = 0; i < m; i++) ringEdges.add(key(i, (i + 1) % m));
  const done = delaunayFlips(q, tris, ringEdges);
  for (let i = 0; i < done.length; i++) { out[3 * i] = done[i][0]; out[3 * i + 1] = done[i][1]; out[3 * i + 2] = done[i][2]; }
  return done.length;
}

type GridVector = readonly [bigint, bigint, bigint];
type Orientation = (a: number, b: number, c: number) => number;

const crossGrid = ([a, b, c]: GridVector, [x, y, z]: GridVector): GridVector =>
  [b * z - c * y, c * x - a * z, a * y - b * x];
const dotGrid = ([a, b, c]: GridVector, [x, y, z]: GridVector): bigint => a * x + b * y + c * z;
const inDouble = ([x, y, z]: GridVector) => ({ x: Number(x), y: Number(y), z: Number(z) });

function gcd(a: bigint, b: bigint): bigint {
  while (b !== 0n) [a, b] = [b, a % b];
  return a < 0n ? -a : a;
}

function primitive([x, y, z]: GridVector): GridVector {
  const d = gcd(gcd(x, y), z);
  return d ? [x / d, y / d, z / d] : [0n, 0n, 0n];
}

function gridDifference(p: ArrayLike<number>, to: number, from: number): GridVector {
  return [BigInt(p[to] - p[from]), BigInt(p[to + 1] - p[from + 1]), BigInt(p[to + 2] - p[from + 2])];
}

/**
 * 按存着的平面投影、切外圈和洞。P 的前 m 个三元组和 plane 的三个三元组都是整数格。
 * holes 给 P 中各洞首的相对角下标（不乘 3）；planeOffset 指向 plane 中这张面的第一个数。
 * out 至少容纳 3 × (m + 2h − 2) 个下标。真桥两侧、缝的各次经过都有不同下标。
 * 切不全时回 0，不交部分覆盖。normal 随外圈的绕向，原始三维位置由调用者保留。
 */
export function planarFaceTriangles(
  P: ArrayLike<number>, m: number, holes: readonly number[], plane: ArrayLike<number>, planeOffset: number,
  out: Int32Array, normal: Float64Array,
): number {
  normal.fill(0);
  if (m < 3) return 0;
  const nGrid = primitive(crossGrid(gridDifference(plane, planeOffset + 3, planeOffset), gridDifference(plane, planeOffset + 6, planeOffset)));
  const n = normalize3(inDouble(nGrid));
  const [nx, ny, nz] = nGrid;
  // 整数正交基保住斜面上的共线关系。最不平行的轴起基，与 planeBasis 取向相同。
  const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
  const seed: GridVector = ax <= ay && ax <= az ? [1n, 0n, 0n] : ay <= az ? [0n, 1n, 0n] : [0n, 0n, 1n];
  const u = primitive(crossGrid(nGrid, seed));
  if (!u.some((v) => v !== 0n)) return 0;
  const v = primitive(crossGrid(nGrid, u));
  const uLen = len3(inDouble(u)), vLen = len3(inDouble(v));
  const flat: number[] = [], metric: Pt[] = [], exact: (readonly [bigint, bigint])[] = [];
  for (let i = 0; i < m; i++) {
    const p = gridDifference(P, 3 * i, 0);
    const x = dotGrid(p, u), y = dotGrid(p, v);
    exact.push([x, y]);
    flat.push(Number(x), Number(y));
    // 翻边的空圆准则用单位基的实际距离。
    metric.push({ x: Number(x) / uLen, y: Number(y) / vLen });
  }
  const orient: Orientation = (a, b, c) => {
    const [ax, ay] = exact[a], [bx, by] = exact[b], [cx, cy] = exact[c];
    const det = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    return det > 0n ? 1 : det < 0n ? -1 : 0;
  };

  const ends = [...holes, m];
  let winding: -1 | 0 | 1 = 0;
  let tris: Tri[] = [];
  // 改变耳切搭临时桥的方向，避开某个方向恰好穿过多圈共线角的情况。
  // 剪切和旋转都保绕向，精确的定向与实际距离仍从同一份正交投影取。
  const charts = [
    () => flat,
    () => alternateChart(exact, 1, 1, 0, 1),
    () => alternateChart(exact, 1, -1, 0, 1),
    () => alternateChart(exact, 1, 0, 1, 1),
    () => alternateChart(exact, -1, 0, 0, -1),
    () => alternateChart(exact, 0, 1, -1, 0),
  ];
  for (const chart of charts) {
    const ear = earcut(chart(), holes, 2, true);
    if (ear.length !== 3 * (m + 2 * holes.length - 2)) continue;
    tris = [];
    for (let i = 0; i < ear.length; i += 3) tris.push([ear[i], ear[i + 1], ear[i + 2]]);
    winding = boundaryWinding(tris, ends, orient);
    if (winding) break;
  }
  if (!winding) return 0;
  const ringEdges = new Set<string>();
  let start = 0;
  for (const end of ends) {
    for (let i = start; i < end; i++) ringEdges.add(key(i, i + 1 === end ? start : i + 1));
    start = end;
  }
  const done = delaunayFlips(metric, tris, ringEdges, orient);
  normal[0] = winding * n.x; normal[1] = winding * n.y; normal[2] = winding * n.z;
  for (let i = 0; i < done.length; i++) {
    const [a, b, c] = done[i];
    out[3 * i] = a;
    out[3 * i + 1] = winding > 0 ? b : c;
    out[3 * i + 2] = winding > 0 ? c : b;
  }
  return done.length;
}

function alternateChart(
  points: readonly (readonly [bigint, bigint])[], a: number, b: number, c: number, d: number,
): number[] {
  const ax = BigInt(a), bx = BigInt(b), ay = BigInt(c), by = BigInt(d);
  return points.flatMap(([x, y]) => [Number(ax * x + bx * y), Number(ay * x + by * y)]);
}

const directed = (a: number, b: number): string => `${a}:${b}`;

/** 同向且非退化的三角形，抵消内部边后应恰好剩下每圈的有向真边。
 *  检查的是角下标；即使同一点走两次，也不能用另一侧的角来代。 */
function boundaryWinding(tris: readonly Tri[], ends: readonly number[], orient: Orientation): -1 | 0 | 1 {
  const edges = new Map<string, string>();
  for (const [a, b, c] of tris) {
    if (orient(a, b, c) <= 0) return 0;
    const ab = directed(a, b), bc = directed(b, c), ca = directed(c, a);
    if (edges.has(ab) || edges.has(bc) || edges.has(ca)) return 0;
    edges.set(ab, directed(b, a));
    edges.set(bc, directed(c, b));
    edges.set(ca, directed(a, c));
  }
  const winding = edges.has(directed(0, 1)) ? 1 : -1;
  let start = 0;
  for (const end of ends) {
    for (let i = start; i < end; i++) {
      const j = i + 1 === end ? start : i + 1;
      const edge = winding > 0 ? directed(i, j) : directed(j, i);
      const reverse = edges.get(edge);
      if (reverse === undefined || edges.has(reverse)) return 0;
      edges.delete(edge);
    }
    start = end;
  }
  for (const [edge, reverse] of edges) {
    if (!edges.delete(reverse)) return 0;
    edges.delete(edge);
  }
  return winding;
}

/**
 * Lawson 翻边：反复把「不是约束边、两侧三角形的并是严格凸四边形、不满足空圆准则」的对角线翻过来，直到没有可翻的。
 * q = 压平的点；tris = 下标三元组；constrained = 不许翻的边（键 = 小下标-大下标）。边按键排序扫 = 结果和输入的次序无关地确定。
 */
export function delaunayFlips(
  q: readonly Pt[], tris: readonly Tri[], constrained: ReadonlySet<string>,
  orient: Orientation = (a, b, c) => orient2dD(q[a], q[b], q[c]),
): Tri[] {
  const T: Tri[] = tris.map((t) => [t[0], t[1], t[2]]);
  for (let pass = 0; pass < PASSES; pass++) {
    const byEdge = new Map<string, number[]>();
    T.forEach((t, ti) => { for (let i = 0; i < 3; i++) { const k = key(t[i], t[(i + 1) % 3]); const l = byEdge.get(k); if (l) l.push(ti); else byEdge.set(k, [ti]); } });
    let flipped = false;
    for (const k of [...byEdge.keys()].sort()) {
      if (constrained.has(k)) continue;
      const owners = byEdge.get(k)!;
      if (owners.length !== 2) continue;
      const ta = T[owners[0]], tb = T[owners[1]];
      const [a, b] = k.split("-").map(Number);
      const c = ta.find((x) => x !== a && x !== b), d = tb.find((x) => x !== a && x !== b);
      if (c === undefined || d === undefined || c === d) continue;
      // 四边形 a-c-b-d 要严格凸（不然翻了会叠）：c、d 在 ab 两侧，a、b 在 cd 两侧
      if (orient(a, b, c) * orient(a, b, d) >= 0) continue;
      if (orient(c, d, a) * orient(c, d, b) >= 0) continue;
      if (inCircle(q[a], q[b], q[c], q[d]) <= 0) continue;
      // 翻：ab → cd，两侧三角形的绕向和原来一样
      const o = orient(ta[0], ta[1], ta[2]);
      const mk = (x: number, y: number, z: number): Tri => (orient(x, y, z) === o ? [x, y, z] : [x, z, y]);
      T[owners[0]] = mk(c, d, a);
      T[owners[1]] = mk(c, d, b);
      flipped = true;
      break;   // 这条边和四条外边的索引都变了：重建索引再扫
    }
    if (!flipped) return T;
  }
  return T;
}

/** d 在过 a、b、c 的圆里 = 正；圆上、圆外 = 0。按 |abc| 的尺度归一（不随单位变），带 1e-9 的余量：共圆（矩形的两条对角线）不来回翻。 */
function inCircle(a: Pt, b: Pt, c: Pt, d: Pt): number {
  const ax = a.x - d.x, ay = a.y - d.y, bx = b.x - d.x, by = b.y - d.y, cx = c.x - d.x, cy = c.y - d.y;
  const det = (ax * ax + ay * ay) * (bx * cy - cx * by) - (bx * bx + by * by) * (ax * cy - cx * ay) + (cx * cx + cy * cy) * (ax * by - bx * ay);
  const o = orient2dD(a, b, c);
  const scale = (ax * ax + ay * ay + bx * bx + by * by + cx * cx + cy * cy) * hypot(bx - ax, by - ay) * hypot(cx - ax, cy - ay);
  const rel = scale > 0 ? det / scale : 0;
  return o > 0 ? (rel > 1e-9 ? rel : 0) : o < 0 ? (-rel > 1e-9 ? -rel : 0) : 0;
}
