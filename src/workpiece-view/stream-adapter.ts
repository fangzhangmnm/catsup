// src/workpiece-view/stream-adapter.ts —— 转接：把新的线交出来的 SceneSource 翻成引擎现在吃的块流（StreamProvider）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十二刀）。施工单 ai-docs/20261121-big-knife-workorder.md「第三十二刀」。
// 【过渡用的】渲染器的接口重写成直接拉 SceneSource 的那一刀里删（user 11-26：「既然我们要保，我觉得不如重写接口」）。现在只有开发页面 scripts/engine-view/ 用它。
// 它是肉身、过渡的（和老内核的转接一个性质）。引擎、老程序一行不改。
// 它只读 SceneSource：不认识工件、document、命令。只引 src/minccino/contract 的两份类型（守卫 #6 登记）。
// 做法：记着上次看到第几号；号没变 = 交回上次那一份；照 changedSince 只重拿要重拿的几何和放置；答 null = 全部重拿。
//   一份几何 → 三角形一块、线一块；重拿 = 整份重传（dirty.grown），不做「只传改过的段」。块的 version 用自己的计数器。
//   位置：SceneSource 给双精度的米，块里单精度，在这里转（坐标很大时单精度不够的事不在这一刀，设计稿第十六节）。
//   颜色：新的线还没有材质（材质纪元再做），着色器要的颜色属性给固定的灰。属性名对着现在的着色器（面 position / normal / aColor / aColorB；
//   像素线 position / color / aOther / aW1 / aW2 / aFlag；粗线 seg / col / w1 / w2 / flag）。
// 代价（指导意见）：号没变 = 什么都不算；变了 = 要重拿的那几份的顶点数 + 现在要画的几份排一次序。
import type { PoolGeometry, PoolId, SceneSource } from "../minccino/contract/scene-source.ts";
import type { Chunk, ChunkAttr, Placement, StreamFrame, StreamProvider, StreamQuery } from "../minccino/contract/stream.ts";
import type { Vec3, Xform12 } from "../minccino/contract/geometry.ts";

/** 面的灰（sRGB 0..1，= 调色板的 face 0xd6d6d6）；两侧一样（背面也画）。 */
const FACE: readonly number[] = [214 / 255, 214 / 255, 214 / 255];
/** 线的灰（线性，= 调色板的 edge 0x2a2a2a 换成线性）。 */
const EDGE: readonly number[] = [0.0232, 0.0232, 0.0232];

interface Held { tris: Chunk | null; lines: Chunk | null; lo: Vec3 | null; hi: Vec3 | null; placements: Placement[] }

export class SceneStreamProvider implements StreamProvider {
  readonly #src: SceneSource;
  readonly #thick: () => boolean;
  /** 上次看到的号；0 = 还没拿过。 */
  #rev = 0;
  #wasThick = false;
  #seq = 0;
  readonly #held = new Map<PoolId, Held>();
  #frame: StreamFrame = { chunks: [], placements: [], complete: true };
  #bounds: { c: Vec3; r: number } | null = null;

  /** thick = 线走粗线（实例）还是像素线：渲染器的视图设定，换了线整份重拿。不给 = 像素线。 */
  constructor(src: SceneSource, opts?: { readonly thick?: () => boolean }) {
    if (!src || typeof src.changedSince !== "function") throw new Error("SceneStreamProvider: src is a SceneSource");
    this.#src = src; this.#thick = opts?.thick ?? (() => false);
  }

