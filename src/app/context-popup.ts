// src/app/context-popup.ts —— 右键弹出的东西：上面一排胶囊（图标钮），下面上下文菜单（user 11-30「胶囊改到右键，以后右键就是上面是胶囊下面是上下文菜单」）。
// created 2026-11-30 by Claude Opus 5.5（同日先是双击弹的选择胶囊 src/app/selection-window.ts，改到右键后换成这一个）。
// 项、图标、每一项要跑的调用、点在哪（where）都是工具交的（底座的 state.selectionWindow，底座的 context 问工具）；这里只摆、点了照它跑一步（进撤销）。
//   上面的胶囊 = ui/capsule.ts（UX 表第 4 件：一张表生成一排钮、自带「…」、放不下的折进「…」、带 children 的钮 = 带变体的钮）；胶囊里的钮点完留着（扩一圈可以连按）。
//   下面的上下文菜单 = ui/popup-menu.ts 的 mountMenuPanel。菜单和子菜单只走 popup-menu 这一套（user 11-30「子菜单系统我们系统的设计一下，但先看有没有做」）。action = 交给壳去做（全选这几样）。
// 放在光标右下方、留一点空，不盖住光标；右边 / 下边放不下就翻到光标的另一边。按在外面 = 关；按在画布上的那一下只关它、不往下走（user 11-30「退出菜单的点击不应该清空选区」；
//   ../input-dom.ts dismissPress）；Esc = 只关它；起新手势、换工具 = 底座清掉 → 这里也关。
import type { Call } from "../document-model/undo/index.ts";
import type { ToolBase } from "../interface/tools/base.ts";
import type { SelectionWindowItem } from "../interface/tools/tool.ts";
import type { UiPart } from "./ui-sync.ts";
import { closePopupMenu, mountMenuPanel, type MenuPanelHandle, type PopupMenuItem } from "./ui/popup-menu.ts";
import { mountCapsule, type CapsuleItem } from "./ui/capsule.ts";
import { dismissPress } from "./input-dom.ts";

export interface ContextPopupDoc {
  runGesture(calls: readonly Call[], opts: { readonly label: string }): unknown;
  lastComments(): readonly { readonly code: string; readonly [k: string]: unknown }[];
}
/** 弹出的东西和光标之间留多少（CSS 像素）。 */
const GAP_PX = 10;
/** 一项 → 弹出菜单的一行（带 children = 一层子菜单；弹出菜单只认一层）。 */
const row = (it: SelectionWindowItem): PopupMenuItem<string> => ({ id: it.id, label: it.label, ...(it.hint ? { hint: it.hint } : {}), ...(it.disabled ? { disabled: true } : {}),
  ...(it.children ? { children: it.children.map((c) => ({ id: c.id, label: c.label, ...(c.hint ? { hint: c.hint } : {}) })) } : {}) });
/** 一项 → 胶囊里的一颗钮（带 children = 带变体的钮）。 */
const capsuleButton = (it: SelectionWindowItem): CapsuleItem => ({ kind: "button", id: it.id, label: it.label, icon: it.icon ?? "icon-missing", ...(it.hint ? { hint: it.hint } : {}), ...(it.disabled ? { disabled: true } : {}),
  ...(it.pin ? { pin: it.pin } : {}), ...(it.foldPriority !== undefined ? { foldPriority: it.foldPriority } : {}), ...(it.children ? { variants: it.children.map(row) } : {}) });
