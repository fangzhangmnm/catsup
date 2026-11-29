// src/utilities/geometry/triangulate.ts —— 凹的面切三角：耳切（vendored earcut）起步，再按空圆准则翻对角线 = 约束 Delaunay（没有能避免的细长条）。
// created 2026-11-28 by Claude Fable 5.2（上岸表第 54 件，user 11-28「catsup 清扫新的线对老内核的依赖」）。
// 新的线自己的这一份：以前借老的 src/format/triangulate.ts，它带进老内核的 geom.ts / cdt.ts / exact/*（原生的开方，两个世界共用所以谁也改不了）。
//   算法照老的（earcut + Lawson 翻边，user 2026-10-27「能不能用一个更均匀，regular的triangulation」），和老的差三处：
//   · 开方从数学小库拿（每台机器每一位都一样）；定向判定用数学小库里精确的 orient2dD；
//   · 不自己求平面：法向由叫的人给（面几何手里已经有 Newell 法向），所以没有「一圈点求平面」「规范化符号再翻回来」那两步；
//   · 只有一个环，没有洞（新的线的面带洞以后怎么切，那时候再定，不在这里留口）。
// 只给同一个小库的 ./ring.ts（ringTriangles）用，不从小库的口（./index.ts）开出去：三角形只进显示和能吸的样子，不进文件、不进命令。
// 2026-11-28 edited by Claude Fable 5.2（上岸表第 62 件）：从 src/freeform/kernel/triangulate.ts 原样搬来，算法没动，只改了 import 的路径。
import earcut from "../../vendor/earcut/earcut.js";
import { hypot } from "../exact-math/index.ts";
import { orient2dD, planeBasis, type Pt } from "../exact-math/vec3.ts";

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

/**
 * Lawson 翻边：反复把「不是约束边、两侧三角形的并是严格凸四边形、不满足空圆准则」的对角线翻过来，直到没有可翻的。
 * q = 压平的点；tris = 下标三元组；constrained = 不许翻的边（键 = 小下标-大下标）。边按键排序扫 = 结果和输入的次序无关地确定。
 */
export function delaunayFlips(q: readonly Pt[], tris: readonly Tri[], constrained: ReadonlySet<string>): Tri[] {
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
      if (orient2dD(q[a], q[b], q[c]) * orient2dD(q[a], q[b], q[d]) >= 0) continue;
      if (orient2dD(q[c], q[d], q[a]) * orient2dD(q[c], q[d], q[b]) >= 0) continue;
      if (inCircle(q[a], q[b], q[c], q[d]) <= 0) continue;
      // 翻：ab → cd，两侧三角形的绕向和原来一样
      const o = orient2dD(q[ta[0]], q[ta[1]], q[ta[2]]);
      const mk = (x: number, y: number, z: number): Tri => (orient2dD(q[x], q[y], q[z]) === o ? [x, y, z] : [x, z, y]);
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
