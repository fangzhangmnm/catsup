// src/utilities/uv-packing/index.ts —— 铺法：已经占着的多边形和要铺的多边形进，位置出。
// created 2026-12-09 by Claude Fable 5.2（绘制工单 ai-docs/20261209-paint-workorder.md 第 5 刀；接口 = 内核架构提案 ai-docs/20261209-paint-kernel-architecture-proposal.md 第一节）。
// 小库：只认识平面上的多边形和格子。不认识元婴、面、UV 的意思、像素、谁叫它；什么都不 import。
//
// 第一期最笨的铺法（工单第 5 刀）：每个多边形一块，一块 = 它的包围盒往外取整到格点的那个矩形。
//   · 交回的每个多边形 = 进来的那个多边形平移整数格。形状不动、不转、不缩；多边形的角原来落在整数上，铺完还在整数上。
//   · 铺好的块在 x ≥ 0、y ≥ 0 的那一角里，互相不叠，和占着的不叠，块和块之间至少隔 gap 格。
//   · 算法 = 天际线（skyline，bottom-left）：一条横着的轮廓线记着每个 x 上已经用到哪个 y；一块放在放得下的地方里 y 最小的那一处（一样小 = x 最小的）。
//     先放高的。占着的多边形先把轮廓线顶上去，所以新的块只会落在它们旁边、下面，不会落进它们中间。
//   · 宽度：起步 = 占着的加要铺的合起来面积的开方（不小于已经占到的最右边、最宽的一块）；照它和它的几个倍数各铺一遍，留下铺完长边最短的那一遍。
//   · 花费：n 个多边形、轮廓线 s 段（s 不超过宽度 ÷ 最窄的一块），大约 n × s，乘上试的宽度的个数（6）。
// 没做的（要知道的）：
//   · 占着的多边形之间、底下空出来的洞不回填（轮廓线只记最外面那一层）。
//   · 不转、不拼形状不规则的多边形（三角形也占它的整个包围盒）。

/** 一个多边形的包围盒往外取整：[x0, y0, x1, y1]（整数）。没有点、有不是有限的数 = null。 */
function blockOf(poly: ArrayLike<number>): [number, number, number, number] | null {
  const n = poly.length >> 1;
  if (n === 0) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < n; i++) {
    const x = poly[2 * i], y = poly[2 * i + 1];
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  x0 = Math.floor(x0); y0 = Math.floor(y0); x1 = Math.ceil(x1); y1 = Math.ceil(y1);
  return [x0, y0, Math.max(x1, x0 + 1), Math.max(y1, y0 + 1)];   // 一块至少一格见方
}

/** 轮廓线：第 i 段从 xs[i] 到 xs[i + 1]（最后一段到 width），这一段上已经用到 ys[i]。 */
class Skyline {
  readonly width: number;
  xs: number[] = [0];
  ys: number[] = [0];
  constructor(width: number) { this.width = width; }
  /** 在 x 处切一刀（x 在 0 和 width 之间、不在段的头上才切）。交回从 x 起头的那一段的下标（x ≥ width = 段数）。 */
  #cut(x: number): number {
    if (x >= this.width) return this.xs.length;
    let lo = 0, hi = this.xs.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (this.xs[mid] <= x) lo = mid; else hi = mid - 1; }
    if (this.xs[lo] === x) return lo;
    this.xs.splice(lo + 1, 0, x); this.ys.splice(lo + 1, 0, this.ys[lo]);
    return lo + 1;
  }
  /** [x0, x1) 这一段的轮廓线顶到至少 y。 */
  raise(x0: number, x1: number, y: number): void {
    x0 = Math.max(0, x0); x1 = Math.min(this.width, x1);
    if (x1 <= x0) return;
    const a = this.#cut(x0), b = this.#cut(x1);
    for (let i = a; i < b; i++) if (this.ys[i] < y) this.ys[i] = y;
    // 一样高的挨着的两段并成一段（只看动过的这一带）
    for (let i = Math.min(b, this.xs.length - 1); i >= Math.max(1, a); i--) if (this.ys[i] === this.ys[i - 1]) { this.xs.splice(i, 1); this.ys.splice(i, 1); }
  }
  /** 宽 w 的一块放在哪：y 最小的那一处（一样小 = x 最小的）。w 不超过 width。 */
  spot(w: number): { x: number; y: number } {
    let bx = 0, by = Infinity;
    const n = this.xs.length;
    for (let i = 0; i < n; i++) {
      const x = this.xs[i];
      if (x + w > this.width) break;
      let y = this.ys[i];
      for (let j = i + 1; j < n && this.xs[j] < x + w; j++) if (this.ys[j] > y) y = this.ys[j];
      if (y < by) { by = y; bx = x; }
    }
    return { x: bx, y: by };
  }
}

