// src/app/selection-window.ts —— 选择小窗（user 11-30 手势基座讨论第六、十六轮：点中已选着的图元 = 选区照旧不变，在光标旁边弹出小窗）。
// created 2026-11-30 by Claude Opus 5.5。项和每一项要跑的调用都是选择工具交的（底座的 state.selectionWindow）；这里只画、点了照它跑一步（进撤销）。
// 画法用现成的弹出菜单（ui/popup-menu.ts，at = 光标处）：扩一圈、缩一圈点完留着（可以连按），别的点完就关；点外面 / Esc 关；起新手势、换工具 = 底座清掉 → 这里也关。
import type { Call } from "../document-model/undo/index.ts";
import type { ToolBase } from "../interface/tools/base.ts";
import type { UiPart } from "./ui-sync.ts";
import { openPopupMenu, type PopupMenuHandle, type PopupMenuItem } from "./ui/popup-menu.ts";

export interface SelectionWindowDoc {
  runGesture(calls: readonly Call[], opts: { readonly label: string }): unknown;
  lastComments(): readonly { readonly code: string }[];
}
type Item = NonNullable<ToolBase["state"]["selectionWindow"]>["items"][number];
/** 一项画成弹出菜单的一行（有 children = 子菜单，弹出菜单只认一层子菜单，再下一层摊平成「组：项」）。 */
const row = (it: Item): PopupMenuItem<string> => ({ id: it.id, label: it.label, ...(it.hint ? { hint: it.hint } : {}),
  ...(it.children ? { children: it.children.flatMap((c) => (c.children ? c.children.map((g) => ({ id: g.id, label: `${c.label}：${g.label}` })) : [{ id: c.id, label: c.label, ...(c.hint ? { hint: c.hint } : {}) }])) } : {}) });
const flat = (xs: readonly Item[]): Item[] => xs.flatMap((x) => (x.children ? flat(x.children) : [x]));
export function selectionWindowPart(d: { readonly base: ToolBase; readonly doc: SelectionWindowDoc; readonly canvas: HTMLElement; readonly say: (t: string) => void; readonly wrote: () => void }): UiPart {
  const tc = d.base.cursor();
  let shown = 0, menu: PopupMenuHandle | null = null;
  const close = (): void => { const m = menu; menu = null; m?.close(); };
  return {
    sync() {
      const f = tc.take();
      if (f && !f.has("selectionWindow")) return;
      const w = d.base.state.selectionWindow;
      if (!w) { close(); return; }
      if (w.n === shown) return;
      shown = w.n; close();
      const r = d.canvas.getBoundingClientRect();
      menu = openPopupMenu<string>({
        anchor: document.body, at: { x: r.left + w.x + 8, y: r.top + w.y + 8 },
        items: () => w.items.map(row),
        onPick: (id) => {
          const it = flat(w.items).find((x) => x.id === id);
          if (!it) return;
          let calls: readonly Call[];
          try { calls = it.calls(); d.doc.runGesture(calls, { label: it.label }); }
          catch (err) { d.say(`${it.label}：做不成`); console.warn(`selection window ${id} refused:`, err); return it.keep ? "keep" : undefined; }
          d.say(!calls.length || d.doc.lastComments().some((c) => c.code === "selectionUnchanged") ? `${it.label}：选区没有变` : it.label);
          d.wrote();
          return it.keep ? "keep" : undefined;
        },
        onClose: () => { menu = null; },
      });
    },
    close() { close(); tc.close(); },
  };
}
