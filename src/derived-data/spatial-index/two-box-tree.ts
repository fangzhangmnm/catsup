// src/derived-data/spatial-index/two-box-tree.ts —— 两个盒子的树：增量更新的包围盒树，一个节点可以存一个盒子，也可以存两个。
// created 2026-12-23 by Claude Code（BRep 工单第 33 刀）。设计 = ai-docs/20261221-planar-brep-spatial-index-design.md 第三节【试行】。
// 用它的：点边的空间索引（./index.ts，点一个盒子、边两个）、面包围盒（../face-boxes，一个盒子；BRep 工单第 34 刀）。
//
// 存两个盒子（moving）：一行是一样从起点走到终点的东西（一条边）。节点存下面所有行的起点的盒子 B₀ 和终点的盒子 B₁；
//   任何一行在参数 t 处的点落在 (1−t)·B₀ + t·B₁ 里（每根轴分别成立）。又长又斜的边用一个外接盒来问，盒里哪儿都算候选；用两个盒子来问，是「穿不穿过查询的小盒子」。
// 存一个盒子：一行就是一个盒子（一个点 = 上下界相等）。普通的包围盒树就是这一种。
//
// 平衡照高度（左右两边的高度最多差 1，一次旋转，做法同 Box2D 的动态树）；叶子装几行。加、删、挪一行只动到根的一条路。
// 盒子用 float32、往外取整：整数坐标在 ±2²⁴ 以内精确，更远只多几个候选，不漏。
// 这里不留行的坐标：要用时向 box 现问，留的只有「行号 → 在哪个叶子」。不认识元婴、几何类型、哪张表。

/** 盒子在数组里的排法：下界 x y z、上界 x y z；存两个盒子时后面再接终点的六个数。 */
export interface RowBoxes {
  /** true = 一行有起点和终点两个盒子（12 个数）；false = 一个（6 个数）。 */
  readonly moving: boolean;
  /** 把这一行现在的盒子写进 out。只会问活着的行。 */
  box(row: number, out: Float64Array): void;
}
/** 要问的东西：同样的排法；moving = 从头一个盒子走到第二个。已经往外扩好距离。 */
export interface BoxQuery { readonly moving: boolean; readonly box: Float64Array }

const LEAF = 8, FILL = 6, FEW = 2;   // 一个叶子最多几行；整批建时装几行；删到这么少就拆掉这个叶子、把剩下的重新放
/** 参数区间、参数方块裁的时候放宽多少（相对的）：盖住这几步浮点运算的误差（1e-16 上下），只会多报。登记 = ai-docs/20261216-render-correctness-and-precision.md 第五节。 */
const SLACK = 1e-12;

const F = new Float32Array(1), B = new Int32Array(F.buffer);
/** 不大于 x 的最大的 float32。 */
export function below(x: number): number {
  F[0] = x;
  if (F[0] > x) { if (F[0] === 0) B[0] = 0x80000001 | 0; else B[0] += F[0] > 0 ? -1 : 1; }
  return F[0];
}
/** 不小于 x 的最小的 float32。 */
export const above = (x: number): number => -below(-x);

// 裁参数方块用的（一次调用里用完）
let pt = new Float64Array(16), pu = new Float64Array(16), qt = new Float64Array(16), qu = new Float64Array(16);

