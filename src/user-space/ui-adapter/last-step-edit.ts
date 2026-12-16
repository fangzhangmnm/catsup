// src/user-space/ui-adapter/last-step-edit.ts —— 马后炮（lastStepEdit；工具仪表盘上方那一格，UX 表第 43 件）：display.lastStepEdit → 一条带「…」的字段条，没有 = 藏起。
// created 2026-12-02 by Claude Opus 5.5。改一格 = ui.set(LAST_STEP_EDIT_GROUP, 键, 值)；点「…」= act(展开 / 折叠)；点关掉 = act(关掉)。
// 开没开不记在这里（交互内核记：以后打数照它定数字键归谁）。摆法同工具仪表盘，归界面小部件 field-strip.ts。
import { LAST_STEP_EDIT_DISMISS, LAST_STEP_EDIT_FOLD, LAST_STEP_EDIT_GROUP, LAST_STEP_EDIT_OPEN, type InteractionUiInterface } from "../interaction/ui-interface.ts";
import { createFieldStrip } from "../../app/ui/field-strip.ts";
import { pointColorPanel } from "./color-panel.ts";
import type { AdapterPart } from "./part.ts";

export function lastStepEditPart(ui: InteractionUiInterface, root: HTMLElement): AdapterPart {
  const tc = ui.cursor(), el = document.createElement("div");
  el.className = "hud fstrip fstrip-last-step once"; el.setAttribute("aria-label", "马后炮：改刚才那一步");
  root.prepend(el);
  const strip = createFieldStrip(el);
  let dirty = true, typed = 0;   // typed = 已经照着打开过的那个记号
  const draw = (): void => {
    const d = ui.display.lastStepEdit;
    if (!d) { el.hidden = true; strip.close(); dirty = false; return; }
    el.hidden = false;
    const plain = (fs: typeof d.bar) => fs.map((f) => ({ ...f, once: false }));   // 整格已经是空心框（马后炮全是 transient），格里不再一格一格画
    dirty = !strip.render({ title: d.title, bar: plain(d.bar), more: plain(d.more), open: d.open, zero: true, note: d.note, confirm: true }, {
      onChange: (f, v, changing) => ui.set(LAST_STEP_EDIT_GROUP, f.key, v, changing),
      onPickColor: (f, path, follow) => pointColorPanel(ui, { group: LAST_STEP_EDIT_GROUP, key: f.key }, path, follow),
      onToggle: (o) => ui.act(o ? LAST_STEP_EDIT_OPEN : LAST_STEP_EDIT_FOLD),
      onDismiss: () => ui.act(LAST_STEP_EDIT_DISMISS),
    });
    if (d.typing > typed && !dirty) {   // F9：打开条上第一格的输入框（和人点那一格一样）
      typed = d.typing;
      el.querySelector<HTMLButtonElement>(".fstrip-bar .strip-value")?.click();
    }
  };
  return {
    sync() { const f = tc.take(); if (f === null || f.has("lastStepEdit") || dirty) draw(); },
    close() { tc.close(); strip.close(); el.remove(); },
  };
}
