// src/user-space/ui-adapter/dialog.ts —— 弹窗：display.dialog ↔ 一扇浮窗（标题、几节字段、一句为什么、取消和确定）。
// created 2026-12-12 by Claude Fable 5.2（绘制工单第 20 刀）。只做翻译：
//   display.dialog 变了 → 照它重画；改一格 → ui.set(那一格的 group, key, 值)；点确定 / 取消 → ui.act(那一项的 id)；点窗上的 × = 取消。
//   弹窗开了 / 关了 → 窗口系统的 holdForDialog（别的浮窗照各自的声明藏起、关了复原；src/app/ui/float-host.ts ④）。
// 弹窗是模态的，但画成一扇能拖的浮窗（预演在画布上，人要能把窗挪开看）；模态是交互内核拦出来的，不是罩子。
// 开没开以 display 为准，这里不另记。几节怎么画 = ./section-pane.ts。
// 浮窗整页只有一扇，换一份文档接着用；人挪过的位置只在这一次开页面期间记着。
import type { InteractionUiInterface } from "../interaction/ui-interface.ts";
import { createFloatWin, type FloatWin } from "../../app/ui/menu-window.ts";
import { holdForDialog } from "../../app/ui/float-host.ts";
import { createSectionPane, type SectionHost, type SectionPane } from "./section-pane.ts";
import type { AdapterPart } from "./part.ts";

type Pos = Parameters<Parameters<typeof createFloatWin>[0]["store"]["set"]>[1];
interface Current extends SectionHost { cancel(): void; confirm(): void }
let win: { readonly fw: FloatWin; readonly pane: SectionPane; readonly note: HTMLElement; cur: Current | null; onClosed: (() => void) | null; pos: Pos | null } | null = null;
function windowOnce(): NonNullable<typeof win> {
  if (win) return win;
  const fw = createFloatWin({ id: "dialog", title: "", bodyClass: "object-body", keepDuringDialog: true, store: { get: () => win?.pos ?? null, set: (_id, p) => { if (win) win.pos = p; } },
    onUserClose: () => win?.onClosed?.() });
  const wrap = document.createElement("div"); wrap.className = "dialog-pane";
  const pane = createSectionPane();
  const note = document.createElement("div"); note.className = "object-note is-warn"; note.hidden = true;
  const row = document.createElement("div"); row.className = "dialog-actions";
  const no = document.createElement("button"); no.type = "button"; no.dataset.item = "cancel";
  const yes = document.createElement("button"); yes.type = "button"; yes.className = "is-primary"; yes.dataset.item = "confirm";
  no.addEventListener("click", () => win?.cur?.cancel());
  yes.addEventListener("click", () => win?.cur?.confirm());
  row.append(no, yes); wrap.append(pane.el, note, row); fw.body.append(wrap);
  win = { fw, pane, note, cur: null, onClosed: null, pos: null };
  return win;
}

/** beside = 第一次打开时窗摆在谁的左边（右上角那一列）。 */
export function dialogPart(d: { readonly ui: InteractionUiInterface; readonly beside: HTMLElement }): AdapterPart {
  const { ui } = d, tc = ui.cursor();
  let shownN = 0;
  const cur: Current = { act: (id) => ui.act(id), set: (g, k, v, changing) => ui.set(g, k, v, changing), cancel: () => { const o = ui.display.dialog; if (o) ui.act(o.cancel.id); }, confirm: () => { const o = ui.display.dialog; if (o) ui.act(o.confirm.id); } };
  const shut = (): void => {
    if (win && win.cur === cur) { win.fw.setWanted(false); win.pane.clear(); }
    holdForDialog(false);
  };
  return {
    sync() {
      const f = tc.take();
      if (f && !f.has("dialog")) return;
      const o = ui.display.dialog;
      if (!o) { shut(); return; }
      const w = windowOnce();
      w.cur = cur; w.onClosed = () => { if (ui.display.dialog) cur.cancel(); };   // 人点了窗上的 × = 取消
      w.fw.setTitle(o.title);
      w.pane.set(o.sections, cur, { fresh: o.n !== shownN }); shownN = o.n;   // 新开的一扇：不管上一扇里正在打什么，照新的画
      const line = o.note ?? o.question; w.note.hidden = line === null; w.note.textContent = line ?? ""; w.note.classList.toggle("is-warn", o.note !== null);
      const [no, yes] = [...w.fw.body.querySelectorAll<HTMLButtonElement>(".dialog-actions button")];
      no!.textContent = o.cancel.label; yes!.textContent = o.confirm.label; yes!.classList.toggle("is-disabled", o.note !== null);
      holdForDialog(true);
      w.fw.setWanted(true, d.beside, "beside");
      w.fw.clamp();
    },
    close() {
      tc.close();
      if (win && win.cur === cur) { shut(); win.cur = null; win.onClosed = null; }
    },
  };
}
