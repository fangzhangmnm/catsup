// src/user-space/ui-adapter/toolbar.ts —— 左栏：display.rail、display.shortcutTool → 一格一格的钮；点一格 = act(项的 id)。最底下一格 = 进着的快捷工具（UX 表第 40 件）。
// created 2026-12-02 by Claude Fable 5.2（UX 表第 34 件）：从 src/app/boot.ts 的 toolbarPart 原样搬来（2026-12-01 第 33 件写的那一版）。
// 排哪些工具、亮哪一格、进着哪把快捷工具、哪一格灰着都由交互内核交出来；哪一格露着、「…」里有什么 = rail-layout.ts（任何工作台的左栏都走它）；这里只把排好的格子画成钮。
// 2026-12-02（Claude Fable 5.2）：每组各自的「…」收成整条左栏末尾的一个「…」（user：「工具栏的...全统一到一个入口」）。
import type { InteractionActionItem, InteractionUiInterface } from "../interaction/ui-interface.ts";
import { togglePopupMenu } from "../../app/ui/popup-menu.ts";
import { iconHtml } from "../../app/ui/icon.ts";
import type { AdapterPart } from "./part.ts";
import { RailMemory, layoutRail } from "./rail-layout.ts";

export function toolbarPart(ui: InteractionUiInterface, el: HTMLElement): AdapterPart {
  const tc = ui.cursor();
  const memory = new RailMemory();
  const build = (): void => {
    el.replaceChildren();
    const layout = layoutRail(ui.display.rail, memory), shortcut = ui.display.shortcutTool;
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
    for (const c of layout.cells) {
      if (c.kind === "tool") toolBtn(c.item); else sep(c.kind === "group-gap" ? "rail-sep" : "rail-pool-sep");
    }
    if (layout.more) {
      // 整条左栏唯一的矮「…」：点开 = 所有组里「用过才长出来」的工具，组和组之间一条分隔线（user 10-24「工具栏用...不要用小箭头。也是黑色」）；进着的快捷工具藏在里面 = 空心框画在「…」上
      const entries = layout.more;
      sep("rail-sep");
      const m = document.createElement("button");
      m.type = "button"; m.className = `rail-more${layout.moreHoldsShortcut ? " once" : ""}`; m.title = "更多工具"; m.innerHTML = iconHtml("more");
      m.addEventListener("click", () => togglePopupMenu<string>({
        anchor: m, side: "right",
        items: () => entries.map(({ item: x, firstOfGroup }, i) => ({ id: x.id, label: x.label, icon: x.icon, hint: x.disabled, checked: x.state === "held", separatorBefore: firstOfGroup && i > 0 })),
        onPick: (id) => ui.act(id),
      }));
      el.appendChild(m);
    }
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
  const noteUse = (): void => memory.note(ui.display.rail);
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
