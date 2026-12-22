// 视线查询原型：模型的样子（点、边、带洞的平面多边形）和拼模型的工具。Claude Opus 5.6 · 2026-12-21
// 只给这个实验用。表的样子照产品的吸附对象（src/derived-data/snap-target）：点的坐标、边的两头、面的圈、边 → 它两侧的面。

export interface Model {
  readonly name: string;
  readonly np: number; readonly ne: number; readonly nf: number;
  /** 点的坐标，米，xyz。np 之后可以多几个只给「面的碎片」用的点（不是模型的点）。 */
  readonly P: Float64Array;
  /** 边的两头，小的点号在前（同一条边从面里问、从边里问，算出来逐位一样）。 */
  readonly E: Int32Array;
  /** 面 f 的圈 = loopStart[faceLoop[f] .. faceLoop[f+1])；圈 l 的点 = loop[loopStart[l] .. loopStart[l+1])。第一圈是外圈。 */
  readonly faceLoop: Int32Array; readonly loopStart: Int32Array; readonly loop: Int32Array;
  /** 面的平面 N·p = d（N 单位长）。 */
  readonly plane: Float64Array;
  /** 边 → 用到它的面。 */
  readonly edgeFaceStart: Int32Array; readonly edgeFace: Int32Array;
  /** 没有边的点。 */
  readonly lonely: Int32Array;
  /** 面的碎片：凸多边形，合起来正好盖住它的面，相邻两片共用同样的两个点。简单的面（没有洞、角少）碎片就是它自己。 */
  readonly pieceFace: Int32Array; readonly pieceStart: Int32Array; readonly pieceVert: Int32Array;
  readonly center: readonly [number, number, number]; readonly radius: number;
}

export type V3 = readonly [number, number, number];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };

/** 固定种子的随机数（mulberry32）。 */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function randomUnit(r: () => number): V3 {
  for (;;) { const v: V3 = [2 * r() - 1, 2 * r() - 1, 2 * r() - 1], l = dot(v, v); if (l > 0.01 && l < 1) return unit(v); }
}

