// src/app/ui/pinned-page.ts —— 钉在三维位置上的页：基类（DOM 的画法）和它的第一个子类「几个钮的小页」。
// created 2026-12-02 by Claude Fable 5.2（UX 表第 74 件；user 12-02：「我建议是首先有一个基类的钉3d的页，然后两个都是不同的这个类的子类，以及要小心屏幕边框的逻辑」
//   「就是弹出的是一个小页」「像游戏的指着通缉npc头的hud一样」「深模块窄接口，无知，单一职责，抽象和ui实现（vr会换一个）分开来」）。
// 分工：
//   · 钉在世界里的哪里、此刻在屏幕上的哪里：调用的人给（setPin：屏幕上的一个圆，画布本地的 CSS 像素；相机动了、视口变了再给一次）。这里不认识相机、文档、选区。
//   · 摆在圆的哪一边、怎么不出屏幕：./pinned-page-placement.ts 的规则（不碰 DOM）。VR 的画法换掉这一个文件和那一份规则，页的内容和钉子不变。
//   · 这个基类管：页的元素挂在哪、量自己多大、页的大小变了 / 窗口大小变了 / 钉子变了就重新摆、不出的时候藏着、收的时候摘干净。
//   · 子类管：页里面装什么（content）、偏好贴在哪一边、钉子出了视口怎么办。
// 现有的两个子类：ActionPage（这个文件：几个钮，跟着选区的小页用）；右键弹出（src/user-space/ui-adapter/context-popup.ts 里的 ContextPopupPage）。
import { iconCellHtml } from "./icon-grid.ts";
import { placePinnedPage, type PinnedPageSide } from "./pinned-page-placement.ts";

export interface ScreenPin { readonly x: number; readonly y: number; readonly r: number; readonly rect?: { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number } }

export abstract class PinnedPage {
  /** 页的元素（position: fixed；子类往里装东西）。 */
  protected readonly el: HTMLDivElement;
  private pin: ScreenPin | null = null;
  private readonly ro: ResizeObserver;
  private readonly onResize = (): void => this.place();
  /** frame = 钉子的坐标是相对谁的（画布）；页可以待的那一块 = 整个窗口。 */
  constructor(private readonly frame: HTMLElement, className: string) {
    this.el = document.createElement("div");
    this.el.className = `pinned-page ${className}`;
    this.el.style.visibility = "hidden";
    document.body.appendChild(this.el);
    this.ro = new ResizeObserver(this.onResize);
    this.ro.observe(this.el); this.ro.observe(frame);
    window.addEventListener("resize", this.onResize);
  }
  /** 先试贴在哪一边、再试哪一边。 */
  protected abstract prefer: readonly PinnedPageSide[];
  /** 钉子出了视口：不出，还是贴在视口边上。 */
  protected abstract readonly offscreen: "hide" | "clamp";
  /** 页和钉子的圆之间留多少（CSS 像素）。 */
  protected readonly gap: number = 10;
  /** 页和窗口的边之间留多少（CSS 像素）。 */
  protected readonly margin: number = 4;
  /** 钉子此刻在屏幕上的样子（frame 本地的 CSS 像素）；null = 这一刻不出。 */
  setPin(pin: ScreenPin | null): void { this.pin = pin; this.place(); }
  /** 页的元素在不在这一下事件的路上（子类判「按在外面」用）。 */
  contains(path: readonly EventTarget[]): boolean { return path.includes(this.el); }
  private place(): void {
    const f = this.frame.getBoundingClientRect(), p = this.pin;
    const at = placePinnedPage({
      pin: p ? { x: f.left + p.x, y: f.top + p.y, r: p.r, ...(p.rect ? { rect: { left: f.left + p.rect.left, top: f.top + p.rect.top, right: f.left + p.rect.right, bottom: f.top + p.rect.bottom } } : {}) } : null,
      size: { w: this.el.offsetWidth, h: this.el.offsetHeight },
      bounds: { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight },
      gap: this.gap, margin: this.margin, prefer: this.prefer, offscreen: this.offscreen,
    });
    if (!at) { this.el.style.visibility = "hidden"; return; }
    this.el.style.left = `${Math.round(at.left)}px`; this.el.style.top = `${Math.round(at.top)}px`;
    this.el.dataset.side = at.side;
    this.el.style.visibility = "";
  }
  dispose(): void { this.ro.disconnect(); window.removeEventListener("resize", this.onResize); this.el.remove(); }
}

/** 小页上的一个钮。 */
export interface ActionPageItem { readonly id: string; readonly label: string; readonly icon?: string; readonly hint?: string; readonly disabled?: string }
/** 几个钮的小页：一排小号的图标钮（大小只在 styles.css 的 .action-page 定，所有跟着选区的小页同一个大小；2026-12-14 user：「小一点，这种模式的按钮统一定一个大小和挂的地方」），
 *  点一个 = onPick(那一个的 id)。挂的地方：钉子带着选区在屏幕上的外框 = 贴在外框的右上角外面、紧挨着（2026-12-14 起）；只有一点（刀、面的「完成」）= 贴在那一点旁边。
 *  以前（12-02 起）贴在钉子中心的右上方、紧挨着（user 2026-12-02「delete是不是放在中心右上会舒服一点」：贴在包围球外面离选的东西太远，
 *  手要跑一大段；所以不看球的半径，只看中心），放不下再换边；钉子出了视口就不出。 */
export class ActionPage extends PinnedPage {
  protected prefer: readonly PinnedPageSide[] = ["right-above", "right-below", "left-above", "left-below"];
  protected override readonly gap = 6;
  /** 先试贴在哪一边（右上 / 右下）；别的三边照旧是放不下时的后手。 */
  setSide(side: "right-above" | "right-below"): void { this.prefer = side === "right-below" ? ["right-below", "right-above", "left-below", "left-above"] : ["right-above", "right-below", "left-above", "left-below"]; }
  override setPin(pin: ScreenPin | null): void { super.setPin(pin ? { x: pin.x, y: pin.y, r: 0, ...(pin.rect ? { rect: pin.rect } : {}) } : null); }
  protected readonly offscreen = "hide" as const;
  private shown = "";
  constructor(frame: HTMLElement, private readonly onPick: (id: string) => void) { super(frame, "action-page"); }
  /** 换成这几个钮（和上次一样 = 不重画）。 */
  setItems(items: readonly ActionPageItem[]): void {
    const sig = JSON.stringify(items);
    if (sig === this.shown) return;
    this.shown = sig;
    this.el.replaceChildren(...items.map((it) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = `icon-grid-cell${it.disabled ? " is-disabled" : ""}`;
      b.title = it.disabled ? `${it.label}（${it.disabled}）` : it.hint ? `${it.label}（${it.hint}）` : it.label;
      b.innerHTML = iconCellHtml(it);
      b.addEventListener("click", () => this.onPick(it.id));
      return b;
    }));
  }
}