  contentKey(): string { return `scene:${this.#src.revision}:${this.#thick() ? "t" : "p"}`; }
  bounds(): { readonly c: Vec3; readonly r: number } | null { this.#sync(); return this.#bounds; }
  pull(_q: StreamQuery): StreamFrame { this.#sync(); return this.#frame; }

  #sync(): void {
    const src = this.#src, now = src.revision, thick = this.#thick();
    if (now === this.#rev && thick === this.#wasThick) return;
    const linesOnly = now === this.#rev;   // 只换了线的画法
    const delta = linesOnly ? { geometry: [...this.#held.keys()], placements: [] } : this.#rev === 0 ? null : src.changedSince(this.#rev);
    this.#rev = now; this.#wasThick = thick;
    if (delta === null) {
      this.#held.clear();
      for (const p of src.pools()) { this.#geometry(p, thick); this.#placements(p); }
    } else {
      for (const p of delta.geometry) this.#geometry(p, thick);
      for (const p of delta.placements) this.#placements(p);
    }
    this.#assemble();
  }
  /** 重拿一份几何（整份）。拿不到 = 这份几何不画（放置留着，拿回来了再画）。 */
  #geometry(pool: PoolId, thick: boolean): void {
    const h = this.#hold(pool), g = this.#src.geometry(pool);
    h.tris = g && g.tris.count > 0 ? this.#tris(pool, g) : null;
    h.lines = g && g.lines.count > 0 ? this.#lines(pool, g, thick) : null;
    [h.lo, h.hi] = g ? box(g) : [null, null];
  }
  /** 重拿一份几何的放置。零个 = 不画了，放掉；从零个变成有、手上没有这份顶点 = 自己拿。 */
  #placements(pool: PoolId): void {
    const pl = this.#src.placements(pool);
    if (pl.count === 0) { this.#held.delete(pool); return; }
    const had = this.#held.has(pool), h = this.#hold(pool), M = pl.matrices, out: Placement[] = [];
    for (let i = 0; i < pl.count; i++) {
      const o = 12 * i;
      const xform = [M[o], M[o + 1], M[o + 2], M[o + 3], M[o + 4], M[o + 5], M[o + 6], M[o + 7], M[o + 8], M[o + 9], M[o + 10], M[o + 11]] as unknown as Xform12;
      out.push({ pool, xform, slot: this.#src.pathOf(pool, i).join("/"), index: i, tier: 0, singleSided: false });
    }
    h.placements = out;
    if (!had) this.#geometry(pool, this.#wasThick);
  }
  #hold(pool: PoolId): Held {
    let h = this.#held.get(pool);
    if (!h) { h = { tris: null, lines: null, lo: null, hi: null, placements: [] }; this.#held.set(pool, h); }
    return h;
  }
  #tris(pool: PoolId, g: PoolGeometry): Chunk {
    const n = g.tris.count, A = g.tris.attributes, pos = f32(A.position.array), nor = f32(A.normal.array);
    const col = new Float32Array(3 * n);
    for (let i = 0; i < 3 * n; i += 3) { col[i] = FACE[0]; col[i + 1] = FACE[1]; col[i + 2] = FACE[2]; }
    const at: Record<string, ChunkAttr> = { position: { array: pos, size: 3 }, normal: { array: nor, size: 3 }, aColor: { array: col, size: 3 }, aColorB: { array: col, size: 3 } };
    return { id: `${pool}/tris`, pool, version: ++this.#seq, kind: "tris", attributes: at, count: n, dirty: { grown: true, ranges: [] } };
  }
  #lines(pool: PoolId, g: PoolGeometry, thick: boolean): Chunk {
    const n = g.lines.count, A = g.lines.attributes, a = A.a.array, b = A.b.array, w1 = A.w1.array, w2 = A.w2.array, fl = A.flag.array;
    if (thick) {
      const seg = new Float32Array(6 * n), col = new Float32Array(6 * n), W1 = f32(w1), W2 = f32(w2), flag = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        for (let q = 0; q < 3; q++) { seg[6 * i + q] = a[3 * i + q]; seg[6 * i + 3 + q] = b[3 * i + q]; col[6 * i + q] = col[6 * i + 3 + q] = EDGE[q]; }
        flag[i] = fl[i];
      }
      const at: Record<string, ChunkAttr> = { seg: { array: seg, size: 6 }, col: { array: col, size: 6 }, w1: { array: W1, size: 3 }, w2: { array: W2, size: 3 }, flag: { array: flag, size: 1 } };
      return { id: `${pool}/lines`, pool, version: ++this.#seq, kind: "lines", attributes: at, count: n, instanced: true, dirty: { grown: true, ranges: [] } };
    }
    const position = new Float32Array(6 * n), color = new Float32Array(6 * n), other = new Float32Array(6 * n), W1 = new Float32Array(6 * n), W2 = new Float32Array(6 * n), flag = new Float32Array(2 * n);
    for (let i = 0; i < n; i++) {
      const o = 6 * i;
      for (let q = 0; q < 3; q++) {
        position[o + q] = a[3 * i + q]; position[o + 3 + q] = b[3 * i + q];   // 每段两个顶点
        other[o + q] = b[3 * i + q]; other[o + 3 + q] = a[3 * i + q];         // 每个顶点记另一头
        color[o + q] = color[o + 3 + q] = EDGE[q];
        W1[o + q] = W1[o + 3 + q] = w1[3 * i + q]; W2[o + q] = W2[o + 3 + q] = w2[3 * i + q];
      }
      flag[2 * i] = flag[2 * i + 1] = fl[i];
    }
    const at: Record<string, ChunkAttr> = { position: { array: position, size: 3 }, color: { array: color, size: 3 }, aOther: { array: other, size: 3 }, aW1: { array: W1, size: 3 }, aW2: { array: W2, size: 3 }, aFlag: { array: flag, size: 1 } };
    return { id: `${pool}/lines`, pool, version: ++this.#seq, kind: "lines", attributes: at, count: 2 * n, dirty: { grown: true, ranges: [] } };
  }
  /** 拼这一帧：有几何、有放置的那几份，按几何的身份排（每次一样的顺序）；顺手算包围球。 */
  #assemble(): void {
    const chunks: Chunk[] = [], placements: Placement[] = [];
    const lo = { x: Infinity, y: Infinity, z: Infinity }, hi = { x: -Infinity, y: -Infinity, z: -Infinity };
    for (const pool of [...this.#held.keys()].sort()) {
      const h = this.#held.get(pool)!;
      if (!h.tris && !h.lines) continue;
      if (h.tris) chunks.push(h.tris);
      if (h.lines) chunks.push(h.lines);
      for (const p of h.placements) {
        placements.push(p);
        if (h.lo && h.hi) for (let k = 0; k < 8; k++) {
          const x = k & 1 ? h.hi.x : h.lo.x, y = k & 2 ? h.hi.y : h.lo.y, z = k & 4 ? h.hi.z : h.lo.z, m = p.xform;
          const wx = m[0] * x + m[1] * y + m[2] * z + m[3], wy = m[4] * x + m[5] * y + m[6] * z + m[7], wz = m[8] * x + m[9] * y + m[10] * z + m[11];
          if (wx < lo.x) lo.x = wx; if (wy < lo.y) lo.y = wy; if (wz < lo.z) lo.z = wz; if (wx > hi.x) hi.x = wx; if (wy > hi.y) hi.y = wy; if (wz > hi.z) hi.z = wz;
        }
      }
    }
    this.#frame = { chunks, placements, complete: true };
    this.#bounds = Number.isFinite(lo.x) ? { c: { x: (lo.x + hi.x) / 2, y: (lo.y + hi.y) / 2, z: (lo.z + hi.z) / 2 }, r: Math.hypot(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z) / 2 } : null;
  }
}

const f32 = (a: ArrayLike<number>): Float32Array => Float32Array.from(a);
/** 一份几何自己坐标里的包围盒（三角形和线的端点）。 */
function box(g: PoolGeometry): [Vec3 | null, Vec3 | null] {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  const eat = (a: ArrayLike<number>, n: number): void => { for (let i = 0; i < 3 * n; i++) { const v = a[i], k = i % 3; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; } };
  eat(g.tris.attributes.position.array, g.tris.count);
  eat(g.lines.attributes.a.array, g.lines.count); eat(g.lines.attributes.b.array, g.lines.count);
  return Number.isFinite(lo[0]) ? [{ x: lo[0], y: lo[1], z: lo[2] }, { x: hi[0], y: hi[1], z: hi[2] }] : [null, null];
}
