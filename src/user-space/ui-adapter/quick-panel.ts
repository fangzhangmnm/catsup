// src/user-space/ui-adapter/quick-panel.ts —— 快捷按键面板（模式工具的常用选项面板 = 快捷面板，用语规范 H33）：左上 ☰ 下面那一块，可以多行。
// created 2026-12-12 by Claude Opus 5.5（绘制工单第 19 刀；原来这里是 on-screen-keys.ts「☰ 下面那一行屏幕上的键」，2026-12-11 Opus）。
// 装三样（从左到右）：
//   · display.toolConfig.actions = 工具类型声明的钮（绘制工单第 25 刀：画笔 / 橡皮切换、吸管）：点了 = ui.act(id)；state on = 亮着。
//   · display.toolConfig.quick = 声明里 pinned 是 quick 的工具选项：一格一个控件（field-control.ts，和工具仪表盘同一份），改了 = ui.set。一直露（tentative，user 12-12）。
//   · 没有键盘时的 Shift 钮：display.shiftKey 有才露，小字 = 这一刻 Shift 的意思；点一下锁住、再点一下放开（切换），交给 latchKey，不经交互内核
//     （user 12-11「把shift换成切换的」）。给不给 latchKey 由壳照「这台设备有没有触屏」定，这里不认设备。
//   右键钮（「…」）2026-12-12 搬到顶栏「层级 · 物体 · 模式」后面 = menu-key.ts。
// 什么都没有 = 整块藏起来。左栏让出的高度（--quick-reserve）照这一块实际的高度（多行时跟着长）：排版的记忆，只写这一个 CSS 变量。
import type { InteractionUiInterface } from "../interaction/ui-interface.ts";
import { mountOnScreenKeyRow } from "../../app/ui/on-screen-key-row.ts";
import { fieldControl, fieldEditing } from "../../app/ui/field-control.ts";
import { fitIconCellLabel, iconCellHtml } from "../../app/ui/icon-grid.ts";
import { pointColorPanel } from "./color-panel.ts";
import type { AdapterPart } from "./part.ts";

const SHIFT = "shift";

export function quickPanelPart(ui: InteractionUiInterface, el: HTMLElement, latchKey?: (key: "shift", on: boolean) => void): AdapterPart {
  const tc = ui.cursor();
  const keys = document.createElement("div"); keys.className = "quick-keys";
  const fields = document.createElement("div"); fields.className = "quick-fields";
  const acts = document.createElement("div"); acts.className = "quick-keys quick-actions";
  el.append(acts, keys, fields);
  let actsSig = "";
  // 锁着的时候钮不藏（界面小部件的规矩）；这一刻 Shift 没有意思 = 钮上只写键名，不留上一刻的意思（2026-12-11）。
  let latched = false;
  const row = mountOnScreenKeyRow(keys, { latch: (id, on) => { if (id !== SHIFT) return; latched = on; latchKey?.("shift", on); push(); }, tap: () => {} });
  const reserve = (): void => { document.body.style.setProperty("--quick-reserve", el.hidden ? "0px" : `${el.offsetHeight + 22}px`); };
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(reserve) : null;
  ro?.observe(el);
  function push(): void {
    const s = ui.display.shiftKey;
    row.set(latchKey && s ? { latch: { id: SHIFT, label: s.does, icon: "key-shift", title: `点一下锁住 Shift、再点一下放开：${s.does}` } }
      : latchKey && latched ? { latch: { id: SHIFT, label: "Shift", icon: "key-shift", title: "Shift 锁着：这一下里 Shift 没有意思；再点一下放开" } } : {});
    const a = ui.display.toolConfig.actions, sig = JSON.stringify(a);
    if (sig !== actsSig) {
      actsSig = sig;
      acts.replaceChildren(...a.map((it) => {
        const b = document.createElement("button"); b.type = "button"; b.className = `tb-btn osk-tap${it.state === "on" ? " held" : ""}`; b.title = it.hint ?? it.label;
        b.innerHTML = iconCellHtml({ label: it.label, ...(it.icon ? { icon: it.icon } : {}) });
        b.addEventListener("pointerdown", (ev) => ev.preventDefault());   // 不抢焦点
        b.addEventListener("click", () => ui.act(it.id));
        queueMicrotask(() => fitIconCellLabel(b));
        return b;
      }));
      acts.hidden = a.length === 0;
    }
    const q = ui.display.toolConfig.quick;
    if (!fieldEditing(fields)) {
      fields.replaceChildren(...q.map((f) => { const c = fieldControl(f.def, f.value, (v) => ui.set(f.group, f.key, v), { pickColor: () => pointColorPanel(ui, f) }); if (f.once) c.classList.add("once"); if (f.readOnly) c.classList.add("read-only"); return c; }));
      fields.hidden = q.length === 0;
    }
    el.hidden = keys.hidden && q.length === 0 && a.length === 0;
    reserve();
  }
  push();
  return {
    sync() { const f = tc.take(); if (f && !f.has("shiftKey") && !f.has("toolConfig")) return; push(); },
    close() { tc.close(); ro?.disconnect(); row.close(); acts.remove(); keys.remove(); fields.remove(); el.hidden = true; document.body.style.removeProperty("--quick-reserve"); },
  };
}
