// src/app/ui/anchored-window.ts —— 钉在一个矩形上的窗：基类（DOM 的画法）。
// created 2026-12-03 by Claude Fable 5.2（UX 表第 89 件；user 12-03：「2d的anchor是另外一个类，做」）。
// 钉子 = 页面上的一个元素（一个钮、一格）的矩形；摆在哪 = ./anchored-placement.ts 的规则（不碰 DOM）。
// 这个类管：窗的元素挂在哪、量自己多大、窗的大小变了 / 钉着的元素挪了或变了大小 / 窗口大小变了就重新摆、收的时候摘干净。
// 窗里装什么归用它的人（往 el 里放）；点外面关不关、Esc 关不关也归用它的人。
// 和 ./pinned-page.ts（钉在三维位置上的页）是两个类：钉子不同、规则不同，不合并（user 12-03「不同意！修！2d的anchor是另外一个类」）。
import { placeAnchored, type AnchorRule } from "./anchored-placement.ts";

export class AnchoredWindow {
  readonly el: HTMLDivElement;
  private readonly ro: ResizeObserver;
  private readonly onChange = (): void => this.place();
  constructor(private readonly anchor: HTMLElement, private readonly rules: readonly AnchorRule[], className: string, private readonly gap = 6, private readonly margin = 6) {
    this.el = document.createElement("div");
    this.el.className = `anchored-window ${className}`;
    document.body.appendChild(this.el);
    this.ro = new ResizeObserver(this.onChange);
    this.ro.observe(this.el); this.ro.observe(anchor);
    window.addEventListener("resize", this.onChange);
    window.addEventListener("scroll", this.onChange, true);
  }
  /** 照规则重新摆一次（窗里的东西换了、钉着的元素挪了，ResizeObserver 接不住的时候叫）。 */
  place(): void {
    const a = this.anchor.getBoundingClientRect();
    const at = placeAnchored({ anchor: { left: a.left, top: a.top, right: a.right, bottom: a.bottom }, size: { w: this.el.offsetWidth, h: this.el.offsetHeight },
      bounds: { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight }, gap: this.gap, margin: this.margin, rules: this.rules });
    if (!at) return;
    this.el.style.left = `${Math.round(at.left)}px`; this.el.style.top = `${Math.round(at.top)}px`;
    this.el.dataset.side = at.rule.side;
  }
  dispose(): void { this.ro.disconnect(); window.removeEventListener("resize", this.onChange); window.removeEventListener("scroll", this.onChange, true); this.el.remove(); }
}
