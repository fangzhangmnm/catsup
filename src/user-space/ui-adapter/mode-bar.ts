// src/user-space/ui-adapter/mode-bar.ts —— 顶栏地址树里的模式下拉（绘制工单第 22 刀）。
// created 2026-12-12 by Claude Opus 5.5。顶栏的先后 = 层级 → 物体 → 模式 → 右键（user 12-12）。
// 这里只做翻译：display.mode 变了 → 换钮上的字；点了钮 → 贴着钮往下弹一层文字（多级菜单 toggleNavMenuPopup），选了一项 → ui.act(那一项的 id)。
// 有哪几个模式在交互那一侧（src/user-space/interaction/mode-bar.ts）。
// 2026-12-14（绘制工单第 33 刀）：paint target 那颗钮拿掉了（paint target 改由大纲窗的图层页定；自动 / 手动 UV 挪到工具仪表盘上一格只读的读数）。
import { uiText } from "../../controller/ui-language.ts";
import { toggleNavMenuPopup, closeNavMenuPopup } from "../../app/ui/nav-menu.ts";
import { iconHtml } from "../../app/ui/icon.ts";
import type { InteractionActionItem, InteractionUiInterface } from "../interaction/ui-interface.ts";
import type { AdapterPart } from "./part.ts";

const rowsOf = (items: readonly InteractionActionItem[]) => items.map((it) => ({ id: it.id, label: it.label, ...(it.icon ? { icon: it.icon } : {}), ...(it.hint ? { hint: it.hint } : {}),
  ...(it.tip ? { tip: it.tip } : {}), ...(it.state === "on" ? { checked: true } : {}), ...(it.disabled ? { disabled: true } : {}) }));

/** modeSelect = 顶栏现成的模式下拉。 */
export function modeBarPart(ui: InteractionUiInterface, modeSelect: HTMLButtonElement): AdapterPart {
  const tc = ui.cursor(), off = new AbortController();
  modeSelect.disabled = false;
  modeSelect.addEventListener("click", () => toggleNavMenuPopup({ anchor: modeSelect, bands: [], rows: rowsOf(ui.display.mode.items), place: "below", onPick: (id) => ui.act(id) }), { signal: off.signal });
  const draw = (): void => {
    const m = ui.display.mode;
    modeSelect.innerHTML = `${iconHtml(m.icon)}<span class="mode-select-label"></span><span class="mode-select-caret">▾</span>`;
    modeSelect.querySelector(".mode-select-label")!.textContent = m.label;
    modeSelect.title = uiText("模式（换模式）", "Switch mode");
  };
  draw();
  return {
    sync() {
      const f = tc.take();
      if (f && !f.has("mode")) return;
      draw();
    },
    close() { tc.close(); off.abort(); closeNavMenuPopup(); modeSelect.textContent = ""; modeSelect.disabled = true; },
  };
}
