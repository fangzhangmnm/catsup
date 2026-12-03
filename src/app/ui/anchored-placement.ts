// src/app/ui/anchored-placement.ts —— 钉在一个矩形上的窗摆在哪里（规则；不碰 DOM，node 里能跑）。
// created 2026-12-03 by Claude Fable 5.2（UX 表第 89 件；user 12-03：「2d的anchor是另外一个类，做」「输入的不是vec3而是recttransform和复杂的anchor规则」）。
// 和 ./pinned-page-placement.ts 是两回事：那一份的钉子是三维位置在屏幕上的一个圆（页贴在圆外面）；这一份的钉子是界面上的一个矩形（一个钮、一格），
//   窗贴着矩形的某一条边、沿那条边对齐。左栏的「…」、小三角、仪表盘上只露图标的下拉用这一份。
// 规则：照 rules 写的先后试，第一条整窗落在视口里（留边）的就用；都放不下 = 用露出视口最少的那一条，再整窗推回视口里。
// 坐标：矩形、视口、交回的 left / top 是同一个平面坐标（DOM 的画法用视口的 CSS 像素）。

export interface Rect { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number }
/** 一条 anchor 规则：窗贴在矩形的哪一边（side），沿那条边怎么对齐（align）。
 *  side = right / left：窗在矩形的右 / 左，align 管上下——start = 窗的顶对矩形的顶，center = 居中，end = 窗的底对矩形的底。
 *  side = above / below：窗在矩形的上 / 下，align 管左右——start = 窗的左对矩形的左，center = 居中，end = 窗的右对矩形的右。 */
export interface AnchorRule { readonly side: "right" | "left" | "above" | "below"; readonly align: "start" | "center" | "end" }
export interface AnchoredPlacementInput {
  readonly anchor: Rect;
  readonly size: { readonly w: number; readonly h: number };
  readonly bounds: Rect;
  /** 窗和矩形之间留多少。 */
  readonly gap: number;
  /** 窗和视口的边之间留多少。 */
  readonly margin: number;
  readonly rules: readonly AnchorRule[];
}
export interface AnchoredPlacement { readonly left: number; readonly top: number; readonly rule: AnchorRule }

function cornerOf(r: AnchorRule, a: Rect, w: number, h: number, gap: number): { left: number; top: number } {
  const along = (lo: number, hi: number, size: number): number => (r.align === "start" ? lo : r.align === "end" ? hi - size : (lo + hi - size) / 2);
  switch (r.side) {
    case "right": return { left: a.right + gap, top: along(a.top, a.bottom, h) };
    case "left": return { left: a.left - gap - w, top: along(a.top, a.bottom, h) };
    case "above": return { left: along(a.left, a.right, w), top: a.top - gap - h };
    case "below": return { left: along(a.left, a.right, w), top: a.bottom + gap };
  }
}
export function placeAnchored(i: AnchoredPlacementInput): AnchoredPlacement | null {
  if (!i.rules.length) return null;
  const B = { left: i.bounds.left + i.margin, top: i.bounds.top + i.margin, right: i.bounds.right - i.margin, bottom: i.bounds.bottom - i.margin }, { w, h } = i.size;
  /** 沿对齐的那个方向推回视口里不算「放不下」（窗比钮高，顶对齐时底出了屏幕 = 往上挪一点就行）；贴的那个方向出了视口才算。 */
  const fit = (r: AnchorRule): { left: number; top: number; out: number } => {
    const c = cornerOf(r, i.anchor, w, h, i.gap), horizontal = r.side === "right" || r.side === "left";
    const left = horizontal ? c.left : Math.max(B.left, Math.min(c.left, B.right - w)), top = horizontal ? Math.max(B.top, Math.min(c.top, B.bottom - h)) : c.top;
    const out = horizontal ? Math.max(0, B.left - left) + Math.max(0, left + w - B.right) : Math.max(0, B.top - top) + Math.max(0, top + h - B.bottom);
    return { left, top, out };
  };
  let best: (AnchoredPlacement & { out: number }) | null = null;
  for (const rule of i.rules) {
    const f = fit(rule);
    if (f.out === 0) return { left: f.left, top: f.top, rule };
    if (!best || f.out < best.out) best = { left: f.left, top: f.top, rule, out: f.out };
  }
  const b = best!;
  return { left: Math.max(B.left, Math.min(b.left, B.right - w)), top: Math.max(B.top, Math.min(b.top, B.bottom - h)), rule: b.rule };
}
