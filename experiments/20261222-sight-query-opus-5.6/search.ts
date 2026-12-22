// 视线查询原型：在树上走，交出光标圈里的点、边、面。Claude Opus 5.6 · 2026-12-21
//
// 两种问法：
//   each = 点、边、面各一棵树，各用光标圈的锥体问一遍（最直接的做法）。
//   edges = 只有边用锥体问。点 = 命中的边的两头；面 = 命中的边两侧的面，加上中心线打中的面（面的碎片树上用一条线问）。
// 两条可以选用的规则（只接在 edges 上）：K = 点、边、面各只要最近的 K 个；pixel = 树上一个节点在屏幕上不到一个像素 = 整团算一个候选。
import { Hits, PieceTest, edgeD2, pointD2, segXY, seg } from "./exact.ts";
import { type Model } from "./model.ts";
import { NEAR, PIXEL, type Query } from "./view.ts";
import { build, type Items, type Kind, type Tree } from "./trees.ts";

export interface Trees { readonly kind: Kind; readonly edges: Tree; readonly pieces: Tree; readonly points: Tree | null; readonly ms: number; readonly bytes: number }
/** 边、面的碎片、点装成树要的样子（边的第二个方向 = 它一侧的面的法向）。 */
export function itemsOf(m: Model): { edges: Items; pieces: Items; points: Items } {
  const { P, E, ne, np, plane } = m, k = m.pieceFace.length, es = new Int32Array(ne + 1), a = new Float64Array(3 * ne), b = new Float64Array(3 * ne), c = new Float64Array(3 * k), d = new Float64Array(3 * k);
  for (let i = 0; i < ne; i++) {
    es[i + 1] = 2 * i + 2; const p = 3 * E[2 * i], q = 3 * E[2 * i + 1], x = P[q] - P[p], y = P[q + 1] - P[p + 1], z = P[q + 2] - P[p + 2], l = Math.hypot(x, y, z) || 1; a[3 * i] = x / l; a[3 * i + 1] = y / l; a[3 * i + 2] = z / l;
    if (m.edgeFaceStart[i + 1] > m.edgeFaceStart[i]) { const f = 4 * m.edgeFace[m.edgeFaceStart[i]]; b[3 * i] = plane[f]; b[3 * i + 1] = plane[f + 1]; b[3 * i + 2] = plane[f + 2]; }
  }
  for (let i = 0; i < k; i++) {   // 最长的一条边的方向 + 面的法向
    const s = m.pieceStart[i], t = m.pieceStart[i + 1], f = 4 * m.pieceFace[i]; let best = -1, q = m.pieceVert[t - 1]; d[3 * i] = plane[f]; d[3 * i + 1] = plane[f + 1]; d[3 * i + 2] = plane[f + 2];
    for (let j = s; j < t; j++) { const v = m.pieceVert[j], x = P[3 * v] - P[3 * q], y = P[3 * v + 1] - P[3 * q + 1], z = P[3 * v + 2] - P[3 * q + 2], l = Math.hypot(x, y, z); if (l > best) { best = l; c[3 * i] = x / l; c[3 * i + 1] = y / l; c[3 * i + 2] = z / l; } q = v; }
  }
  const ps = new Int32Array(np + 1), pv = new Int32Array(np); for (let i = 0; i < np; i++) { ps[i + 1] = i + 1; pv[i] = i; }
  return { edges: { n: ne, P, start: es, vert: E, d1: a, d2: b }, pieces: { n: k, P, start: m.pieceStart, vert: m.pieceVert, d1: c, d2: d }, points: { n: np, P, start: ps, vert: pv, d1: new Float64Array(0), d2: new Float64Array(0) } };
}
export interface Options { readonly edgeLeaf: number; readonly pieceLeaf: number; readonly pad: number }
export const DEFAULTS: Options = { edgeLeaf: 8, pieceLeaf: 4, pad: 0.1 };
/** points = 要不要点的树（只有 each 用；三种都用顺着世界轴的盒子，点没有方向）。ms 只算边和面两棵。 */
export function buildTrees(m: Model, kind: Kind, points: boolean, o: Options = DEFAULTS, pieceKind: Kind = kind): Trees {
  const it = itemsOf(m), t0 = performance.now(), edges = build(kind, it.edges, { leaf: o.edgeLeaf, pad: o.pad }), pieces = build(pieceKind, it.pieces, { leaf: o.pieceLeaf, pad: o.pad }), ms = performance.now() - t0;
  return { kind, edges, pieces, points: points ? build("aabb", it.points, { leaf: 8, pad: o.pad }) : null, ms, bytes: edges.bytes + pieces.bytes };
}