const KIND_TEXT: Readonly<Record<string, string>> = { point: "点", edge: "边", face: "面", element: "点、边或面" };
/** 跑完之后提示行说什么（UX 表第 5 件：命令说了「没做成 / 什么都没变」，照实说，不报菜单名装作做成了）。认不出的代号原样带上。 */
function sayAfter(label: string, n: number, comments: readonly { readonly code: string; readonly [k: string]: unknown }[]): string {
  const said = comments.map((c) => c.code);
  if (!n || said.includes("selectionUnchanged")) return `${label}：选区没有变`;
  if (said.includes("startNotSelected")) return `${label}：这一个没有选着`;
  const few = comments.find((c) => c.code === "tooFewElements");
  if (few) return `${label}：没做，要选至少 ${String(few.need)} 个${KIND_TEXT[String(few.kind)] ?? String(few.kind)}`;
  if (said.includes("nothingToMerge")) return `${label}：没有能合并的点，什么都没变`;
  const other = said.filter((c) => c !== "rowsGivenTwice");
  return other.length ? `${label}（${other.join("、")}）` : label;
}
const flat = (xs: readonly SelectionWindowItem[]): SelectionWindowItem[] => xs.flatMap((x) => (x.children ? [x, ...flat(x.children)] : [x]));

export function contextPopupPart(d: { readonly base: ToolBase; readonly doc: ContextPopupDoc; readonly canvas: HTMLElement; readonly say: (t: string) => void; readonly wrote: () => void; readonly action: (id: string) => void }): UiPart {
  const tc = d.base.cursor();
  let shown = 0, el: HTMLDivElement | null = null, panel: MenuPanelHandle | null = null, anchor = { x: 0, y: 0 };
  const close = (): void => { if (!el) return; closePopupMenu(); panel?.dispose(); panel = null; el.remove(); el = null; };
  const outside = (e: PointerEvent): void => {
    if (!el) return;
    const path = e.composedPath();
    if (path.includes(el) || path.some((n) => n instanceof HTMLElement && (n.classList.contains("popup-menu") || n.dataset.popupChild === "1"))) return;
    close(); dismissPress(e);   // 按在画布上的这一下只关它（不清选区、不起手势）；按在别处（工具栏……）照常
  };
  const esc = (e: KeyboardEvent): void => { if (el && e.key === "Escape") { e.stopImmediatePropagation(); e.preventDefault(); close(); } };
  document.addEventListener("pointerdown", outside, true);
  window.addEventListener("keydown", esc, true);
  /** 点了一项：action 交壳；不然跑它的调用（一步）。 */
  const run = (it: SelectionWindowItem): void => {
    if (it.action) { d.action(it.action); return; }
    let calls: readonly Call[];
    try { calls = it.calls ? it.calls() : []; if (calls.length) d.doc.runGesture(calls, { label: it.label }); }
    catch (err) { d.say(`${it.label}：做不成`); console.warn(`context popup ${it.id} refused:`, err); return; }
    d.say(sayAfter(it.label, calls.length, d.doc.lastComments()));
    d.wrote();
  };
  const pick = (items: readonly SelectionWindowItem[]) => (id: string): void => { const it = flat(items).find((x) => x.id === id); if (it && !it.children) run(it); };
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
      if (f && !f.has("selectionWindow")) return;
      const w = d.base.state.selectionWindow;
      if (!w) { close(); return; }
      if (w.n === shown) return;
      shown = w.n; close();
      const box = document.createElement("div");
      box.className = "ctx-pop";
      box.dataset.where = w.where;
      document.body.appendChild(box);   // 先挂上：胶囊要量宽度才知道折不折
      if (w.capsule.length || w.more.length) {
        const all = [...w.capsule, ...w.more];
        mountCapsule(box, { items: w.capsule.map(capsuleButton), more: w.more.map(row), moreLabel: "更多选择", onPick: pick(all) });
      }
      if (w.menu.length) {
        const host = document.createElement("div");
        host.className = "ctx-menu";
        box.appendChild(host);
        const menu = w.menu;
        panel = mountMenuPanel<string>(host, { items: () => menu.map(row), onPick: (id) => { close(); pick(menu)(id); } });
      }
      const r = d.canvas.getBoundingClientRect();
      anchor = { x: r.left + w.x, y: r.top + w.y };
      el = box; place();
    },
    close() { close(); tc.close(); document.removeEventListener("pointerdown", outside, true); window.removeEventListener("keydown", esc, true); },
  };
}