/** 两样各自走动的盒子有没有可能碰到：每根轴上「甲的下界 ≤ 乙的上界」「乙的下界 ≤ 甲的上界」，都要在同一对参数 (t, u) 上成立。宁可多报。 */
export function boxesMayMeet(a: ArrayLike<number>, at: number, aMoving: boolean, q: ArrayLike<number>, qMoving: boolean): boolean {
  if (!aMoving && !qMoving) {
    for (let k = 0; k < 3; k++) if (a[at + k] > q[3 + k] || q[k] > a[at + 3 + k]) return false;
    return true;
  }
  if (!aMoving || !qMoving) {
    // 只有一边在走：每个条件给出参数的一个区间，求交
    const da = aMoving ? 6 : 0, dq = qMoving ? 6 : 0;
    let s0 = 0, s1 = 1;
    for (let k = 0; k < 3; k++) for (let side = 0; side < 2; side++) {
      const f0 = side ? a[at + 3 + k] - q[k] : q[3 + k] - a[at + k];
      const f1 = side ? a[at + da + 3 + k] - q[dq + k] : q[dq + 3 + k] - a[at + da + k];
      if (f0 < 0) { if (f1 < 0) return false; const s = f0 / (f0 - f1); if (s > s0) s0 = s; }
      else if (f1 < 0) { const s = f0 / (f0 - f1); if (s < s1) s1 = s; }
    }
    return s0 <= s1 + SLACK;
  }
  // 两边都在走：先看有没有哪个条件在四个角上都不成立，再拿单位方块一条一条裁
  for (let k = 0; k < 3; k++) {
    if (Math.min(a[at + k], a[at + 6 + k]) > Math.max(q[3 + k], q[9 + k]) || Math.min(q[k], q[6 + k]) > Math.max(a[at + 3 + k], a[at + 9 + k])) return false;
  }
  let n = 4;
  pt[0] = 0; pu[0] = 0; pt[1] = 1; pu[1] = 0; pt[2] = 1; pu[2] = 1; pt[3] = 0; pu[3] = 1;
  for (let k = 0; k < 3; k++) for (let side = 0; side < 2; side++) {
    // g(t, u) = 上界 − 下界，是 t、u 的一次式
    const g00 = side ? a[at + 3 + k] - q[k] : q[3 + k] - a[at + k];
    const g10 = side ? a[at + 9 + k] - q[k] : q[3 + k] - a[at + 6 + k];
    const g01 = side ? a[at + 3 + k] - q[6 + k] : q[9 + k] - a[at + k];
    const g11 = side ? a[at + 9 + k] - q[6 + k] : q[9 + k] - a[at + 6 + k];
    if (g00 >= 0 && g10 >= 0 && g01 >= 0 && g11 >= 0) continue;
    const c = g00 + SLACK * Math.max(Math.abs(g00), Math.abs(g10), Math.abs(g01), Math.abs(g11)), gt = g10 - g00, gu = g01 - g00;
    let m = 0, i = n - 1, hi = c + gt * pt[i] + gu * pu[i];
    for (let j = 0; j < n; j++) {
      const hj = c + gt * pt[j] + gu * pu[j];
      if ((hi < 0) !== (hj < 0)) { const s = hi / (hi - hj); qt[m] = pt[i] + s * (pt[j] - pt[i]); qu[m++] = pu[i] + s * (pu[j] - pu[i]); }
      if (hj >= 0) { qt[m] = pt[j]; qu[m++] = pu[j]; }
      i = j; hi = hj;
    }
    if (m === 0) return false;
    n = m;
    [pt, qt] = [qt, pt]; [pu, qu] = [qu, pu];
  }
  return true;
}

const grown = <A extends Int32Array | Float32Array | Uint8Array>(a: A, n: number): A => {
  const out = new (a.constructor as new (n: number) => A)(n);
  out.set(a);
  return out;
};

export class TwoBoxTree {
  readonly #rows: RowBoxes;
  /** 一个节点的盒子占几个数：6 或 12。 */
  readonly #w: number;
  #root = -1;
  // 节点。height 0 = 叶子：a = 第几个叶槽，b = 装了几行；别的：a、b = 两个孩子。空着的节点、叶槽各串一条链。
  #box = new Float32Array(0);
  #parent = new Int32Array(0);
  #a = new Int32Array(0);
  #b = new Int32Array(0);
  #height = new Uint8Array(0);
  #nodes = 0;
  #freeNode = -1;
  #slot = new Int32Array(0);
  #slots = 0;
  #freeSlot = -1;
  /** 行号 → 在哪个叶子；−1 = 不在。 */
  #leafOf = new Int32Array(0);
  #size = 0;
  readonly #one: Float64Array;
  readonly #sum: Float32Array;
  #stack = new Int32Array(64);
  /** 上一次 query 看了几个节点、现问了几行的盒子（对照实验和测试读）。 */
  readonly visited = { nodes: 0, rows: 0 };