/** 从小到大排的名单，最多 K 个：先比 d，再比 z（面的深度），再比编号，所以「最好的 K 个」是唯一的一份。一样东西再来一次，近的那次算数。 */
export class Best {
  readonly K: number; readonly id: Int32Array; readonly d: Float64Array; readonly z: Float64Array; n = 0;
  constructor(K: number) { this.K = K; this.id = new Int32Array(K + 1); this.d = new Float64Array(K + 1); this.z = new Float64Array(K + 1); }
  get worst(): number { return this.n < this.K ? 1 : this.d[this.n - 1]; }
  add(i: number, d: number, z = 0): void {
    const { id, d: D, z: Z } = this; let n = this.n;
    if (n === this.K && (d > D[n - 1] || (d === D[n - 1] && (z > Z[n - 1] || (z === Z[n - 1] && i >= id[n - 1]))))) return;
    for (let j = 0; j < n; j++) if (id[j] === i) { if (D[j] < d || (D[j] === d && Z[j] <= z)) return; for (n--; j < n; j++) { id[j] = id[j + 1]; D[j] = D[j + 1]; Z[j] = Z[j + 1]; } break; }
    let j = n; while (j > 0 && (D[j - 1] > d || (D[j - 1] === d && (Z[j - 1] > z || (Z[j - 1] === z && id[j - 1] > i))))) { id[j] = id[j - 1]; D[j] = D[j - 1]; Z[j] = Z[j - 1]; j--; }
    id[j] = i; D[j] = d; Z[j] = z; this.n = Math.min(this.K, n + 1);
  }
}

