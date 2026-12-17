// src/app/ui/menu-layer.ts —— 网页上弹出来的菜单的壳：元素挂在哪、贴着谁摆、登记、收。created 2026-12-17 by Claude Opus 5.5（输入模块施工单第 29 刀）。
// 弹出菜单（popup-menu.ts）、从菜单里开出来的下拉层和子菜单（choice-layer.ts）、多级菜单（nav-menu.ts）都用 openMenuLayer：它们只说贴着谁、先试哪一边、里面装什么。
//   开着哪几层、什么时候收的规矩 = 输入闸的 menus（src/user-space/input-abstraction/menu-layers.ts）；摆在哪 = anchored-window.ts。**写一种新的菜单 = 叫 openMenuLayer，不自己登记、不自己听按键和按下。**
// 以前（2026-12-11 的 open-menus.ts，没了）每个零件各自登记三处：开着的菜单的名册、输入闸、自己那份「现在开着的是哪一个」；漏一处就出「点外面收菜单的那一下清掉选区」。
import { AnchoredWindow } from "./anchored-window.ts";
import type { AnchorRule } from "./anchored-placement.ts";
import { inputGate, type MenuTicket } from "../../user-space/input-abstraction/index.ts";

/** 落点 = 那一下的 composedPath；一个元素的落点 = 从它往外一路到窗口（穿过 shadow root）。 */
const pathOf = (where: unknown): readonly unknown[] => (Array.isArray(where) ? where : []);
const pathFrom = (el: Element): readonly unknown[] => { const out: unknown[] = []; for (let n: Node | null = el; n; n = n.parentNode ?? (n as Partial<ShadowRoot>).host ?? null) out.push(n); return out; };

/** 一个现成的弹层（画和摆归别人，比如界面零件库的分类下拉）登记成一层。 */
export function adoptMenuLayer(o: { readonly label: string; readonly el: HTMLElement; readonly opener: HTMLElement; /** 它里面又开出来的、没有单独登记的一层。 */ readonly inner?: () => HTMLElement | null; readonly back?: () => boolean; readonly onClose: () => void }): MenuTicket {
  return inputGate.menus.open({
    label: o.label, from: pathFrom(o.opener), up: () => o.el.isConnected,
    contains: (where) => { const p = pathOf(where), inner = o.inner?.() ?? null; return p.includes(o.el) || (inner !== null && p.includes(inner)); },
    onOpener: (where) => pathOf(where).includes(o.opener),
    ...(o.back ? { back: o.back } : {}), onClose: o.onClose,
  });
}

export interface MenuLayer { readonly el: HTMLElement; readonly opener: HTMLElement; close(): void; isOpen(): boolean; /** 里面换了东西：重新摆一次。 */ place(): void }
export interface MenuLayerOpts {
  readonly label: string;
  /** 打开它的钮，或者上一层菜单的那一行：贴着它摆，开着时它带 is-open。 */
  readonly opener: HTMLElement;
  /** 先试贴在哪一边。 */
  readonly rules: readonly AnchorRule[];
  readonly className: string;
  /** 和钮之间留多少（CSS 像素）。 */
  readonly gap?: number;
  /** 往里装东西。抛了 = 这一层收掉，页面上、名册上都不留。 */
  fill(layer: MenuLayer): void;
  /** 收了（选了、按在外面、Esc、快捷键、被别的菜单顶掉）：只叫一次。 */
  onClose?(): void;
}
const opened = new Map<HTMLElement, MenuLayer>();
/** 这颗钮打开的那一层（没开着 = null）。 */
export const menuLayerOn = (opener: HTMLElement): MenuLayer | null => { const l = opened.get(opener); return l?.isOpen() ? l : null; };

export function openMenuLayer(o: MenuLayerOpts): MenuLayer {
  const win = new AnchoredWindow(o.opener, o.rules, o.className, o.gap);
  const ticket = adoptMenuLayer({ label: o.label, el: win.el, opener: o.opener, onClose: () => {
    if (opened.get(o.opener) === layer) { opened.delete(o.opener); o.opener.classList.remove("is-open"); }
    try { o.onClose?.(); } finally { win.dispose(); }
  } });
  const layer: MenuLayer = { el: win.el, opener: o.opener, close: ticket.close, isOpen: ticket.isOpen, place: () => win.place() };
  opened.set(o.opener, layer); o.opener.classList.add("is-open");
  try { o.fill(layer); win.place(); } catch (e) { ticket.close(); throw e; }
  return layer;
}
/** 同一颗钮再点一次 = 收起（交回 null）。 */
export function toggleMenuLayer(o: MenuLayerOpts): MenuLayer | null {
  const was = menuLayerOn(o.opener);
  if (was) { was.close(); return null; }
  return openMenuLayer(o);
}

// ---------- 交互内核弹出的那一页（右键页、键叫出来的小菜单） ----------
// 那一页开没开归交互内核，登记也由它做（kernel.ts 的 setPopup）；适配器只画。画出来的元素带上这个记号，登记的那一头照它认地盘。
const POPUP_PAGE = "popupPage";
export const markPopupPage = (el: HTMLElement): void => { el.dataset[POPUP_PAGE] = "1"; };
export const onPopupPage = (where: unknown): boolean => pathOf(where).some((n) => (n as { dataset?: DOMStringMap }).dataset?.[POPUP_PAGE] === "1");
