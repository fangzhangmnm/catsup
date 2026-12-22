// 视线查询原型：点、边、面离光标多远（圈半径为 1）的精确判定，和「逐个过全部元素」。全扫和各棵树的叶子叫的是同一份函数，结果逐位一样。
// Claude Opus 5.6 · 2026-12-21
import type { Model } from "./model.ts";
import { NEAR, type Query } from "./view.ts";

/** 屏幕上一段（圈半径为 1、光标在原点）离原点的距离平方；整段在圈的外接方框一侧 = Infinity。 */
export function segXY(x0: number, y0: number, x1: number, y1: number): number {
  if ((x0 > 1 && x1 > 1) || (x0 < -1 && x1 < -1) || (y0 > 1 && y1 > 1) || (y0 < -1 && y1 < -1)) return Infinity;
  const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy, s = -(x0 * dx + y0 * dy);
  if (s <= 0) return x0 * x0 + y0 * y0;
  if (s >= l2) return x1 * x1 + y1 * y1;
  const c = x0 * dy - y0 * dx; return (c * c) / l2;
}
/** 空间里一段：先裁掉近平面前面的，再照上面算。 */
export function seg(a0: number, b0: number, w0: number, a1: number, b1: number, w1: number, near: number): number {
  if (w0 >= near) {
    if (w1 >= near) return segXY(a0 / w0, b0 / w0, a1 / w1, b1 / w1);
    const t = (near - w0) / (w1 - w0); return segXY(a0 / w0, b0 / w0, (a0 + t * (a1 - a0)) / near, (b0 + t * (b1 - b0)) / near);
  }
  if (w1 < near) return Infinity;
  const t = (near - w0) / (w1 - w0); return segXY((a0 + t * (a1 - a0)) / near, (b0 + t * (b1 - b0)) / near, a1 / w1, b1 / w1);
}