export class Search {
  readonly m: Model; readonly t: Trees; readonly hits: Hits; readonly pt: PieceTest;
  /** 走过（测过）的节点（lineNodes = 其中找面的那棵树上的）、交给精确判定的元素、整个在圈里不用判就交出来的元素。 */
  nodes = 0; tested = 0; sure = 0; lineNodes = 0;
  /** pixel 规则交出来的团：树上哪个节点、代表是哪条边。 */
  readonly clumpNode: Int32Array; readonly clumpEdge: Int32Array; clumps = 0;
  /** K 规则交出来的三张名单（d = 距离的平方；面的 z = 中心线打中的深度）。团在 E 里用代表的边。 */
  points = new Best(1); edges = new Best(1); faces = new Best(1);
  readonly #stack = new Int32Array(4096); readonly #bound = new Float64Array(4096);
  constructor(m: Model, t: Trees) { this.m = m; this.t = t; this.hits = new Hits(m); this.pt = new PieceTest(m); this.clumpNode = new Int32Array(m.ne); this.clumpEdge = new Int32Array(m.ne); }
  #begin(Q: Query): void {
    this.nodes = this.tested = this.sure = this.clumps = 0; this.hits.start(); this.pt.set(Q);
    this.t.edges.q = this.t.pieces.q = Q.m; if (this.t.points) this.t.points.q = Q.m;
  }

  /** 边一棵树问一遍，点和面从边上来，面再补上中心线打中的。 */
  viaEdges(Q: Query, pixel = false): Hits {
    this.#begin(Q); const { m, hits } = this, t = this.t.edges, { left, first, count, order } = t, stack = this.#stack, q = Q.m;
    let top = 0; stack[top++] = 0;
    while (top) {
      const i = stack[--top]; this.nodes++; const r = t.cone(i, 1, pixel); if (r === 0) continue;
      const f = first[i], n = f + count[i];
      if (pixel && 2 * t.o[2] < PIXEL) {   // 一团：交回第一条真的在圈里的边当代表
        if (r === 2) { this.#clump(i, order[f]); continue; }
        for (let s = f; s < n; s++) { this.tested++; if (edgeD2(m, q, order[s]) <= 1) { this.#clump(i, order[s]); break; } }
        continue;
      }
      if (r === 2 && !pixel) {
        for (let s = f; s < n; s++) { const e = order[s]; hits.edge(e); hits.point(m.E[2 * e]); hits.point(m.E[2 * e + 1]); for (let k = m.edgeFaceStart[e]; k < m.edgeFaceStart[e + 1]; k++) hits.face(m.edgeFace[k]); }
        this.sure += n - f;
      } else if (left[i] < 0) { this.tested += n - f; for (let s = f; s < n; s++) this.#edge(order[s], q); } else { stack[top++] = left[i] + 1; stack[top++] = left[i]; }
    }
    this.#lonely(q); this.#axis(null); return hits;
  }
  #clump(node: number, e: number): void { this.clumpNode[this.clumps] = node; this.clumpEdge[this.clumps++] = e; }
  #edge(e: number, q: Float64Array): void {
    const { P, E, edgeFace, edgeFaceStart } = this.m, hits = this.hits, u = E[2 * e], v = E[2 * e + 1], i = 3 * u, j = 3 * v, near = q[NEAR];
    const x = P[i], y = P[i + 1], z = P[i + 2], X = P[j], Y = P[j + 1], Z = P[j + 2], a0 = q[0] * x + q[1] * y + q[2] * z + q[3], b0 = q[4] * x + q[5] * y + q[6] * z + q[7], w0 = q[8] * x + q[9] * y + q[10] * z + q[11], a1 = q[0] * X + q[1] * Y + q[2] * Z + q[3], b1 = q[4] * X + q[5] * Y + q[6] * Z + q[7], w1 = q[8] * X + q[9] * Y + q[10] * Z + q[11];
    if (w0 >= near && w1 >= near) {
      const x0 = a0 / w0, y0 = b0 / w0, x1 = a1 / w1, y1 = b1 / w1; if (!(segXY(x0, y0, x1, y1) <= 1)) return;
      if (x0 * x0 + y0 * y0 <= 1) hits.point(u); if (x1 * x1 + y1 * y1 <= 1) hits.point(v);
    } else {
      if (!(seg(a0, b0, w0, a1, b1, w1, near) <= 1)) return;
      if (w0 >= near) { const x0 = a0 / w0, y0 = b0 / w0; if (x0 * x0 + y0 * y0 <= 1) hits.point(u); } else if (w1 >= near) { const x1 = a1 / w1, y1 = b1 / w1; if (x1 * x1 + y1 * y1 <= 1) hits.point(v); }
    }
    hits.edge(e); for (let k = edgeFaceStart[e]; k < edgeFaceStart[e + 1]; k++) hits.face(edgeFace[k]);
  }
  #lonely(q: Float64Array): void { for (const p of this.m.lonely) if (pointD2(this.m, q, p) <= 1) this.hits.point(p); }
  /** 中心线（和近平面那个小圆）碰到的面。给了 best = 记进名单，不给 = 记进 hits。 */
  #axis(best: Best | null): void {
    const { m, hits, pt } = this, t = this.t.pieces, { left, first, count, order } = t, stack = this.#stack; let top = 0; stack[top++] = 0; const before = this.nodes;
    while (top) {
      const i = stack[--top]; this.nodes++; if (!t.line(i)) continue;
      if (left[i] >= 0) { stack[top++] = left[i] + 1; stack[top++] = left[i]; continue; }
      this.tested += count[i];
      for (let s = first[i], n = s + count[i]; s < n; s++) { const k = order[s], d = pt.hit(k); if (d <= 1) { if (best) best.add(m.pieceFace[k], d, d === 0 ? pt.depth : 0); else hits.face(m.pieceFace[k]); } }
    }
    this.lineNodes = this.nodes - before;
  }

  /** 点、边、面各最近的 K 个。pixel = 小于一个像素的一团当成一个（用它的代表边的距离、两头、两侧的面）。 */
  best(Q: Query, K: number, pixel = false): void {
    if (this.edges.K !== K) { this.points = new Best(K); this.edges = new Best(K); this.faces = new Best(K); }
    this.#begin(Q); const { m, points, edges, faces } = this, t = this.t.edges, { left, first, count, order } = t, stack = this.#stack, bound = this.#bound, q = Q.m, o = t.o;
    points.n = edges.n = faces.n = 0; for (const p of m.lonely) { const d = pointD2(m, q, p); if (d <= 1) points.add(p, d); }
    this.#axis(faces);   // 先问中心线：打中的面最近（距离 0），凑满 K 张之后面就不用再找
    // 圈缩到三张名单里最差的那个第 K 名；名单没满 = 整个圈
    let rho = 1; const shrink = (): void => { rho = Math.min(1, Math.sqrt(Math.max(points.worst, edges.worst, faces.worst)) * (1 + 1e-12)); };
    const take = (e: number): void => {
      this.tested++; const d = edgeD2(m, q, e); if (!(d <= 1)) return;
      edges.add(e, d); for (let k = m.edgeFaceStart[e]; k < m.edgeFaceStart[e + 1]; k++) faces.add(m.edgeFace[k], d);
      const u = pointD2(m, q, m.E[2 * e]), v = pointD2(m, q, m.E[2 * e + 1]); if (u <= 1) points.add(m.E[2 * e], u); if (v <= 1) points.add(m.E[2 * e + 1], v);
      shrink();
    };
    /** 交回 −1 = 不用再看；否则压栈用的先后（离光标的下界，同样是 0 的比芯的距离）。 */
    const open = (i: number): number => {
      this.nodes++; const r = t.cone(i, rho, true); if (r === 0) return -1;
      if (pixel && 2 * o[2] < PIXEL) { if (r === 2) take(order[first[i]]); else for (let s = first[i], n = s + count[i]; s < n; s++) if (edgeD2(m, q, order[s]) <= 1) { take(order[s]); break; } else this.tested++; return -1; }
      return o[0];
    };
    let top = 0; const b0 = open(0); if (b0 >= 0) { stack[top] = 0; bound[top++] = b0; }
    while (top) {
      const i = stack[--top]; if (bound[top] > rho) continue;
      if (left[i] < 0) { for (let s = first[i], n = s + count[i]; s < n; s++) take(order[s]); continue; }
      const l = left[i], a = open(l), ca = o[1], b = open(l + 1), cb = o[1];
      if (a >= 0 && b >= 0) { const aFirst = a < b || (a === b && ca <= cb); stack[top] = aFirst ? l + 1 : l; bound[top++] = aFirst ? b : a; stack[top] = aFirst ? l : l + 1; bound[top++] = aFirst ? a : b; }
      else if (a >= 0) { stack[top] = l; bound[top++] = a; } else if (b >= 0) { stack[top] = l + 1; bound[top++] = b; }
    }
  }

  /** 点、边、面三棵树各问一遍。 */
  each(Q: Query): Hits {
    this.#begin(Q); const { m, hits, pt } = this, q = Q.m, near = q[NEAR], { P, pieceStart, pieceVert, pieceFace } = m;
    this.#walk(this.t.points!, (p) => pointD2(m, q, p) <= 1, (p) => hits.point(p));
    this.#walk(this.t.edges, (e) => edgeD2(m, q, e) <= 1, (e) => hits.edge(e));
    this.#walk(this.t.pieces, (k) => {
      let i = 3 * pieceVert[pieceStart[k + 1] - 1], a = q[0] * P[i] + q[1] * P[i + 1] + q[2] * P[i + 2] + q[3], b = q[4] * P[i] + q[5] * P[i + 1] + q[6] * P[i + 2] + q[7], w = q[8] * P[i] + q[9] * P[i + 1] + q[10] * P[i + 2] + q[11];
      for (let j = pieceStart[k]; j < pieceStart[k + 1]; j++) { i = 3 * pieceVert[j]; const a1 = q[0] * P[i] + q[1] * P[i + 1] + q[2] * P[i + 2] + q[3], b1 = q[4] * P[i] + q[5] * P[i + 1] + q[6] * P[i + 2] + q[7], w1 = q[8] * P[i] + q[9] * P[i + 1] + q[10] * P[i + 2] + q[11]; if (seg(a, b, w, a1, b1, w1, near) <= 1) return true; a = a1; b = b1; w = w1; }
      return pt.hit(k) <= 1;
    }, (k) => hits.face(pieceFace[k]));
    return hits;
  }
  #walk(t: Tree, test: (i: number) => boolean, put: (i: number) => void): void {
    const { left, first, count, order } = t, stack = this.#stack; let top = 0; stack[top++] = 0;
    while (top) {
      const i = stack[--top]; this.nodes++; const r = t.cone(i, 1, false); if (r === 0) continue; const f = first[i], n = f + count[i];
      if (r === 2) { this.sure += n - f; for (let s = f; s < n; s++) put(order[s]); } else if (left[i] < 0) { this.tested += n - f; for (let s = f; s < n; s++) if (test(order[s])) put(order[s]); } else { stack[top++] = left[i] + 1; stack[top++] = left[i]; }
    }
  }
}
