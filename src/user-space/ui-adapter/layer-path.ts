// src/user-space/ui-adapter/layer-path.ts —— 顶栏下面那一行路径（2026-12-14，Claude Opus 5.5；user 12-14：「最上面一栏下面要显示一行当前层次的路径」）。
// 画在页面上现成的面包屑那一格（index.html 的 #crumbs，老程序 10-25 立的「进组时的面包屑」，新程序之前一直藏着）：不是新的界面元素。
// 这里只做翻译：display.layerPath 变了 → 重画一串段；点了外面的一段 → ui.act(那一段的 id)。每一段是哪一层、点了退到哪在交互那一侧（src/user-space/interaction/layer-path.ts）。
import { iconHtml } from "../../app/ui/icon.ts";
import type { InteractionUiInterface } from "../interaction/ui-interface.ts";
import type { AdapterPart } from "./part.ts";

export function layerPathPart(ui: InteractionUiInterface, el: HTMLElement): AdapterPart {
  const tc = ui.cursor();
  let shown = "";
  const draw = (): void => {
    const items = ui.display.layerPath, sig = JSON.stringify(items);
    if (sig === shown) return;
    shown = sig;
    el.hidden = items === null;
    el.replaceChildren();
    (items ?? []).forEach((it, i) => {
      if (i > 0) { const sep = document.createElement("span"); sep.className = "crumb-sep"; sep.textContent = "›"; el.appendChild(sep); }
      const b = document.createElement("button");
      b.type = "button"; b.className = `crumb${it.state === "on" ? " current" : ""}`;
      b.innerHTML = `${it.icon ? iconHtml(it.icon) : ""}<span class="crumb-label"></span>`;
      b.querySelector(".crumb-label")!.textContent = it.label;
      if (it.tip) b.title = it.tip;
      if (it.state !== "on") b.addEventListener("click", () => ui.act(it.id));
      el.appendChild(b);
    });
  };
  draw();
  return {
    sync() { const f = tc.take(); if (f && !f.has("layerPath")) return; draw(); },
    close() { tc.close(); el.replaceChildren(); el.hidden = true; },
  };
}
