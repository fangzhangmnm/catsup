// test/spatial-index-kit.ts —— 点边空间索引的笨办法和样本（BRep 工单第 33 刀）。created 2026-12-23 by Claude Code。
// 笨办法 = 逐个过全部元素，距离用整数精确地比（BigInt），不读 src/ 里的树。test/spatial-index.test.ts 和 experiments/20261223-brep-spatial-index 共用。
export type P3 = readonly [number, number, number];
export type Seg = readonly [P3, P3];
type B3 = readonly [bigint, bigint, bigint];
const big = (p: P3): B3 => [BigInt(p[0]), BigInt(p[1]), BigInt(p[2])];
const sub = (a: B3, b: B3): B3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: B3, b: B3): bigint => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: B3, b: B3): B3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** 点 p 到闭线段 ab 的距离平方 ≤ dd 吗（ab 可以缩成一点）。 */
function pointNear(p: B3, a: B3, b: B3, dd: bigint): boolean {
  const u = sub(b, a), w = sub(p, a), s = dot(w, u), l = dot(u, u);
  if (s <= 0n) return dot(w, w) <= dd;
  if (s >= l) { const v = sub(p, b); return dot(v, v) <= dd; }
  const c = cross(w, u);
  return dot(c, c) <= dd * l;
}
/** 两条闭线段（都可以缩成一点）的距离平方 ≤ dd 吗。整数坐标，精确。 */
export function segmentsNear(s: Seg, t: Seg, dd: bigint): boolean {
  const a = big(s[0]), b = big(s[1]), c = big(t[0]), d = big(t[1]);
  if (pointNear(a, c, d, dd) || pointNear(b, c, d, dd) || pointNear(c, a, b, dd) || pointNear(d, a, b, dd)) return true;
  // 最近的一对都在里面 = 公垂线的两只脚都落在线段内
  const u = sub(b, a), v = sub(d, c), w = sub(c, a), n = cross(u, v), nn = dot(n, n);
  if (nn === 0n) return false;
  const x = dot(cross(w, v), n), y = dot(cross(w, u), n);
  if (x < 0n || x > nn || y < 0n || y > nn) return false;
  const h = dot(w, n);
  return h * h <= dd * nn;
}

/** 一份线框：点、边（两头的点的行号）。 */
export interface Wires { readonly points: P3[]; readonly edges: (readonly [number, number])[] }
export const segmentOf = (w: Wires, e: number): Seg => [w.points[w.edges[e][0]], w.points[w.edges[e][1]]];
const whole = (x: number): number => Math.round(x);

/** 对照用的几种样子（格 = 1 µm）。n = 大约几条边。 */
export const SCENES: Readonly<Record<string, (n: number, rnd: () => number) => Wires>> = {
  /** 一排排横平竖直的方盒子。 */
  "axis-aligned boxes": (n) => {
    const w: Wires = { points: [], edges: [] }, side = Math.ceil(Math.cbrt(n / 12));
    for (let i = 0; i < side ** 3; i++) {
      const at = w.points.length, o = [i % side, Math.floor(i / side) % side, Math.floor(i / side / side)].map((k) => 1_500_000 * k);
      for (let c = 0; c < 8; c++) w.points.push([o[0] + (c & 1) * 1_000_000, o[1] + ((c >> 1) & 1) * 1_000_000, o[2] + (c >> 2) * 1_000_000]);
      for (let c = 0; c < 8; c++) for (const bit of [1, 2, 4]) if (!(c & bit)) w.edges.push([at + c, at + (c | bit)]);
    }
    return w;
  },
  /** 一排斜的平行长边：长 10 米，隔 5 毫米。 */
  "slanted parallel long edges": (n) => {
    const w: Wires = { points: [], edges: [] };
    for (let i = 0; i < n; i++) { w.points.push([5000 * i, 0, 0], [5000 * i + 6_000_000, 7_000_000, 3_900_000]); w.edges.push([2 * i, 2 * i + 1]); }
    return w;
  },
  /** 斜着的格栅：两个方向的长边在两层上，层距 1 厘米。 */
  "slanted lattice": (n) => {
    const w: Wires = { points: [], edges: [] }, half = n >> 1;
    for (let i = 0; i < n; i++) {
      const k = 20_000 * (i % half), up = i < half ? 0 : 10_000, x = i < half ? 5_000_000 : -5_000_000;
      w.points.push([k, 0, up], [k + x, 5_000_000, up]); w.edges.push([2 * i, 2 * i + 1]);
    }
    return w;
  },
  /** 方向杂乱的长边穿插在 4 米见方里。 */
  "tangled long edges": (n, rnd) => {
    const w: Wires = { points: [], edges: [] }, p = (): P3 => [whole(rnd() * 4e6), whole(rnd() * 4e6), whole(rnd() * 4e6)];
    for (let i = 0; i < n; i++) { w.points.push(p(), p()); w.edges.push([2 * i, 2 * i + 1]); }
    return w;
  },
  /** 曲面上的三角网：短边，朝各个方向。 */
  "short edges on a curved surface": (n) => {
    const w: Wires = { points: [], edges: [] }, side = Math.ceil(Math.sqrt(n / 3));
    for (let j = 0; j <= side; j++) for (let i = 0; i <= side; i++) w.points.push([20_000 * i, 20_000 * j, whole(300_000 * Math.sin(i / 9) * Math.cos(j / 7))]);
    const at = (i: number, j: number): number => j * (side + 1) + i;
    for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) w.edges.push([at(i, j), at(i + 1, j)], [at(i, j), at(i, j + 1)], [at(i, j), at(i + 1, j + 1)]);
    return w;
  },
  /** 蹭线：同一处来回叠很多条几乎重合的短线（差几格到几十格）。 */
  "rubbed strokes": (n, rnd) => {
    const w: Wires = { points: [], edges: [] };
    for (let i = 0; i < n; i++) {
      const s = whole(rnd() * 400_000), l = whole(50_000 + rnd() * 100_000), j = (): number => whole((rnd() - 0.5) * 60);
      w.points.push([s + j(), s + j(), j()], [s + l + j(), s + l + j(), j()]); w.edges.push(rnd() < 0.5 ? [2 * i, 2 * i + 1] : [2 * i + 1, 2 * i]);
    }
    return w;
  },
};
