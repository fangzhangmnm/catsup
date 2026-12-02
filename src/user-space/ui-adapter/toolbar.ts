// src/user-space/ui-adapter/toolbar.ts —— 左栏：display.rail、display.shortcutTool → 一格一格的钮；点一格 = act(项的 id)。最底下一格 = 进着的快捷工具（UX 表第 40 件）。
// created 2026-12-02 by Claude Fable 5.2（UX 表第 34 件）：从 src/app/boot.ts 的 toolbarPart 原样搬来（2026-12-01 第 33 件写的那一版），长什么样、点了做什么没有变。
// 排哪些工具、亮哪一格、进着哪把快捷工具、哪一格灰着都由交互内核交出来；这里留的只有排版的记忆：这次会话每组「用过才长出来」那一段用过哪几把。
import type { InteractionActionItem, InteractionUiInterface, RailGroup } from "../interaction/ui-interface.ts";
import { togglePopupMenu } from "../../app/ui/popup-menu.ts";
import { iconHtml } from "../../app/ui/icon.ts";
import type { AdapterPart } from "./part.ts";

export function toolbarPart(ui: InteractionUiInterface, el: HTMLElement): AdapterPart {
  const tc = ui.cursor();
  /** 这次会话里每组「用过才长出来」那一段用过的工具（项的 id），最近的在前（排版的记忆：只记这次会话；快捷工具不算用过）。 */
  const used = new Map<string, string[]>();
  let heldWas = "";
  /** 每组露哪几格：用过的按最近使用长出来，最多 budget 格；fill 的组用过的不够就按顺序补满；其余收在「…」里。 */
  const shownOf = (g: RailGroup): InteractionActionItem[] => {
    const ids = (used.get(g.id) ?? []).filter((id) => g.pool.some((x) => x.id === id)).slice(0, g.budget);
    if (g.fill) for (const x of g.pool) if (ids.length < g.budget && !ids.includes(x.id)) ids.push(x.id);
    return ids.map((id) => g.pool.find((x) => x.id === id)!);
  };
  const build = (): void => {
    el.replaceChildren();
    const groups = ui.display.rail, shortcut = ui.display.shortcutTool;
    const sep = (cls: string): void => { const d = document.createElement("div"); d.className = cls; d.setAttribute("aria-hidden", "true"); el.appendChild(d); };
    // 实心框 = 手上的模式工具；进着的快捷工具画空心框（.once；UX 表第 1 件）
    const toolBtn = (it: InteractionActionItem): void => {
      const b = document.createElement("button");
      b.className = `tb-btn${it.disabled ? " placeholder" : ""}${it.state === "held" ? " active" : ""}${it.state === "shortcut" ? " once" : ""}`; b.type = "button";
      b.title = it.disabled ? `${it.label}（${it.disabled}）` : it.label;
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), use = document.createElementNS("http://www.w3.org/2000/svg", "use");
      svg.setAttribute("class", "ico"); svg.setAttribute("aria-hidden", "true"); use.setAttribute("href", `#${it.icon ?? "icon-missing"}`); svg.appendChild(use); b.appendChild(svg);
      if (it.disabled) b.setAttribute("aria-disabled", "true");
      b.addEventListener("click", () => ui.act(it.id));
      el.appendChild(b);
    };
    groups.forEach((g, gi) => {
      if (gi > 0) sep("rail-sep");
      for (const it of g.pinned) toolBtn(it);
      const shown = shownOf(g), folded = g.pool.length > shown.length;
      if ((shown.length || folded) && g.pinned.length) sep("rail-pool-sep");
      for (const it of shown) toolBtn(it);
      if (!folded) return;
      // 矮的「…」展开条：点开 = 这一段的全部工具（老页面 mkMore 同一个样子；user 10-24「工具栏用...不要用小箭头。也是黑色」）；进着的快捷工具收在里面 = 空心框画在「…」上
      const m = document.createElement("button");
      m.type = "button"; m.className = `rail-more${g.pool.some((x) => x.state === "shortcut") && !shown.some((x) => x.state === "shortcut") ? " once" : ""}`; m.title = "这一组的全部工具"; m.innerHTML = iconHtml("more");
      m.addEventListener("click", () => togglePopupMenu<string>({
        anchor: m, side: "right",
        items: () => g.pool.map((x) => ({ id: x.id, label: x.label, icon: x.icon, hint: x.disabled, checked: x.state === "held" })),
        onPick: (id) => ui.act(id),
      }));
      el.appendChild(m);
    });
    // 左栏底部快捷工具那一格（UX 表第 40 件；user 11-30：「如果在临时快捷工具的时候，左栏下面会有一个图标显示是哪个快捷工具。可以用文字。但是要方块，和图标一样大。
    //   这样永远有一个高亮。也可以点左栏取消退出快捷工具」）：进着时放它的图标、画空心框，点 = act(那一项的 id) = 退出；没进着 = 空着的一格（占着位置，左栏不跳）。
    sep("rail-sep");
    const slot = document.createElement("button");
    slot.type = "button"; slot.className = `tb-btn rail-shortcut${shortcut ? " once" : ""}`;
    slot.title = shortcut ? `快捷工具：${shortcut.label}（点一下 = 退出）` : "快捷工具显示在这一格（快捷键进来，做完或取消就退出）";
    if (shortcut?.icon) { slot.innerHTML = iconHtml(shortcut.icon); }
    else if (shortcut) { const t = document.createElement("span"); t.className = "rail-shortcut-text"; t.textContent = shortcut.label; slot.appendChild(t); }
    if (shortcut) slot.addEventListener("click", () => ui.act(shortcut.id)); else slot.setAttribute("aria-disabled", "true");
    el.appendChild(slot);
  };
  /** 常驻的那把换了 = 记进它那一组「用过」的最前面。 */
  const noteUse = (): void => {
    for (const g of ui.display.rail) {
      const held = g.pool.find((x) => x.state === "held");
      if (!held || held.id === heldWas) continue;
      used.set(g.id, [held.id, ...(used.get(g.id) ?? []).filter((x) => x !== held.id)]);
    }
    heldWas = ui.display.rail.flatMap((g) => [...g.pinned, ...g.pool]).find((x) => x.state === "held")?.id ?? "";
  };
  noteUse(); build();
  return {
    sync() {
      const f = tc.take();
      if (f && !f.has("rail") && !f.has("shortcutTool")) return;
      noteUse(); build();
    },
    close() { tc.close(); el.replaceChildren(); },
  };
}
