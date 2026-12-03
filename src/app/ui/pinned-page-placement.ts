// src/app/ui/pinned-page-placement.ts —— 钉在三维位置上的页摆在屏幕上哪里（规则；不碰 DOM，node 里能跑）。
// created 2026-12-02 by Claude Fable 5.2（UX 表第 74 件；user 12-02：「可以做成一个可复用的深模块窄接口，记得抽象和显示的实现分开来，方便以后vr，
//   然后需要想一下如何和视口对齐，以及如何不要遮住用户感兴趣的东西或者影响用户多选」「以及要小心屏幕边框的逻辑」）。
// 这一份是屏幕（一块平的视口）上的摆法；VR 里另写一份读同样的钉子（世界里的球）的摆法，页的内容和谁钉在哪不变。
// 规则：
//   · 钉子在屏幕上是一个圆（圆心、半径；半径 0 = 一个点）。圆里面是人关心的东西（选区、点下去的那一点），页贴在圆外面、留一条缝，不盖住圆。
//   · 照 prefer 写的先后试几个方位，第一个整页落在视口里（留边）的就用。
//   · 都放不下：用露出视口最少的那个方位，再整页推回视口里（这时候可能盖住圆的一部分：页在屏幕里看得全，排在不盖住圆的前面）。
//   · 钉子在视口外面：照 offscreen —— "hide" = 不出（跟着选区的小页：选区不在画面里就不出）；"clamp" = 当成钉在视口边上最近的那一点。
//   · 没有钉子（在相机后面）= 不出。
// 坐标：钉子、视口、交回的 left / top 是同一个平面坐标（调用的人定原点；DOM 的画法用视口的 CSS 像素）。

/** 页贴在圆的哪一边：四个角（右下、右上、左下、左上）和四条边的正中（上、下、左、右）。 */
export type PinnedPageSide = "right-below" | "right-above" | "left-below" | "left-above" | "above" | "below" | "right" | "left";
export interface PinnedPagePlacementInput {
  /** 钉子在屏幕上的样子；null = 在相机后面。 */
  readonly pin: { readonly x: number; readonly y: number; readonly r: number } | null;
  /** 页多大。 */
  readonly size: { readonly w: number; readonly h: number };
  /** 页可以待的那一块（视口）。 */
  readonly bounds: { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number };
  /** 页和圆之间留多少。 */
  readonly gap: number;
  /** 页和视口的边之间留多少。 */
  readonly margin: number;
  /** 先试哪一边、再试哪一边。 */
  readonly prefer: readonly PinnedPageSide[];
  /** 钉子在视口外面时怎么办。 */
  readonly offscreen: "hide" | "clamp";
}
/** 摆在哪；null = 这一刻不出。 */
export type PinnedPagePlacement = { readonly left: number; readonly top: number; readonly side: PinnedPageSide } | null;

const DIAG = Math.SQRT1_2;
/** 页贴在圆的 side 那一边时左上角在哪：四个角 = 页的那个角顶在圆外沿 45° 的方向上；四条边 = 页的那条边对着圆、居中。 */
function cornerOf(side: PinnedPageSide, pin: { x: number; y: number; r: number }, w: number, h: number, gap: number): { left: number; top: number } {
  const d = (pin.r + gap) * DIAG, s = pin.r + gap;
  switch (side) {
    case "right-below": return { left: pin.x + d, top: pin.y + d };
    case "right-above": return { left: pin.x + d, top: pin.y - d - h };
    case "left-below": return { left: pin.x - d - w, top: pin.y + d };
    case "left-above": return { left: pin.x - d - w, top: pin.y - d - h };
    case "above": return { left: pin.x - w / 2, top: pin.y - s - h };
    case "below": return { left: pin.x - w / 2, top: pin.y + s };
    case "right": return { left: pin.x + s, top: pin.y - h / 2 };
    case "left": return { left: pin.x - s - w, top: pin.y - h / 2 };
  }
}
export function placePinnedPage(i: PinnedPagePlacementInput): PinnedPagePlacement {
  if (!i.pin || !i.prefer.length) return null;
  const B = { left: i.bounds.left + i.margin, top: i.bounds.top + i.margin, right: i.bounds.right - i.margin, bottom: i.bounds.bottom - i.margin };
  let pin = { x: i.pin.x, y: i.pin.y, r: Math.max(0, i.pin.r) };
  const inside = pin.x >= i.bounds.left && pin.x <= i.bounds.right && pin.y >= i.bounds.top && pin.y <= i.bounds.bottom;
  if (!inside) {
    if (i.offscreen === "hide") return null;
    pin = { x: Math.min(Math.max(pin.x, i.bounds.left), i.bounds.right), y: Math.min(Math.max(pin.y, i.bounds.top), i.bounds.bottom), r: 0 };
  }
  const { w, h } = i.size;
  let best: { left: number; top: number; side: PinnedPageSide } | null = null, bestOut = Infinity;
  for (const side of i.prefer) {
    const c = cornerOf(side, pin, w, h, i.gap);
    const out = Math.max(0, B.left - c.left) + Math.max(0, c.left + w - B.right) + Math.max(0, B.top - c.top) + Math.max(0, c.top + h - B.bottom);
    if (out === 0) return { ...c, side };
    if (out < bestOut) { bestOut = out; best = { ...c, side }; }
  }
  const b = best!;
  // 推回视口里；页比视口还大 = 左上角对齐（开头看得见）
  const left = Math.max(B.left, Math.min(b.left, B.right - w)), top = Math.max(B.top, Math.min(b.top, B.bottom - h));
  return { left, top, side: b.side };
}
