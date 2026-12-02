// src/interface/ui-adapter/context-popup.ts —— 右键弹出的东西：上面一排胶囊（图标钮），下面上下文菜单（user 11-30「胶囊改到右键，以后右键就是上面是胶囊下面是上下文菜单」）。
// created 2026-11-30 by Claude Opus 5.5（同日先是双击弹的选择胶囊 src/app/selection-window.ts，改到右键后换成这一个）。
// 2026-12-01（UX 表第 33 件，Claude Fable 5.2）：只认识交互内核和界面之间的抽象接口（src/interface/interaction/ui-interface.ts）。弹什么 = display.popup（项只有数据）；
//   点了一项 = act(项的 id)，做什么、做完说什么都在交互内核里；这里不跑命令、不往提示行说话。键叫出来的小菜单（删除的小菜单、选相似）也从这里出。
//   上面的胶囊 = ui/capsule.ts（UX 表第 4 件：一张表生成一排钮、自带「…」、放不下的折进「…」、带 children 的钮 = 带变体的钮）；胶囊里的钮点完留着（扩一圈可以连按）。
//   下面的上下文菜单 = ui/popup-menu.ts 的 mountMenuPanel。菜单和子菜单只走 popup-menu 这一套（user 11-30「子菜单系统我们系统的设计一下，但先看有没有做」）。
// 2026-12-02（UX 表第 34 件，Claude Fable 5.2）：从 src/app/context-popup.ts 搬进适配器，内容没改。
// 放在光标右下方、留一点空，不盖住光标；右边 / 下边放不下就翻到光标的另一边。按在外面 = 关；按在画布上的那一下只关它、不往下走（user 11-30「退出菜单的点击不应该清空选区」；
//   src/app/input-dom.ts dismissPress）；Esc = 只关它；自己关了告诉交互内核一声（POPUP_DISMISS）；交互内核那边作废了（起新手势、换工具、点了菜单里的一项）→ 这里也关。
import { POPUP_DISMISS, type InteractionActionItem, type InteractionUiInterface } from "../interaction/ui-interface.ts";
import type { AdapterPart } from "./part.ts";
import { closePopupMenu, mountMenuPanel, type MenuPanelHandle, type PopupMenuItem } from "../../app/ui/popup-menu.ts";
import { mountCapsule, type CapsuleItem } from "../../app/ui/capsule.ts";
import { dismissPress } from "../../app/input-dom.ts";

/** 弹出的东西和光标之间留多少（CSS 像素）。 */
const GAP_PX = 10;
/** 一项 → 弹出菜单的一行（带 children = 一层子菜单；弹出菜单只认一层）。 */
const row = (it: InteractionActionItem): PopupMenuItem<string> => ({ id: it.id, label: it.label, ...(it.hint ? { hint: it.hint } : {}), ...(it.disabled ? { disabled: true } : {}), ...(it.sectionBefore ? { sectionBefore: it.sectionBefore } : {}),
  ...(it.children ? { children: it.children.map((c) => ({ id: c.id, label: c.label, ...(c.hint ? { hint: c.hint } : {}) })) } : {}) });
/** 一项 → 胶囊里的一颗钮（带 children = 带变体的钮）。 */
const capsuleButton = (it: InteractionActionItem): CapsuleItem => ({ kind: "button", id: it.id, label: it.label, icon: it.icon ?? "icon-missing", ...(it.hint ? { hint: it.hint } : {}), ...(it.disabled ? { disabled: true } : {}),
  ...(it.pin ? { pin: it.pin } : {}), ...(it.foldPriority !== undefined ? { foldPriority: it.foldPriority } : {}), ...(it.children ? { variants: it.children.map(row) } : {}) });

export function contextPopupPart(d: { readonly ui: InteractionUiInterface; readonly canvas: HTMLElement }): AdapterPart {
  const tc = d.ui.cursor();
  let shown = 0, el: HTMLDivElement | null = null, panel: MenuPanelHandle | null = null, anchor = { x: 0, y: 0 };
  const close = (): void => { if (!el) return; closePopupMenu(); panel?.dispose(); panel = null; el.remove(); el = null; };
  /** 人自己关的（点在外面、Esc）：关了再告诉交互内核。 */
  const dismiss = (): void => { close(); d.ui.act(POPUP_DISMISS); };
  const outside = (e: PointerEvent): void => {
    if (!el) return;
    const path = e.composedPath();
    if (path.includes(el) || path.some((n) => n instanceof HTMLElement && (n.classList.contains("popup-menu") || n.dataset.popupChild === "1"))) return;
    dismiss(); dismissPress(e);   // 按在画布上的这一下只关它（不清选区、不起手势）；按在别处（工具栏……）照常
  };
  const esc = (e: KeyboardEvent): void => { if (el && e.key === "Escape") { e.stopImmediatePropagation(); e.preventDefault(); dismiss(); } };
  document.addEventListener("pointerdown", outside, true);
  window.addEventListener("keydown", esc, true);
  const place = (): void => {
    if (!el) return;
    const w = el.offsetWidth, h = el.offsetHeight;
    const left = anchor.x + GAP_PX + w <= innerWidth - 4 ? anchor.x + GAP_PX : anchor.x - GAP_PX - w;
    const top = anchor.y + GAP_PX + h <= innerHeight - 4 ? anchor.y + GAP_PX : anchor.y - GAP_PX - h;
    el.style.left = `${Math.max(4, left)}px`; el.style.top = `${Math.max(4, top)}px`;
  };
  return {
    sync() {
      const f = tc.take();
      if (f && !f.has("popup")) return;
      const w = d.ui.display.popup;
      if (!w) { close(); return; }
      if (w.n === shown) return;
      shown = w.n; close();
      const box = document.createElement("div");
      box.className = "ctx-pop";
      box.dataset.where = w.where;
      document.body.appendChild(box);   // 先挂上：胶囊要量宽度才知道折不折
      if (w.capsule.length || w.more.length) mountCapsule(box, { items: w.capsule.map(capsuleButton), more: w.more.map(row), moreLabel: "更多选择", onPick: (id) => d.ui.act(id) });
      if (w.menu.length) {
        const host = document.createElement("div");
        host.className = "ctx-menu";
        box.appendChild(host);
        const menu = w.menu;
        panel = mountMenuPanel<string>(host, { items: () => menu.map(row), onPick: (id) => d.ui.act(id) });   // 点了菜单里的一项：交互内核把这一份作废，下一次同步这里跟着关
      }
      const r = d.canvas.getBoundingClientRect();
      anchor = { x: r.left + w.x, y: r.top + w.y };
      el = box; place();
    },
    close() { close(); tc.close(); document.removeEventListener("pointerdown", outside, true); window.removeEventListener("keydown", esc, true); },
  };
}