/** 起步的宽度之外再试的几个倍数（没有单位）。 */
const WIDTH_TRIES = [1.15, 1.3, 1.5, 1.75, 2] as const;

/** 已经占着的多边形和要铺的多边形进，位置出。
 *  occupied、toPlace、交回的 = 平面上的多边形 [x0, y0, x1, y1, …]，单位 = 格。交回的第 i 个 = toPlace 的第 i 个平移整数格之后的样子。
 *  gap = 块和块之间至少隔几格（不是负数的整数）。
 *  toPlace 里没有点、有不是有限的数的多边形 = 抛（叫的人先筛掉）；occupied 里这样的多边形 = 不占地方。 */
export function pack(occupied: readonly Float64Array[], toPlace: readonly Float64Array[], opts: { readonly gap: number }): readonly Float64Array[] {
  return packShifts(occupied, toPlace, opts).map(([dx, dy], i) => toPlace[i].map((v, k) => v + (k & 1 ? dy : dx)));
}
/** 同 pack，交的是每个多边形平移几格（[dx, dy]，整数）：要知道挪了几格的人用它，不从前后两份数的差里猜。 */
export function packShifts(occupied: readonly Float64Array[], toPlace: readonly Float64Array[], opts: { readonly gap: number }): readonly (readonly [number, number])[] {
  const gap = opts.gap;
  if (!Number.isInteger(gap) || gap < 0) throw new Error(`pack: gap is a whole number of cells, not negative (got ${gap})`);
  const taken: [number, number, number, number][] = [];
  for (const p of occupied) { const b = blockOf(p); if (b) taken.push(b); }
  const blocks = toPlace.map((p, i) => {
    const b = blockOf(p);
    if (!b) throw new Error(`pack: toPlace[${i}] has no points or a number that is not finite`);
    return { i, x0: b[0], y0: b[1], w: b[2] - b[0], h: b[3] - b[1] };
  });
  // 起步的宽度：占着的加要铺的（连间隔）合起来的面积开方；不小于占着的最右边、最宽的一块。
  let area = 0, right = 0, widest = 0;
  for (const [x0, y0, x1, y1] of taken) {
    if (x1 <= 0 || y1 <= 0) continue;   // 整个在那一角外面的不占地方
    area += (x1 - Math.max(0, x0) + gap) * (y1 - Math.max(0, y0) + gap);
    if (x1 > right) right = x1;
  }
  for (const b of blocks) { area += (b.w + gap) * (b.h + gap); if (b.w > widest) widest = b.w; }
  const base = Math.max(right, widest, Math.ceil(Math.sqrt(area)));
  // 先放高的；一样高先放宽的；再照进来的先后（结果只跟进来的东西有关）
  const order = [...blocks].sort((p, q) => q.h - p.h || q.w - p.w || p.i - q.i);
  /** 照一个宽度铺一遍：每一块放在哪、铺完用到多宽多高（连占着的）。 */
  const tryWidth = (width: number): { at: { x: number; y: number }[]; w: number; h: number } => {
    const line = new Skyline(width + gap);   // 每一块连它右边、下面的间隔一起占地方；多出来的 gap = 最右边那一块右边的间隔不算进宽度
    let w = 0, h = 0;
    for (const [x0, , x1, y1] of taken) if (x1 > 0 && y1 > 0) { line.raise(x0, x1 + gap, y1 + gap); if (x1 > w) w = x1; if (y1 > h) h = y1; }
    const at = new Array<{ x: number; y: number }>(blocks.length);
    for (const b of order) {
      const a = line.spot(b.w + gap);
      line.raise(a.x, a.x + b.w + gap, a.y + b.h + gap);
      at[b.i] = a;
      if (a.x + b.w > w) w = a.x + b.w; if (a.y + b.h > h) h = a.y + b.h;
    }
    return { at, w, h };
  };
  // 天际线对宽度敏感（几块大的差一格放不下就整排往下掉）：照起步的宽度和它的几个倍数各铺一遍，留下长边最短的那一遍（一样 = 面积小的，再一样 = 先试的）。
  let best = tryWidth(base);
  for (const k of WIDTH_TRIES) {
    const t = tryWidth(Math.ceil(base * k)), a = Math.max(t.w, t.h), b = Math.max(best.w, best.h);
    if (a < b || (a === b && t.w * t.h < best.w * best.h)) best = t;
  }
  return blocks.map((b) => [best.at[b.i].x - b.x0, best.at[b.i].y - b.y0] as const);
}
