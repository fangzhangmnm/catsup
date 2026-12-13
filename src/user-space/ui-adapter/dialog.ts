// src/user-space/ui-adapter/dialog.ts —— 弹窗：display.dialog ↔ 一扇浮窗（标题、几节字段、一句为什么、取消和确定）。
// created 2026-12-12 by Claude Fable 5.2（绘制工单第 20 刀）。只做翻译：
//   display.dialog 变了 → 照它重画；改一格 → ui.set(那一格的 group, key, 值)；点确定 / 取消 → ui.act(那一项的 id)；点窗上的 × = 取消。
//   弹窗开了 / 关了 → 窗口系统的 holdWindowsForDialog（别的浮窗照各自的声明藏起、关了复原；src/app/ui/float-host.ts ④）。
// 弹窗是模态的，但画成一扇能拖的浮窗（预演在画布上，人要能把窗挪开看）；模态是交互内核拦出来的，不是罩子。
// 开没开以 display 为准，这里不另记。几节的画法和视图设置那扇窗是同一份（./view-settings.ts 的 drawSections）。
// 浮窗整页只有一扇，换一份文档接着用；人挪过的位置只在这一次开页面期间记着。
import type { InteractionUiInterface } from "../interaction/ui-interface.ts";
import { createFloatWin, type FloatWin } from "../../app/ui/menu-window.ts";
import { holdWindowsForDialog } from "../../app/ui/float-host.ts";
import { fieldEditing } from "../../app/ui/field-control.ts";
import { drawSections, type SectionsHost } from "./view-settings.ts";
import type { AdapterPart } from "./part.ts";

type Pos = Parameters<Parameters<typeof createFloatWin>[0]["store"]["set"]>[1];
interface Current extends SectionsHost { cancel(): void; confirm(): void }
let win: { readonly fw: FloatWin; readonly pane: HTMLElement; readonly note: HTMLElement; cur: Current | null; onClosed: (() => void) | null; pos: Pos | null } | null = null;
function windowOnce(): NonNullable<typeof win> {
  if (win) return win;
  const fw = createFloatWin({ id: "dialog", title: "", bodyClass: "object-body", keepDuringDialog: true, store: { get: () => win?.pos ?? null, set: (_id, p) => { if (win) win.pos = p; } },
    onOpenChange: (o) => { if (!o) win?.onClosed?.(); } });
  const wrap = document.createElement("div"); wrap.className = "dialog-pane";
  const pane = document.createElement("div"); pane.className = "object-pane";
  const note = document.createElement("div"); note.className = "object-note is-warn"; note.hidden = true;
  const row = document.createElement("div"); row.className = "dialog-actions";
  const no = document.createElement("button"); no.type = "button"; no.dataset.item = "cancel";
  const yes = document.createElement("button"); yes.type = "button"; yes.className = "is-primary"; yes.dataset.item = "confirm";
  no.addEventListener("click", () => win?.cur?.cancel());
  yes.addEventListener("click", () => win?.cur?.confirm());
  row.append(no, yes); wrap.append(pane, note, row); fw.body.append(wrap);
  win = { fw, pane, note, cur: null, onClosed: null, pos: null };
  return win;
}

/** beside = 第一次打开时窗摆在谁的左边（右上角那一列）。 */
export function dialogPart(d: { readonly ui: InteractionUiInterface; readonly beside: HTMLElement }): AdapterPart {
  const { ui } = d, tc = ui.cursor();
  let syncing = false, pending = false, shownN = 0;
  const cur: Current = { act: (id) => ui.act(id), set: (g, k, v) => ui.set(g, k, v), cancel: () => { const o = ui.display.dialog; if (o) ui.act(o.cancel.id); }, confirm: () => { const o = ui.display.dialog; if (o) ui.act(o.confirm.id); } };
  const shut = (): void => {
    pending = false;
    if (win?.fw.isOpen() && win.cur === cur) { syncing = true; win.fw.close(); syncing = false; }
    holdWindowsForDialog(false);
  };
  return {
    sync() {
      const f = tc.take();
      if (f && !f.has("dialog") && !pending) return;
      const o = ui.display.dialog;
      if (!o) { shut(); return; }
      const w = windowOnce();
      w.cur = cur; w.onClosed = () => { if (!syncing && ui.display.dialog) cur.cancel(); };   // 人点了窗上的 × = 取消
      w.fw.setTitle(o.title);
      const fresh = o.n !== shownN;   // 新开的一扇：不管上一扇里正在打什么，照新的画
      if (!fresh && fieldEditing(w.pane)) pending = true;   // 正在打数：重画会把框换掉
      else { pending = false; shownN = o.n; drawSections(w.pane, o.sections, cur); }
      w.note.hidden = o.note === null; w.note.textContent = o.note ?? "";
      const [no, yes] = [...w.fw.body.querySelectorAll<HTMLButtonElement>(".dialog-actions button")];
      no!.textContent = o.cancel.label; yes!.textContent = o.confirm.label; yes!.classList.toggle("is-disabled", o.note !== null);
      holdWindowsForDialog(true);
      if (!w.fw.isOpen()) { syncing = true; w.fw.open(d.beside, "beside"); syncing = false; }
      w.fw.clamp();
    },
    close() {
      tc.close();
      if (win && win.cur === cur) { shut(); win.cur = null; win.onClosed = null; win.pane.replaceChildren(); }
    },
  };
}
