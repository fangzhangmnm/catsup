// src/user-space/ui-adapter/context-popup.ts —— 右键弹出的东西：几栏图标格子（2026-12-02 胶囊退役；以前是上面一排胶囊、下面上下文菜单）；键叫出来的小菜单是一列菜单。
// created 2026-11-30 by Claude Opus 5.5（同日先是双击弹的选择胶囊 src/app/selection-window.ts，改到右键后换成这一个）。
// 2026-12-01（UX 表第 33 件，Claude Fable 5.2）：只认识交互内核和界面之间的抽象接口（src/user-space/interaction/ui-interface.ts）。弹什么 = display.popup（项只有数据）；
//   点了一项 = act(项的 id)，做什么、做完说什么都在交互内核里；这里不跑命令、不往提示行说话。键叫出来的小菜单（删除的小菜单、选相似）也从这里出。
//   （以前上面的胶囊 = ui/capsule.ts，2026-12-02 退役删掉；胶囊里的钮点完留着那条换成格子的 keepOpen。）
//   下面的上下文菜单 = ui/popup-menu.ts 的 mountMenuPanel。菜单和子菜单只走 popup-menu 这一套（user 11-30「子菜单系统我们系统的设计一下，但先看有没有做」）。
// 2026-12-02（UX 表第 34 件，Claude Fable 5.2）：从 src/app/context-popup.ts 搬进适配器，内容没改。
// 2026-12-02（Claude Opus 5.5，胶囊退役）：右键 = display.popup.bands，交给界面小部件 ui/icon-grid.ts 画（一栏一行四格，图标 + 小字 + 右上角键）；排成哪几栏归中心表
//   src/user-space/tools/context-menu.ts。格子里点完关不关由交互内核定（扩一圈、缩一圈点完不关）。
// 2026-12-02（UX 表第 74 件，Claude Fable 5.2）：弹出的东西 = 界面小部件「钉在三维位置上的页」（ui/pinned-page.ts）的一个子类；钉在哪 = display.popup.pin（点下去的那一点，
//   交互内核照相机和视口算好屏幕上的位置）。摆在哪、窗口大小变了重新摆归基类（以前只在弹出那一刻摆一次，窗口变了位置就错）。同一个文件里还有跟着选区的小页那一个零件。
// 放在光标右下方、留一点空，不盖住光标；右边 / 下边放不下就翻到光标的另一边。按在外面 = 关；按在画布上的那一下只关它、不往下走（user 11-30「退出菜单的点击不应该清空选区」；
//   src/app/input-dom.ts dismissPress）；Esc = 只关它（键盘不在这里听：Esc 经输入那一侧进交互内核，交互内核把这一份作废，UX 表第 36 件）；按在外面关了告诉交互内核一声（POPUP_DISMISS）；交互内核那边作废了（起新手势、换工具、点了菜单里的一项）→ 这里也关。
import { POPUP_DISMISS, type InteractionActionItem, type InteractionPopup, type InteractionPopupCell, type InteractionUiInterface } from "../interaction/ui-interface.ts";
import type { AdapterPart } from "./part.ts";
import { closePopupMenu, mountMenuPanel, type MenuPanelHandle, type PopupMenuItem } from "../../app/ui/popup-menu.ts";
import { mountIconGrid, type IconGridCell } from "../../app/ui/icon-grid.ts";
import { dismissPress } from "../../app/input-dom.ts";
import { ActionPage, PinnedPage } from "../../app/ui/pinned-page.ts";
import type { PinnedPageSide } from "../../app/ui/pinned-page-placement.ts";

/** 一项 → 弹出菜单的一行（带 children = 一层子菜单；弹出菜单只认一层）。 */
const row = (it: InteractionActionItem): PopupMenuItem<string> => ({ id: it.id, label: it.label, ...(it.hint ? { hint: it.hint } : {}), ...(it.disabled ? { disabled: true } : {}), ...(it.sectionBefore ? { sectionBefore: it.sectionBefore } : {}),
  ...(it.children ? { children: it.children.map((c) => ({ id: c.id, label: c.label, ...(c.hint ? { hint: c.hint } : {}) })) } : {}) });
/** 一格 → 格子里的一格（带 children = 点开弹出菜单）。 */
const gridCell = (c: InteractionPopupCell): IconGridCell => ({ ...plainCell(c.item), ...(c.recommended ? { recommended: true } : {}),
  ...(c.item.children ? (c.childrenAsGrid ? { grid: c.item.children.map(plainCell) } : { children: c.item.children.map(row) }) : {}) });
