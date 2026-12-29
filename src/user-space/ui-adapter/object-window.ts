// src/user-space/ui-adapter/object-window.ts —— 物件设置窗口：左上那颗钮、一扇浮窗、标题栏上的页签、里面一节一节的字段（display.object ↔ 字段的控件）。
// created 2026-12-07 by Claude Fable 5.2（UX 表第 58 件）。讨论 ai-docs/talks/20261207-object-settings-window-survey.md。
// 这里只做翻译：display.object 变了 → 照它重画窗里的几节；人改了一格 → ui.set(那一格的 group, key, 值)；标题栏上的页签里换一页 → ui.set(OBJECT_GROUP, OBJECT_PAGE_KEY, 那一页)；
//   点了窗里的一个钮 → ui.act(那一项的 id)；点左上那颗钮、点窗上的 × → ui.act(OBJECT_WINDOW)。窗开没开以 display 为准（那一栏是不是 null），这里不另记。
// 盯着谁、有哪几节、每一格读哪里写哪里都在交互那一侧（src/user-space/interaction/object-window.ts）。
// 几节怎么画（块、一格一行、行高）= ./section-pane.ts，这里只多第一行「盯着的是谁」。
// 浮窗整页只有一扇，换一份文档接着用（位置只在这一次开页面期间记着，不写设备、不写文件；和层级窗口同一个做法）；钮跟着这一份适配器装、拆。
import { uiText } from "../../controller/ui-language.ts";
import { OBJECT_GROUP, OBJECT_PAGES, OBJECT_PAGE_KEY, OBJECT_WINDOW, WINDOW_PLACE_GROUP, windowPlaceKey, type InteractionUiInterface, type ObjectWindowDisplay } from "../interaction/ui-interface.ts";
import { iconHtml } from "../../app/ui/icon.ts";
import { createFloatWin, type FloatWin } from "../../app/ui/menu-window.ts";
import { createSectionPane, type SectionPane } from "./section-pane.ts";
import type { AdapterPart } from "./part.ts";

type Pos = Parameters<Parameters<typeof createFloatWin>[0]["store"]["set"]>[1];
/** 现在接着的那一份适配器：改一格、点一个钮、换一页交给谁；现在开着哪一页。 */
interface Current { page: string; set(group: string, key: string, value: string | number | boolean, changing?: boolean): void; act(id: string): void; place(): Pos | null; moved(p: Pos): void }
/** 整页一扇：窗、里面装字段的那一块、现在接着的那一份（换一份文档 = 换掉）。 */
let win: { readonly fw: FloatWin; readonly pane: SectionPane; cur: Current | null; onClosed: (() => void) | null } | null = null;
function windowOnce(): NonNullable<typeof win> {
  if (win) return win;
  const fw = createFloatWin({ id: "object", title: OBJECT_PAGES[0].title, bodyClass: "object-body", store: { get: () => win?.cur?.place() ?? null, set: (_id, p) => win?.cur?.moved(p) }, onUserClose: () => win?.onClosed?.(),
    tabs: { pick: (id) => win?.cur?.set(OBJECT_GROUP, OBJECT_PAGE_KEY, id) } });
  const pane = createSectionPane({ blocks: true });
  fw.body.append(pane.el);
  win = { fw, pane, cur: null, onClosed: null };
  return win;
}

/** 第一行：盯着的是谁 + 带着的修改器的小图标（2026-12-09；点了 = 交回 id）。 */
function whoLine(d: ObjectWindowDisplay, cur: Current): HTMLElement {
  const who = document.createElement("div"); who.className = "object-who"; who.innerHTML = iconHtml(d.icon);
  const text = document.createElement("span"); text.textContent = d.who; who.append(text);
  for (const b of d.badges ?? []) {
    const k = document.createElement("button"); k.type = "button"; k.className = `object-badge${b.on ? "" : " is-off"}`; k.title = b.label; k.setAttribute("aria-label", b.label); k.innerHTML = iconHtml(b.icon);
    k.addEventListener("click", () => cur.act(b.id));
    who.append(k);
  }
  return who;
}

/** before = 钮插在谁前面（左上那一排）；beside = 第一次打开时窗摆在谁的左边（右上角那一列：层级窗口在左、这扇窗在右，两扇不叠在一起；人拖过之后照拖到的位置）。 */
export function objectWindowPart(d: { readonly ui: InteractionUiInterface; readonly before: HTMLElement; readonly beside: HTMLElement }): AdapterPart {
  const { ui } = d, tc = ui.cursor();
  const btn = document.createElement("button");
  btn.type = "button"; btn.className = "tb-btn gizmo-object"; btn.title = uiText("物件设置", "Object settings"); btn.innerHTML = iconHtml("object"); btn.setAttribute("aria-pressed", "false");
  btn.addEventListener("click", () => ui.act(OBJECT_WINDOW));
  d.before.before(btn);
  const cur: Current = { page: OBJECT_PAGES[0].id, set: (group, key, value, changing) => ui.set(group, key, value, changing), act: (id) => ui.act(id),
    place: () => ui.display.places[OBJECT_WINDOW] ?? null,   // 窗开的时候照它摆（这一份文档上次摆在哪；2026-12-09）
    moved: (p) => { ui.set(WINDOW_PLACE_GROUP, windowPlaceKey(OBJECT_WINDOW, "left"), p.left); ui.set(WINDOW_PLACE_GROUP, windowPlaceKey(OBJECT_WINDOW, "top"), p.top); } };
  return {
    sync() {
      const f = tc.take();
      if (f && !f.has("object")) return;
      const o = ui.display.object;
      btn.setAttribute("aria-pressed", String(o !== null));
      if (!o) {
        if (win && win.cur === cur) { win.fw.setWanted(false); win.pane.clear(); }
        return;
      }
      const w = windowOnce();
      cur.page = o.page;
      w.cur = cur; w.onClosed = () => { if (ui.display.object) ui.act(OBJECT_WINDOW); };   // 人点了窗上的 × = 交回开关这扇窗的动作
      w.fw.setTabs(OBJECT_PAGES.map((p) => ({ id: p.id, label: p.title })), o.page);
      w.pane.set(o.sections, cur, { lead: whoLine(o, cur) });
      w.fw.setWanted(true, d.beside, "beside");
      w.fw.clamp();
    },
    close() {
      tc.close(); btn.remove();
      if (win && win.cur === cur) { win.cur = null; win.onClosed = null; win.fw.setWanted(false); win.pane.clear(); }
    },
  };
}