  constructor(rows: RowBoxes) {
    this.#rows = rows;
    this.#w = rows.moving ? 12 : 6;
    this.#one = new Float64Array(this.#w);
    this.#sum = new Float32Array(this.#w);
  }
  get size(): number { return this.#size; }
  /** 树有几层（空的 = 0）。 */
  get levels(): number { return this.#root < 0 ? 0 : this.#height[this.#root] + 1; }
  /** 数组一共占多少字节。 */
  get bytes(): number {
    return this.#box.byteLength + this.#parent.byteLength + this.#a.byteLength + this.#b.byteLength + this.#height.byteLength + this.#slot.byteLength + this.#leafOf.byteLength;
  }
  has(row: number): boolean { return row >= 0 && row < this.#leafOf.length && this.#leafOf[row] >= 0; }

  /** 整份重建：树里就是这几行（不重）。会改动 rows 里的先后。end = 行号都小于它。 */
  build(rows: Int32Array, end: number): void {
    const n = rows.length, leaves = Math.ceil(n / FILL), nodes = Math.max(0, 2 * leaves - 1);
    this.#root = -1; this.#nodes = 0; this.#slots = 0; this.#freeNode = -1; this.#freeSlot = -1; this.#size = n;
    this.#box = new Float32Array(nodes * this.#w);
    this.#parent = new Int32Array(nodes); this.#a = new Int32Array(nodes); this.#b = new Int32Array(nodes); this.#height = new Uint8Array(nodes);
    this.#slot = new Int32Array(leaves * LEAF);
    this.#leafOf = new Int32Array(end).fill(-1);
    if (n) { this.#root = this.#buildPart(rows, new Float64Array(n), 0, n, leaves); this.#parent[this.#root] = -1; }
  }
  /** 这几行可能变过（活没活、在哪）：先从树里拿掉，活着的照现在的盒子再放进去。别的行没变。rows 不重。 */
  update(rows: ArrayLike<number>, alive: (row: number) => boolean): void {
    // 先全部拿掉再算盒子：叶子的盒子要向留下来的行现问，留下来的都是没变过的
    const dirty = new Set<number>(), put: number[] = [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (this.has(r)) { const leaf = this.#leafOf[r]; this.#takeOut(leaf, r); dirty.add(leaf); }
      if (alive(r)) put.push(r);
    }
    for (const leaf of dirty) {
      const count = this.#b[leaf], at = this.#a[leaf] * LEAF;
      if (count > FEW) { this.#fitLeaf(leaf); this.#fixUp(this.#parent[leaf]); continue; }
      for (let i = 0; i < count; i++) { const r = this.#slot[at + i]; this.#leafOf[r] = -1; put.push(r); }
      this.#size -= count;
      this.#dropLeaf(leaf);
    }
    for (const r of put) this.#insert(r);
  }
  /** 可能碰到 q 的行，一行叫一次 each。先后没有意思；each 里不许改树。 */
  query(q: BoxQuery, each: (row: number) => void): void {
    const moving = this.#rows.moving, one = this.#one, w = this.#w, v = this.visited;
    v.nodes = 0; v.rows = 0;
    if (this.#root < 0) return;
    let n = 0, stack = this.#stack;
    stack[n++] = this.#root;
    while (n) {
      const x = stack[--n];
      v.nodes++;
      if (!boxesMayMeet(this.#box, x * w, moving, q.box, q.moving)) continue;
      if (this.#height[x] === 0) {
        for (let i = this.#a[x] * LEAF, e = i + this.#b[x]; i < e; i++) {
          const r = this.#slot[i];
          this.#rows.box(r, one);
          v.rows++;
          if (boxesMayMeet(one, 0, moving, q.box, q.moving)) each(r);
        }
        continue;
      }
      if (n + 2 > stack.length) stack = this.#stack = grown(stack, 2 * stack.length);
      stack[n++] = this.#a[x]; stack[n++] = this.#b[x];
    }
  }
  /** 树里的行号，升序。 */
  rows(): number[] { const out: number[] = []; this.#leafOf.forEach((leaf, r) => { if (leaf >= 0) out.push(r); }); return out; }
  /** 整棵查一遍（测试和名单的照片用）：盒子正好是下面的行现在的盒子的并、高度差不超过 1、行号对得上。没毛病 = null。 */
  problem(): string | null {
    let seen = 0;
    const w = this.#w, walk = (x: number, parent: number): string | null => {
      if (this.#parent[x] !== parent) return `node ${x}: wrong parent`;
      const want = new Float32Array(w);
      if (this.#height[x] === 0) {
        const count = this.#b[x], at = this.#a[x] * LEAF;
        if (count < 1 || count > LEAF) return `leaf ${x} has ${count} rows`;
        seen += count;
        for (let i = 0; i < count; i++) if (this.#leafOf[this.#slot[at + i]] !== x) return `row ${this.#slot[at + i]} is not registered in its leaf`;
        this.#boxOfLeaf(x, want);
      } else {
        const a = this.#a[x], b = this.#b[x], p = walk(a, x) ?? walk(b, x);
        if (p) return p;
        if (Math.abs(this.#height[a] - this.#height[b]) > 1 || this.#height[x] !== 1 + Math.max(this.#height[a], this.#height[b])) return `node ${x}: wrong height`;
        this.#union(a, b, want);
      }
      for (let k = 0; k < w; k++) if (this.#box[x * w + k] !== want[k]) return `node ${x}: its box is not the box of what is below it`;
      return null;
    };
    const p = this.#root < 0 ? null : walk(this.#root, -1);
    return p ?? (seen !== this.#size || this.rows().length !== seen ? `${seen} rows in leaves, ${this.#size} counted, ${this.rows().length} registered` : null);
  }

  // ───── 盒子
  #boxOfLeaf(x: number, out: Float32Array): void {
    const at = this.#a[x] * LEAF, one = this.#one;
    for (let i = 0; i < this.#b[x]; i++) { this.#rows.box(this.#slot[at + i], one); this.#join(out, 0, one, i === 0); }
  }
  /** out 从 at 起的盒子并上 one（first = 原来没有东西）。 */
  #join(out: Float32Array, at: number, one: Float64Array, first: boolean): void {
    for (let k = 0; k < this.#w; k++) {
      const upper = k % 6 >= 3, x = upper ? above(one[k]) : below(one[k]), had = out[at + k];
      out[at + k] = first || (upper ? x > had : x < had) ? x : had;
    }
  }
  #union(a: number, b: number, out: Float32Array, at = 0): void {
    const w = this.#w, box = this.#box;
    for (let k = 0; k < w; k++) { const x = box[a * w + k], y = box[b * w + k]; out[at + k] = (k % 6 >= 3) === (x > y) ? x : y; }
  }
  #fitLeaf(x: number): void { this.#boxOfLeaf(x, this.#sum); this.#box.set(this.#sum, x * this.#w); }
  /** 一个盒子的大小 = 三根轴上的长加起来（两个盒子的也加起来）。不用面积和体积：扁的、贴着轴的东西它们是零，分不出好坏。 */
  #sizeOf(box: ArrayLike<number>, at: number): number {
    let s = 0;
    for (let k = 0; k < this.#w; k += 6) for (let i = 0; i < 3; i++) s += box[at + k + 3 + i] - box[at + k + i];
    return s;
  }
  #sizeWith(x: number, one: Float64Array): number {
    let s = 0;
    const at = x * this.#w, box = this.#box;
    for (let k = 0; k < this.#w; k += 6) for (let i = k; i < k + 3; i++) s += Math.max(box[at + i + 3], one[i + 3]) - Math.min(box[at + i], one[i]);
    return s;
  }

  // ───── 节点和叶槽
  #newNode(): number {
    let x = this.#freeNode;
    if (x >= 0) { this.#freeNode = this.#a[x]; return x; }
    x = this.#nodes++;
    if (x >= this.#parent.length) {
      const n = Math.max(8, Math.ceil(1.5 * x));
      this.#box = grown(this.#box, n * this.#w); this.#parent = grown(this.#parent, n); this.#a = grown(this.#a, n); this.#b = grown(this.#b, n); this.#height = grown(this.#height, n);
    }
    return x;
  }
  #newLeaf(rows: ArrayLike<number>, from: number, to: number): number {
    const x = this.#newNode();
    let s = this.#freeSlot;
    if (s >= 0) this.#freeSlot = this.#slot[s * LEAF];
    else { s = this.#slots++; if ((s + 1) * LEAF > this.#slot.length) this.#slot = grown(this.#slot, LEAF * Math.max(4, Math.ceil(1.5 * s))); }
    this.#height[x] = 0; this.#a[x] = s; this.#b[x] = to - from;
    for (let i = from; i < to; i++) { this.#slot[s * LEAF + i - from] = rows[i]; this.#leafOf[rows[i]] = x; }
    this.#fitLeaf(x);
    return x;
  }
  #dropNode(x: number): void { this.#a[x] = this.#freeNode; this.#freeNode = x; }
  #dropSlot(s: number): void { this.#slot[s * LEAF] = this.#freeSlot; this.#freeSlot = s; }
  #link(x: number, a: number, b: number): void { this.#a[x] = a; this.#b[x] = b; this.#parent[a] = x; this.#parent[b] = x; }
  /** 节点 x 的高度和盒子照两个孩子重算。 */
  #fit(x: number): void {
    const a = this.#a[x], b = this.#b[x];
    this.#height[x] = 1 + Math.max(this.#height[a], this.#height[b]);
    this.#union(a, b, this.#box, x * this.#w);
  }
  #replaceChild(parent: number, was: number, now: number): void {
    this.#parent[now] = parent;
    if (parent < 0) this.#root = now;
    else if (this.#a[parent] === was) this.#a[parent] = now;
    else this.#b[parent] = now;
  }

  // ───── 改
  #takeOut(leaf: number, r: number): void {
    const at = this.#a[leaf] * LEAF, last = --this.#b[leaf];
    for (let i = 0; i < last; i++) if (this.#slot[at + i] === r) { this.#slot[at + i] = this.#slot[at + last]; break; }
    this.#leafOf[r] = -1;
    this.#size--;
  }
  #dropLeaf(leaf: number): void {
    const p = this.#parent[leaf];
    this.#dropSlot(this.#a[leaf]);
    this.#dropNode(leaf);
    if (p < 0) { this.#root = -1; return; }
    const sibling = this.#a[p] === leaf ? this.#b[p] : this.#a[p], up = this.#parent[p];
    this.#replaceChild(up, p, sibling);
    this.#dropNode(p);
    this.#fixUp(up);
  }
  #insert(r: number): void {
    if (r >= this.#leafOf.length) { const was = this.#leafOf.length; this.#leafOf = grown(this.#leafOf, Math.max(r + 1, Math.ceil(1.5 * was))); this.#leafOf.fill(-1, was); }
    this.#size++;
    if (this.#root < 0) { this.#root = this.#newLeaf([r], 0, 1); this.#parent[this.#root] = -1; return; }
    const one = this.#one, w = this.#w;
    this.#rows.box(r, one);
    // 往盒子撑大得少的那一边走；一样多 = 往小的那一边
    let x = this.#root;
    while (this.#height[x] > 0) {
      const a = this.#a[x], b = this.#b[x], sa = this.#sizeOf(this.#box, a * w), sb = this.#sizeOf(this.#box, b * w);
      const more = this.#sizeWith(a, one) - sa - (this.#sizeWith(b, one) - sb);
      x = more < 0 || (more === 0 && sa <= sb) ? a : b;
    }
    const count = this.#b[x], at = this.#a[x] * LEAF;
    if (count < LEAF) {
      this.#slot[at + count] = r; this.#b[x] = count + 1; this.#leafOf[r] = x;
      this.#join(this.#box, x * w, one, false);
      this.#fixUp(this.#parent[x]);
      return;
    }
    // 满了：九行分成两个叶子，原来的节点变成它们的上一级
    const rows = new Int32Array(LEAF + 1), mid = (LEAF + 1) >> 1;
    rows.set(this.#slot.subarray(at, at + LEAF)); rows[LEAF] = r;
    this.#dropSlot(this.#a[x]);
    this.#divide(rows, new Float64Array(LEAF + 1), 0, LEAF + 1, mid);
    const a = this.#newLeaf(rows, 0, mid), b = this.#newLeaf(rows, mid, LEAF + 1);
    this.#link(x, a, b);
    this.#fixUp(x);
  }
  /** 从 x 到根：转一次（要的话）、重算高度和盒子。 */
  #fixUp(x: number): void {
    while (x >= 0) { x = this.#balance(x); this.#fit(x); x = this.#parent[x]; }
  }
  /** x 的两个孩子高度差到 2 = 把高的那个提上来，x 降成它的孩子；高的那个原来的两个孩子，高的留下、矮的给 x（一样高 = 挑 x 更小的那种）。交回现在在这个位置上的节点。 */
  #balance(x: number): number {
    const a = this.#a[x], b = this.#b[x], d = this.#height[b] - this.#height[a];
    if (d >= -1 && d <= 1) return x;
    const up = d > 0 ? b : a, other = d > 0 ? a : b;
    let keep = this.#a[up], give = this.#b[up];
    if (this.#height[keep] < this.#height[give]) [keep, give] = [give, keep];
    else if (this.#height[keep] === this.#height[give]) {
      this.#union(other, keep, this.#sum); const s = this.#sizeOf(this.#sum, 0);
      this.#union(other, give, this.#sum);
      if (s < this.#sizeOf(this.#sum, 0)) [keep, give] = [give, keep];
    }
    this.#replaceChild(this.#parent[x], x, up);
    this.#link(x, other, give);
    this.#fit(x);
    this.#link(up, keep, x);
    return up;
  }

  // ───── 整批建：照中心散得最开的那个坐标（存两个盒子 = 起点终点一共六个）对半分
  #buildPart(rows: Int32Array, key: Float64Array, from: number, to: number, leaves: number): number {
    if (leaves === 1) return this.#newLeaf(rows, from, to);
    const left = leaves >> 1, mid = from + Math.round((to - from) * left / leaves);
    this.#divide(rows, key, from, to, mid);
    const x = this.#newNode(), a = this.#buildPart(rows, key, from, mid, left), b = this.#buildPart(rows, key, mid, to, leaves - left);
    this.#link(x, a, b);
    this.#fit(x);
    return x;
  }
  /** 挑一个坐标，让 [from, mid) 的都不大于 [mid, to) 的。key = 一样长的草稿。 */
  #divide(rows: Int32Array, key: Float64Array, from: number, to: number, mid: number): void {
    const one = this.#one, axes = this.#w / 2, lo = new Array<number>(axes).fill(Infinity), hi = new Array<number>(axes).fill(-Infinity);
    const at = (j: number): number => (j < 3 ? j : j + 3);
    for (let i = from; i < to; i++) {
      this.#rows.box(rows[i], one);
      for (let j = 0; j < axes; j++) { const c = one[at(j)] + one[at(j) + 3]; if (c < lo[j]) lo[j] = c; if (c > hi[j]) hi[j] = c; }
    }
    let axis = 0;
    for (let j = 1; j < axes; j++) if (hi[j] - lo[j] > hi[axis] - lo[axis]) axis = j;
    for (let i = from; i < to; i++) { this.#rows.box(rows[i], one); key[i] = one[at(axis)] + one[at(axis) + 3]; }
    // 找第 mid 小的（Hoare 的选择；相等的两边都停，一样的值很多时也对半分）
    for (let l = from, r = to - 1; l < r;) {
      const p = key[(l + r) >> 1];
      let i = l, j = r;
      while (i <= j) {
        while (key[i] < p) i++;
        while (key[j] > p) j--;
        if (i <= j) { const k = key[i], x = rows[i]; key[i] = key[j]; rows[i] = rows[j]; key[j] = k; rows[j] = x; i++; j--; }
      }
      if (mid <= j) r = j; else if (mid >= i) l = i; else break;
    }
  }
}
