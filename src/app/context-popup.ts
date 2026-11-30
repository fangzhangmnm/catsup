// src/app/context-popup.ts —— 右键弹出的东西：上面一排胶囊（图标钮），下面上下文菜单（user 11-30「胶囊改到右键，以后右键就是上面是胶囊下面是上下文菜单」）。
// created 2026-11-30 by Claude Opus 5.5（同日先是双击弹的选择胶囊 src/app/selection-window.ts，改到右键后换成这一个）。
// 项、图标、每一项要跑的调用都是工具交的（底座的 state.selectionWindow，底座的 context 问工具）；这里只画、点了照它跑一步（进撤销）。
//   胶囊里的钮点完留着（扩一圈可以连按）；菜单里的一行点完关。有 children 的一行 = 点开 / 收起一组（选相似）。action = 交给壳去做（全选这几样）。
// 放在光标右下方、留一点空，不盖住光标；右边 / 下边放不下就翻到光标的另一边。按在外面 = 关（那一下照常往下走，不吞）；Esc = 只关它；起新手势、换工具 = 底座清掉 → 这里也关。
import type { Call } from "../document-model/undo/index.ts";
import type { ToolBase } from "../interface/tools/base.ts";
import type { SelectionWindowItem } from "../interface/tools/tool.ts";
import type { UiPart } from "./ui-sync.ts";
import { iconHtml } from "./ui/icon.ts";

export interface ContextPopupDoc {
  runGesture(calls: readonly Call[], opts: { readonly label: string }): unknown;
  lastComments(): readonly { readonly code: string }[];
}
/** 弹出的东西和光标之间留多少（CSS 像素）。 */
const GAP_PX = 10;
export function contextPopupPart(d: { readonly base: ToolBase; readonly doc: ContextPopupDoc; readonly canvas: HTMLElement; readonly say: (t: string) => void; readonly wrote: () => void; readonly action: (id: string) => void }): UiPart {
  const tc = d.base.cursor();
  let shown = 0, el: HTMLDivElement | null = null;
  const close = (): void => { el?.remove(); el = null; };
  const outside = (e: PointerEvent): void => { if (el && !el.contains(e.target as Node)) close(); };
  const esc = (e: KeyboardEvent): void => { if (el && e.key === "Escape") { e.stopImmediatePropagation(); e.preventDefault(); close(); } };
  document.addEventListener("pointerdown", outside, true);
  window.addEventListener("keydown", esc, true);
  /** 点了一项：action 交壳；不然跑它的调用（一步）。 */
  const run = (it: SelectionWindowItem): void => {
    if (it.action) { d.action(it.action); return; }
    let calls: readonly Call[];
    try { calls = it.calls ? it.calls() : []; if (calls.length) d.doc.runGesture(calls, { label: it.label }); }
    catch (err) { d.say(`${it.label}：做不成`); console.warn(`context popup ${it.id} refused:`, err); return; }
    const said = d.doc.lastComments().map((c) => c.code);
    d.say(!calls.length || said.includes("selectionUnchanged") ? `${it.label}：选区没有变` : said.includes("startNotSelected") ? `${it.label}：这一个没有选着` : it.label);
    d.wrote();
  };
  const row = (it: SelectionWindowItem, list: HTMLElement): void => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "menu-item"; b.disabled = !!it.disabled;
    b.innerHTML = `<span class="menu-label"></span>${it.hint ? '<span class="menu-hint"></span>' : ""}`;
    b.querySelector(".menu-label")!.textContent = it.children ? `${it.label} ▸` : it.label;
    if (it.hint) b.querySelector(".menu-hint")!.textContent = it.hint;
    list.appendChild(b);
    if (!it.children) { b.addEventListener("click", () => { close(); run(it); }); return; }
    const sub = document.createElement("div");
    sub.className = "ctx-sub"; sub.hidden = true;
    for (const c of it.children) row(c, sub);
    list.appendChild(sub);
    b.addEventListener("click", () => { sub.hidden = !sub.hidden; b.querySelector(".menu-label")!.textContent = `${it.label} ${sub.hidden ? "▸" : "▾"}`; place(); });
  };
  let anchor = { x: 0, y: 0 };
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
      if (w.capsule.length) {
        const cap = document.createElement("div");
        cap.className = "sel-capsule";
        for (const it of w.capsule) {
          const b = document.createElement("button");
          b.type = "button"; b.className = "tb-btn"; b.title = it.hint ? `${it.label}（${it.hint}）` : it.label; b.setAttribute("aria-label", it.label);
          b.innerHTML = iconHtml(it.icon ?? "icon-missing"); b.disabled = !!it.disabled;
          b.addEventListener("click", () => run(it));
          cap.appendChild(b);
        }
        box.appendChild(cap);
      }
      if (w.menu.length) {
        const list = document.createElement("div");
        list.className = "ctx-menu";
        for (const it of w.menu) row(it, list);
        box.appendChild(list);
      }
      document.body.appendChild(box);
      const r = d.canvas.getBoundingClientRect();
      anchor = { x: r.left + w.x, y: r.top + w.y };
      el = box; place();
    },
    close() { close(); tc.close(); document.removeEventListener("pointerdown", outside, true); window.removeEventListener("keydown", esc, true); },
  };
}