/** 一项 → 一格（带 children = 点开弹出菜单；「更多编辑」里的合并就是这样）。 */
const plainCell = (it: InteractionActionItem): IconGridCell => ({ id: it.id, label: it.label, ...(it.icon ? { icon: it.icon } : {}), ...(it.hint ? { hint: it.hint } : {}), ...(it.children ? { children: it.children.map(row) } : {}) });

/** 右键弹出的那一页：钉在点下去的那一点上（基类管摆在哪、窗口变了重新摆）；先试光标的右下方，放不下换到另一边；钉子出了视口就贴在视口边上（弹着的东西不能自己不见）。 */
class ContextPopupPage extends PinnedPage {
  protected prefer: readonly PinnedPageSide[] = ["right-below", "right-above", "left-below", "left-above"];
  protected readonly offscreen = "clamp" as const;
  protected override readonly gap = 14;   // 钉子是一个点：页的角离光标斜着 14 = 横竖各约 10，不盖住光标
  private panel: MenuPanelHandle | null = null;
  constructor(frame: HTMLElement, w: InteractionPopup, onPick: (id: string) => void) {
    super(frame, "ctx-pop");
    this.el.dataset.where = w.where;
    if (w.bands.length) mountIconGrid(this.el, { bands: w.bands.map((b) => ({ title: b.title, cells: b.cells.map((c) => (c ? gridCell(c) : null)) })), onPick });
    if (w.menu.length) {
      const host = document.createElement("div");
      host.className = "ctx-menu";
      this.el.appendChild(host);
      const menu = w.menu;
      this.panel = mountMenuPanel<string>(host, { items: () => menu.map(row), onPick });   // 点了菜单里的一项：交互内核把这一份作废，下一次同步这里跟着关
    }
  }
  override dispose(): void { closePopupMenu(); this.panel?.dispose(); this.panel = null; super.dispose(); }
}

export function contextPopupPart(d: { readonly ui: InteractionUiInterface; readonly canvas: HTMLElement }): AdapterPart {
  const tc = d.ui.cursor();
  let shown = 0, page: ContextPopupPage | null = null;
  const close = (): void => { page?.dispose(); page = null; };
  /** 人按在外面关的：关了再告诉交互内核。 */
  const dismiss = (): void => { close(); d.ui.act(POPUP_DISMISS); };
  const outside = (e: PointerEvent): void => {
    if (!page) return;
    const path = e.composedPath();
    if (page.contains(path) || path.some((n) => n instanceof HTMLElement && (n.classList.contains("popup-menu") || n.dataset.popupChild === "1"))) return;
    dismiss(); dismissPress(e);   // 按在画布上的这一下只关它（不清选区、不起手势）；按在别处（工具栏……）照常
  };
  document.addEventListener("pointerdown", outside, true);
  return {
    sync() {
      const f = tc.take();
      if (f && !f.has("popup")) return;
      const w = d.ui.display.popup;
      if (!w) { close(); shown = 0; return; }
      if (w.n !== shown) { shown = w.n; close(); page = new ContextPopupPage(d.canvas, w, (id) => d.ui.act(id)); }
      page?.setPin(w.pin.screen);   // 同一份、钉子在屏幕上挪了（视口大小变了、相机动了）= 只重新摆
    },
    close() { close(); tc.close(); document.removeEventListener("pointerdown", outside, true); },
  };
}

/** 跟着选区的小页（UX 表第 74 件）：display.page 有 = 一张几个钮的小页钉在选区旁边；点一个钮 = act(那一项的 id)。 */
export function selectionPagePart(d: { readonly ui: InteractionUiInterface; readonly canvas: HTMLElement }): AdapterPart {
  const tc = d.ui.cursor();
  let page: ActionPage | null = null;
  return {
    sync() {
      const f = tc.take();
      if (f && !f.has("page")) return;
      const w = d.ui.display.page;
      if (!w) { page?.dispose(); page = null; return; }
      page ??= new ActionPage(d.canvas, (id) => d.ui.act(id));
      page.setItems(w.items.map((it) => ({ id: it.id, label: it.label, ...(it.icon ? { icon: it.icon } : {}), ...(it.hint ? { hint: it.hint } : {}), ...(it.disabled ? { disabled: it.disabled } : {}) })));
      page.setSide(w.side);
      page.setPin(w.pin.screen);
    },
    close() { page?.dispose(); page = null; tc.close(); },
  };
}
