// src/user-space/ui-adapter/mode-bar.ts —— 顶栏地址树里的两格：模式下拉、paint target（绘制工单第 22 刀）。
// created 2026-12-12 by Claude Opus 5.5。顶栏的先后 = 层级 → 物体 → 模式 → paint target → 右键（user 12-12）。
// 这里只做翻译：display.mode / display.paintTarget 变了 → 换两颗钮上的字；点了钮 → 贴着钮往下弹一层文字（多级菜单 toggleNavMenuPopup），选了一项 → ui.act(那一项的 id)。
// 有哪几个模式、paint target 能选哪几项、自动 / 手动 UV 那一句都在交互那一侧（src/user-space/interaction/mode-bar.ts）。
// paint target 那颗钮是这一刀新摆的（user 12-12 把 paint target 定在顶栏的地址树里）；不在绘制模式 = 藏起。
import { toggleNavMenuPopup, closeNavMenuPopup } from "../../app/ui/nav-menu.ts";
import { iconHtml } from "../../app/ui/icon.ts";
import type { InteractionActionItem, InteractionUiInterface } from "../interaction/ui-interface.ts";
import type { AdapterPart } from "./part.ts";

const rowsOf = (items: readonly InteractionActionItem[]) => items.map((it) => ({ id: it.id, label: it.label, ...(it.icon ? { icon: it.icon } : {}), ...(it.hint ? { hint: it.hint } : {}),
  ...(it.tip ? { tip: it.tip } : {}), ...(it.state === "on" ? { checked: true } : {}), ...(it.disabled ? { disabled: true } : {}) }));

/** modeSelect = 顶栏现成的模式下拉。交回的 paintTarget = 新摆的那颗钮（右键钮排在它后面）。 */
export function modeBarPart(ui: InteractionUiInterface, modeSelect: HTMLButtonElement): AdapterPart & { readonly paintTarget: HTMLButtonElement } {
  const tc = ui.cursor(), off = new AbortController();
  const target = document.createElement("button");
  target.type = "button"; target.className = "mode-select paint-target"; target.hidden = true;
  modeSelect.after(target);
  modeSelect.disabled = false;
  const pop = (anchor: HTMLElement, items: readonly InteractionActionItem[]): void =>
    toggleNavMenuPopup({ anchor, bands: [], rows: rowsOf(items), place: "below", onPick: (id) => ui.act(id) });
  modeSelect.addEventListener("click", () => pop(modeSelect, ui.display.mode.items), { signal: off.signal });
  target.addEventListener("click", () => { const p = ui.display.paintTarget; if (p) pop(target, p.items); }, { signal: off.signal });
  const draw = (): void => {
    const m = ui.display.mode;
    modeSelect.innerHTML = `${iconHtml(m.icon)}<span class="mode-select-label"></span><span class="mode-select-caret">▾</span>`;
    modeSelect.querySelector(".mode-select-label")!.textContent = m.label;
    modeSelect.title = "模式（换模式）";
    const p = ui.display.paintTarget;
    target.hidden = p === null;
    if (p) {
      target.innerHTML = `${iconHtml("image")}<span class="mode-select-label"></span><span class="paint-target-uv"></span><span class="mode-select-caret">▾</span>`;
      target.querySelector(".mode-select-label")!.textContent = p.label;
      const uv = target.querySelector<HTMLElement>(".paint-target-uv")!;
      uv.textContent = p.uv === "auto" ? "自动 UV" : p.uv === "manual" ? "手动 UV" : "—";
      uv.dataset.uv = p.uv ?? "none";
      target.title = `paint target：画笔写进「${p.label}」这一项。${p.note}`;
    }
  };
  draw();
  return {
    paintTarget: target,
    sync() {
      const f = tc.take();
      if (f && !f.has("mode") && !f.has("paintTarget")) return;
      draw();
    },
    close() { tc.close(); off.abort(); closeNavMenuPopup(); target.remove(); modeSelect.textContent = ""; modeSelect.disabled = true; },
  };
}