/** 一次查询的结果。每样 = 编号；命中的面另记「中心线打中它的深度」（没打中 = NaN）。 */
export class Hits {
  readonly points: Int32Array; readonly edges: Int32Array; readonly faces: Int32Array;
  np = 0; ne = 0; nf = 0;
  readonly #sp: Int32Array; readonly #sf: Int32Array; #now = 0;
  constructor(m: Model) { this.points = new Int32Array(m.np); this.edges = new Int32Array(m.ne); this.faces = new Int32Array(m.nf); this.#sp = new Int32Array(m.np); this.#sf = new Int32Array(m.nf); }
  start(): void { this.np = this.ne = this.nf = 0; this.#now++; }
  point(i: number): void { if (this.#sp[i] !== this.#now) { this.#sp[i] = this.#now; this.points[this.np++] = i; } }
  edge(i: number): void { this.edges[this.ne++] = i; }
  face(i: number): void { if (this.#sf[i] !== this.#now) { this.#sf[i] = this.#now; this.faces[this.nf++] = i; } }
}

/**
 * 面不经过边也碰到圈的两种情形（推导见 README「面怎么找」）：
 *   ① 中心线在 near 之后打中它（距离 0）；② 只有透视有：它的平面在近平面上那个小圆里露出一条，离中心最近的那一点 W 在面里（距离 = |W|）。
 * hit(片) 交回距离的平方（没有 = Infinity），depth = 中心线打中时的深度。
 */
export class PieceTest {
  readonly m: Model; q!: Query; depth = NaN;
  #n = 0; #c = [0, 0, 0]; #reach = 0;
  constructor(m: Model) { this.m = m; }
  set(q: Query): void {
    this.q = q; this.#n = q.m[NEAR];
    if (q.persp) { this.#c = [q.O[0] + this.#n * q.D[0], q.O[1] + this.#n * q.D[1], q.O[2] + this.#n * q.D[2]]; this.#reach = this.#n * Math.hypot(q.U[0], q.U[1], q.U[2]); }
  }
  /** a、b 上的平行投影里，原点在不在这一片凸多边形里（同一条边从两边问，叉积严格反号，相邻两片之间不漏）。 */
  axis(k: number): boolean {
    const { P, pieceStart, pieceVert } = this.m, q = this.q.m, s = pieceStart[k], n = pieceStart[k + 1];
    let i = 3 * pieceVert[n - 1], a = q[0] * P[i] + q[1] * P[i + 1] + q[2] * P[i + 2] + q[3], b = q[4] * P[i] + q[5] * P[i + 1] + q[6] * P[i + 2] + q[7], pos = false, neg = false;
    for (let j = s; j < n; j++) {
      i = 3 * pieceVert[j]; const a1 = q[0] * P[i] + q[1] * P[i + 1] + q[2] * P[i + 2] + q[3], b1 = q[4] * P[i] + q[5] * P[i + 1] + q[6] * P[i + 2] + q[7], c = a * b1 - a1 * b;
      if (c > 0) pos = true; else if (c < 0) neg = true;
      if (pos && neg) return false;
      a = a1; b = b1;
    }
    return true;
  }
  hit(k: number): number {
    this.depth = NaN;
    if (this.axis(k)) { const s = this.deep(this.m.pieceFace[k]); if (s >= this.#n) { this.depth = s; return 0; } }
    return this.q.persp ? this.rim(k) : Infinity;
  }
  /** 中心线打中这张面的平面的深度（平行 = NaN）。 */
  deep(f: number): number {
    const { plane } = this.m, { O, D } = this.q, x = plane[4 * f], y = plane[4 * f + 1], z = plane[4 * f + 2], den = x * D[0] + y * D[1] + z * D[2];
    return den === 0 ? NaN : (plane[4 * f + 3] - (x * O[0] + y * O[1] + z * O[2])) / den;
  }
  rim(k: number): number {
    const { plane, P, pieceStart, pieceVert, pieceFace } = this.m, f = 4 * pieceFace[k], x = plane[f], y = plane[f + 1], z = plane[f + 2], c = this.#c;
    const h = plane[f + 3] - (x * c[0] + y * c[1] + z * c[2]);
    if (Math.abs(h) > this.#reach) return Infinity;
    const { U, V } = this.q, u = x * U[0] + y * U[1] + z * U[2], v = x * V[0] + y * V[1] + z * V[2], l2 = u * u + v * v, d2 = (h * h) / l2 / (this.#n * this.#n);
    if (!(d2 <= 1)) return Infinity;
    const a = (h * u) / l2, b = (h * v) / l2, w = [c[0] + a * U[0] + b * V[0], c[1] + a * U[1] + b * V[1], c[2] + a * U[2] + b * V[2]];
    // 去掉法向最大的那根轴，看 W 在不在里面
    const X = Math.abs(x), Y = Math.abs(y), Z = Math.abs(z), i0 = X >= Y && X >= Z ? 1 : 0, i1 = Z > X && Z > Y ? 1 : 2, s = pieceStart[k], n = pieceStart[k + 1];
    let i = 3 * pieceVert[n - 1], p = P[i + i0] - w[i0], r = P[i + i1] - w[i1], pos = false, neg = false;
    for (let j = s; j < n; j++) {
      i = 3 * pieceVert[j]; const p1 = P[i + i0] - w[i0], r1 = P[i + i1] - w[i1], e = p * r1 - p1 * r;
      if (e > 0) pos = true; else if (e < 0) neg = true;
      if (pos && neg) return Infinity;
      p = p1; r = r1;
    }
    return d2;
  }
}

/** 逐个过全部元素。先把所有的点变换一遍（每个点只算一次），再过边，再过面的碎片。 */
export class FullScan {
  readonly m: Model; readonly hits: Hits; readonly pt: PieceTest;
  readonly a: Float64Array; readonly b: Float64Array; readonly w: Float64Array; readonly x: Float64Array; readonly y: Float64Array;
  constructor(m: Model) { this.m = m; this.hits = new Hits(m); this.pt = new PieceTest(m); const n = m.P.length / 3; this.a = new Float64Array(n); this.b = new Float64Array(n); this.w = new Float64Array(n); this.x = new Float64Array(n); this.y = new Float64Array(n); }
  run(Q: Query): Hits {
    const { m, hits, a, b, w, x, y, pt } = this, { P, E, np, ne, edgeFace, edgeFaceStart, pieceStart, pieceVert, pieceFace } = m, q = Q.m, near = q[NEAR], n = P.length / 3;
    const q0 = q[0], q1 = q[1], q2 = q[2], q3 = q[3], q4 = q[4], q5 = q[5], q6 = q[6], q7 = q[7], q8 = q[8], q9 = q[9], q10 = q[10], q11 = q[11];
    hits.start(); pt.set(Q);
    for (let i = 0, k = 0; i < n; i++, k += 3) {
      const X = P[k], Y = P[k + 1], Z = P[k + 2], ai = q0 * X + q1 * Y + q2 * Z + q3, bi = q4 * X + q5 * Y + q6 * Z + q7, wi = q8 * X + q9 * Y + q10 * Z + q11;
      a[i] = ai; b[i] = bi; w[i] = wi;
      if (wi >= near) { const xi = ai / wi, yi = bi / wi; x[i] = xi; y[i] = yi; if (i < np && xi * xi + yi * yi <= 1) hits.point(i); }
    }
    for (let e = 0; e < ne; e++) {
      const i = E[2 * e], j = E[2 * e + 1], d = w[i] >= near && w[j] >= near ? segXY(x[i], y[i], x[j], y[j]) : seg(a[i], b[i], w[i], a[j], b[j], w[j], near);
      if (d <= 1) { hits.edge(e); for (let k = edgeFaceStart[e]; k < edgeFaceStart[e + 1]; k++) hits.face(edgeFace[k]); }
    }
    for (let k = 0; k < pieceFace.length; k++) {
      const s = pieceStart[k], t = pieceStart[k + 1]; let i = pieceVert[t - 1], pos = false, neg = false;
      for (let j = s; j < t; j++) { const i1 = pieceVert[j], c = a[i] * b[i1] - a[i1] * b[i]; if (c > 0) pos = true; else if (c < 0) neg = true; if (pos && neg) break; i = i1; }
      if (!(pos && neg) && pt.deep(pieceFace[k]) >= near) hits.face(pieceFace[k]);
      else if (Q.persp && pt.rim(k) <= 1) hits.face(pieceFace[k]);
    }
    return hits;
  }
}
/** 一条边、一个点的距离平方（树的叶子、「最好的 K 个」的全扫用）。 */
export function edgeD2(m: Model, q: Float64Array, e: number): number {
  const { P, E } = m, i = 3 * E[2 * e], j = 3 * E[2 * e + 1];
  return seg(q[0] * P[i] + q[1] * P[i + 1] + q[2] * P[i + 2] + q[3], q[4] * P[i] + q[5] * P[i + 1] + q[6] * P[i + 2] + q[7], q[8] * P[i] + q[9] * P[i + 1] + q[10] * P[i + 2] + q[11],
    q[0] * P[j] + q[1] * P[j + 1] + q[2] * P[j + 2] + q[3], q[4] * P[j] + q[5] * P[j + 1] + q[6] * P[j + 2] + q[7], q[8] * P[j] + q[9] * P[j + 1] + q[10] * P[j + 2] + q[11], q[NEAR]);
}
export function pointD2(m: Model, q: Float64Array, p: number): number {
  const { P } = m, i = 3 * p, w = q[8] * P[i] + q[9] * P[i + 1] + q[10] * P[i + 2] + q[11];
  if (!(w >= q[NEAR])) return Infinity;
  const x = (q[0] * P[i] + q[1] * P[i + 1] + q[2] * P[i + 2] + q[3]) / w, y = (q[4] * P[i] + q[5] * P[i + 1] + q[6] * P[i + 2] + q[7]) / w; return x * x + y * y;
}
