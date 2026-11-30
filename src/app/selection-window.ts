// src/app/selection-window.ts —— 选择胶囊（user 11-30：双击图元弹出；「不应该弹出一个很大的菜单，而是一个很小的胶囊，就- connected loop ring +图标化」「跳出来的不应该挡住鼠标」）。
// created 2026-11-30 by Claude Opus 5.5。项、图标和每一项要跑的调用都是选择工具交的（底座的 state.selectionWindow）；这里只画、点了照它跑一步（进撤销）。
// 一排小图标钮，放在光标上方（上面放不下就放下面），不盖住光标；点完留着（可以连按）。按在胶囊外面 = 关（那一下照常往下走，不吞）；Esc = 只关胶囊；
// 起新手势、换工具 = 底座清掉 → 这里也关。user 说了：还不舒服就撤掉、改成右键菜单。
import type { Call } from "../document-model/undo/index.ts";
import type { ToolBase } from "../interface/tools/base.ts";
import type { UiPart } from "./ui-sync.ts";
import { iconHtml } from "./ui/icon.ts";

export interface SelectionWindowDoc {
  runGesture(calls: readonly Call[], opts: { readonly label: string }): unknown;
  lastComments(): readonly { readonly code: string }[];
}
/** 胶囊和光标之间留多少（CSS 像素）。 */
const GAP_PX = 22;
export function selectionWindowPart(d: { readonly base: ToolBase; readonly doc: SelectionWindowDoc; readonly canvas: HTMLElement; readonly say: (t: string) => void; readonly wrote: () => void }): UiPart {
  const tc = d.base.cursor();
  let shown = 0, el: HTMLDivElement | null = null;
  const close = (): void => { el?.remove(); el = null; };
  const outside = (e: PointerEvent): void => { if (el && !el.contains(e.target as Node)) close(); };
  const esc = (e: KeyboardEvent): void => { if (el && e.key === "Escape") { e.stopImmediatePropagation(); e.preventDefault(); close(); } };
  document.addEventListener("pointerdown", outside, true);
  window.addEventListener("keydown", esc, true);
  return {
    sync() {
      const f = tc.take();
      if (f && !f.has("selectionWindow")) return;
      const w = d.base.state.selectionWindow;
      if (!w) { close(); return; }
      if (w.n === shown) return;
      shown = w.n; close();
      const box = document.createElement("div");
      box.className = "sel-capsule";
      for (const it of w.items) {
        const b = document.createElement("button");
        b.type = "button"; b.className = "tb-btn"; b.title = it.hint ? `${it.label}（${it.hint}）` : it.label; b.setAttribute("aria-label", it.label);
        b.innerHTML = iconHtml(it.icon ?? "icon-missing");
        if (it.disabled) b.disabled = true;
        b.addEventListener("click", () => {
          let calls: readonly Call[];
          try { calls = it.calls(); d.doc.runGesture(calls, { label: it.label }); }
          catch (err) { d.say(`${it.label}：做不成`); console.warn(`selection capsule ${it.id} refused:`, err); return; }
          d.say(!calls.length || d.doc.lastComments().some((c) => c.code === "selectionUnchanged") ? `${it.label}：选区没有变` : it.label);
          d.wrote();
        });
        box.appendChild(b);
      }
      document.body.appendChild(box);
      const r = d.canvas.getBoundingClientRect(), cx = r.left + w.x, cy = r.top + w.y, bw = box.offsetWidth, bh = box.offsetHeight;
      const top = cy - GAP_PX - bh >= 4 ? cy - GAP_PX - bh : cy + GAP_PX;
      box.style.left = `${Math.max(4, Math.min(innerWidth - bw - 4, cx - bw / 2))}px`;
      box.style.top = `${Math.max(4, Math.min(innerHeight - bh - 4, top))}px`;
      el = box;
    },
    close() { close(); tc.close(); document.removeEventListener("pointerdown", outside, true); window.removeEventListener("keydown", esc, true); },
  };
}