/** 拼模型：同一处的点合成一个（按 1 微米的格），同样两头的边合成一条。 */
export class ModelBuilder {
  readonly #p: number[] = []; readonly #key = new Map<string, number>();
  readonly #e: number[] = []; readonly #eKey = new Map<number, number>(); readonly #eFaces: number[][] = [];
  readonly #loops: number[][][] = []; readonly #pieces: { f: number; v: number[] }[] = [];
  readonly #extra: number[] = [];
  point(p: V3): number {
    const k = `${Math.round(p[0] * 1e6)},${Math.round(p[1] * 1e6)},${Math.round(p[2] * 1e6)}`;
    let i = this.#key.get(k);
    if (i === undefined) { i = this.#p.length / 3; this.#key.set(k, i); this.#p.push(p[0], p[1], p[2]); }
    return i;
  }
  edge(a: number, b: number): number {
    const lo = Math.min(a, b), hi = Math.max(a, b), k = lo * 67108864 + hi;
    let i = this.#eKey.get(k);
    if (i === undefined) { i = this.#e.length / 2; this.#eKey.set(k, i); this.#e.push(lo, hi); this.#eFaces.push([]); }
    return i;
  }
  /** 一张面：外圈 + 洞。pieces = 面的碎片（坐标），不给 = 面自己（只许没有洞的凸面）。 */
  face(loops: readonly (readonly V3[])[], pieces?: readonly (readonly V3[])[]): number {
    const f = this.#loops.length, ids = loops.map((l) => l.map((p) => this.point(p)));
    this.#loops.push(ids);
    for (const l of ids) for (let i = 0; i < l.length; i++) { const fs = this.#eFaces[this.edge(l[i], l[(i + 1) % l.length])]; if (fs[fs.length - 1] !== f) fs.push(f); }
    if (!pieces) { if (ids.length !== 1) throw new Error("a face with holes needs pieces"); this.#pieces.push({ f, v: ids[0] }); }
    else {
      // 碎片的角：是模型的点就用模型的点，不是就另记（负号先占位，finish 时排到 np 之后）
      const own = new Map<string, number>();
      for (const q of pieces) this.#pieces.push({ f, v: q.map((p) => {
        const k = `${Math.round(p[0] * 1e6)},${Math.round(p[1] * 1e6)},${Math.round(p[2] * 1e6)}`, hit = this.#key.get(k);
        if (hit !== undefined) return hit;
        let i = own.get(k); if (i === undefined) { i = this.#extra.length / 3; own.set(k, i); this.#extra.push(p[0], p[1], p[2]); }
        return -1 - i;
      }) });
    }
    return f;
  }
  /** 平行六面体：一个角 + 三条棱。 */
  box(o: V3, u: V3, v: V3, w: V3): void {
    const c = (i: number, j: number, k: number): V3 => add(add(add(o, u, i), v, j), w, k);
    this.face([[c(0, 0, 0), c(0, 1, 0), c(1, 1, 0), c(1, 0, 0)]]); this.face([[c(0, 0, 1), c(1, 0, 1), c(1, 1, 1), c(0, 1, 1)]]);
    this.face([[c(0, 0, 0), c(1, 0, 0), c(1, 0, 1), c(0, 0, 1)]]); this.face([[c(0, 1, 0), c(0, 1, 1), c(1, 1, 1), c(1, 1, 0)]]);
    this.face([[c(0, 0, 0), c(0, 0, 1), c(0, 1, 1), c(0, 1, 0)]]); this.face([[c(1, 0, 0), c(1, 1, 0), c(1, 1, 1), c(1, 0, 1)]]);
  }
  get faces(): number { return this.#loops.length; }
  finish(name: string): Model {
    const np = this.#p.length / 3, ne = this.#e.length / 2, nf = this.#loops.length;
    const P = Float64Array.from([...chunk(this.#p), ...chunk(this.#extra)].flat());
    const faceLoop = new Int32Array(nf + 1), loopStart: number[] = [0], loop: number[] = [], plane = new Float64Array(4 * nf);
    for (let f = 0; f < nf; f++) {
      for (const l of this.#loops[f]) { for (const v of l) loop.push(v); loopStart.push(loop.length); }
      faceLoop[f + 1] = loopStart.length - 1;
      const o = this.#loops[f][0]; let n: V3 = [0, 0, 0];   // 外圈的 Newell 法向（以第一个点为原点）
      const at = (i: number): V3 => [P[3 * o[i]] - P[3 * o[0]], P[3 * o[i] + 1] - P[3 * o[0] + 1], P[3 * o[i] + 2] - P[3 * o[0] + 2]];
      for (let i = 1; i + 1 < o.length; i++) n = add(n, cross(at(i), at(i + 1)));
      n = unit(n);
      plane.set([n[0], n[1], n[2], n[0] * P[3 * o[0]] + n[1] * P[3 * o[0] + 1] + n[2] * P[3 * o[0] + 2]], 4 * f);
    }
    const edgeFaceStart = new Int32Array(ne + 1), edgeFace: number[] = [];
    this.#eFaces.forEach((l, e) => { for (const f of l) edgeFace.push(f); edgeFaceStart[e + 1] = edgeFace.length; });
    const used = new Uint8Array(np); for (const v of this.#e) used[v] = 1;
    const lonely: number[] = []; for (let i = 0; i < np; i++) if (!used[i]) lonely.push(i);
    const pieceStart = new Int32Array(this.#pieces.length + 1), pieceVert: number[] = [];
    this.#pieces.forEach((q, i) => { for (const v of q.v) pieceVert.push(v < 0 ? np + (-1 - v) : v); pieceStart[i + 1] = pieceVert.length; });
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < np; i++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[3 * i + k]); hi[k] = Math.max(hi[k], P[3 * i + k]); }
    const center: V3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
    let radius = 0; for (let i = 0; i < np; i++) radius = Math.max(radius, Math.hypot(P[3 * i] - center[0], P[3 * i + 1] - center[1], P[3 * i + 2] - center[2]));
    return { name, np, ne, nf, P, E: Int32Array.from(this.#e), faceLoop, loopStart: Int32Array.from(loopStart), loop: Int32Array.from(loop), plane, edgeFaceStart, edgeFace: Int32Array.from(edgeFace), lonely: Int32Array.from(lonely), pieceFace: Int32Array.from(this.#pieces, (q) => q.f), pieceStart, pieceVert: Int32Array.from(pieceVert), center, radius };
  }
}
function* chunk(a: readonly number[]): Generator<number[]> { for (let i = 0; i < a.length; i += 65536) yield a.slice(i, i + 65536); }
