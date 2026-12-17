// src/systems/paint/region-rects.ts —— 一批要搬、要填的块，用一个还是两个矩形框住（搬 texel、填色的区号图盖哪里）。纯函数，单位 = texel。
// created 2026-12-17 by Claude Opus 5.5（绘制返工工单 ai-docs/20261216-paint-rework-workorder.md 第 16 刀，34.17；user 12-17：「我们可以智能判断，说是交一个矩形还是两个矩形，但是绝对不能每个三角形交一个矩形」）
//
// 规则（写死）：
//   · 先用一个矩形框住全部。各块外框的面积加起来不到它的一半 = 试着横着或者竖着切一刀，两边各自收紧；挑加起来最小的那一刀，比一个矩形小就用两个。
//   · 「要搬的格有多少」拿各块外框的面积之和估（外框互相叠着时数多了，数多了只会少切，不会出错）。
//   · 最多两个，不往下再切：再多就变成每块一个，外框互相叠着，重复得厉害。
//   · 一块可以正好被切在中间：两个矩形不互相叠，合起来盖住每一块。

/** [x, x + w) × [y, y + h)。 */
export interface Rect { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

/** 一块的外框里的格（裁到 width × height 里）。 */
export function cellsOf(b: readonly [number, number, number, number], width: number, height: number): Rect {
  const x = Math.max(0, Math.floor(b[0])), y = Math.max(0, Math.floor(b[1]));
  return { x, y, w: Math.min(width, Math.ceil(b[2])) - x, h: Math.min(height, Math.ceil(b[3])) - y };
}
/** 一条线段 [lo, hi) 和另一个方向上的 [p, q)。 */
interface Span { readonly lo: number; readonly hi: number; readonly p: number; readonly q: number }
/** 在这个方向上切在哪最省：[切在哪, 左边 [lo, hi, p, q], 右边同]。切不了（都从同一处起）= null。 */
function bestCut(spans: readonly Span[]): { readonly cost: number; readonly left: Span; readonly right: Span } | null {
  const byLo = [...spans].sort((a, b) => a.lo - b.lo), byHi = [...spans].sort((a, b) => b.hi - a.hi), n = spans.length;
  // 右边 = hi 比这一刀大的那几条：从 hi 大的往小数，p、q 的累计
  const rp = new Float64Array(n), rq = new Float64Array(n);
  byHi.forEach((s, i) => { rp[i] = i ? Math.min(rp[i - 1], s.p) : s.p; rq[i] = i ? Math.max(rq[i - 1], s.q) : s.q; });
  let best: { cost: number; left: Span; right: Span } | null = null, hi = -Infinity, p = Infinity, q = -Infinity, k = n;
  for (let i = 0; i < n; i++) {
    const cut = byLo[i].lo;
    if (i && cut > byLo[i - 1].lo) {   // 左边 = 前 i 条
      while (byHi[k - 1].hi <= cut) k--;
      const left = { lo: byLo[0].lo, hi: Math.min(hi, cut), p, q }, right = { lo: cut, hi: byHi[0].hi, p: rp[k - 1], q: rq[k - 1] };
      const cost = (left.hi - left.lo) * (q - p) + (right.hi - cut) * (right.q - right.p);
      if (!best || cost < best.cost) best = { cost, left, right };
    }
    hi = Math.max(hi, byLo[i].hi); p = Math.min(p, byLo[i].p); q = Math.max(q, byLo[i].q);
  }
  return best;
}

/** 盖住这些块的一个或者两个矩形。空的块不算；一块都没有 = 空的一串。 */
export function coverRects(blocks: readonly Rect[]): Rect[] {
  const boxes = blocks.filter((b) => b.w > 0 && b.h > 0);
  if (!boxes.length) return [];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, wanted = 0;
  for (const b of boxes) { x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); wanted += b.w * b.h; }
  const one = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, area = one.w * one.h;
  if (2 * wanted >= area) return [one];
  const across = bestCut(boxes.map((b) => ({ lo: b.x, hi: b.x + b.w, p: b.y, q: b.y + b.h }))), down = bestCut(boxes.map((b) => ({ lo: b.y, hi: b.y + b.h, p: b.x, q: b.x + b.w })));
  const vertical = across !== null && (down === null || across.cost <= down.cost), cut = vertical ? across : down;
  if (!cut || cut.cost >= area) return [one];
  return [cut.left, cut.right].map((s) => (vertical ? { x: s.lo, y: s.p, w: s.hi - s.lo, h: s.q - s.p } : { x: s.p, y: s.lo, w: s.q - s.p, h: s.hi - s.lo }));
}
