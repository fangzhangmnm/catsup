// src/user-space/ui-adapter/view-settings.ts —— 视图设置那扇窗：标题栏上的页签（画风 / 编辑视图 / 单位）、里面一节一节的行、字段和钮（display.viewSettings.window ↔ 控件）。
// created 2026-12-10 by Claude Opus 5.5（画风工单第 3 刀）。同日改：画风的入口列表换成一格选择器（点开 = 带分页的菜单）。照物件设置窗口（./object-window.ts）的做法：只做翻译。
//   display.viewSettings.window 变了 → 照它重画；点一行 / 一颗钮 → ui.act(那一项的 id)；改一格 → ui.set(那一格的 group, key, 值)；
//   标题栏上的页签里换一页 → ui.set(VIEW_SETTINGS_GROUP, VIEW_SETTINGS_PAGE_KEY, 那一页)；点窗上的 × → ui.act(VIEW_SETTINGS_WINDOW)。窗开没开以 display 为准，这里不另记。
//   开窗的钮在右上角那一列（./view-column.ts）。每一项做什么、写到哪都在交互那一侧（src/user-space/interaction/view-settings.ts）。
// 几节怎么画 = ./section-pane.ts。
// 浮窗整页只有一扇，换一份文档接着用；人挪过的位置只在这一次开页面期间记着（不写设备、不写文件）。
import { VIEW_SETTINGS_GROUP, VIEW_SETTINGS_PAGES, VIEW_SETTINGS_PAGE_KEY, VIEW_SETTINGS_WINDOW, type InteractionUiInterface } from "../interaction/ui-interface.ts";
import { createFloatWin, type FloatWin } from "../../app/ui/menu-window.ts";
import { createSectionPane, type SectionPane } from "./section-pane.ts";
import type { AdapterPart } from "./part.ts";

type Pos = Parameters<Parameters<typeof createFloatWin>[0]["store"]["set"]>[1];
/** 现在接着的那一份适配器：点、改一格交给谁；现在开着哪一页。 */
interface Current { page: string; act(id: string): void; set(group: string, key: string, value: string | number | boolean, changing?: boolean): void }
let win: { readonly fw: FloatWin; readonly pane: SectionPane; cur: Current | null; onClosed: (() => void) | null; pos: Pos | null } | null = null;
function windowOnce(): NonNullable<typeof win> {
  if (win) return win;
  const fw = createFloatWin({ id: "viewSettings", title: VIEW_SETTINGS_PAGES[0]!.title, bodyClass: "object-body", store: { get: () => win?.pos ?? null, set: (_id, p) => { if (win) win.pos = p; } },
    onUserClose: () => win?.onClosed?.(),
    tabs: { pick: (id) => win?.cur?.set(VIEW_SETTINGS_GROUP, VIEW_SETTINGS_PAGE_KEY, id) } });
  const pane = createSectionPane(); pane.el.classList.add("view-settings-pane");
  fw.body.append(pane.el);
  win = { fw, pane, cur: null, onClosed: null, pos: null };
  return win;
}

/** beside = 第一次打开时窗摆在谁的左边（右上角那一列）。 */
export function viewSettingsPart(d: { readonly ui: InteractionUiInterface; readonly beside: HTMLElement }): AdapterPart {
  const { ui } = d, tc = ui.cursor();
  const cur: Current = { page: VIEW_SETTINGS_PAGES[0]!.id, act: (id) => ui.act(id), set: (g, k, v, changing) => ui.set(g, k, v, changing) };
  return {
    sync() {
      const f = tc.take();
      if (f && !f.has("viewSettings")) return;
      const o = ui.display.viewSettings.window;
      if (!o) {
        if (win && win.cur === cur) { win.fw.setWanted(false); win.pane.clear(); }
        return;
      }
      const w = windowOnce();
      cur.page = o.page;
      w.cur = cur; w.onClosed = () => { if (ui.display.viewSettings.window) ui.act(VIEW_SETTINGS_WINDOW); };   // 人点了窗上的 × = 交回开关这扇窗的动作
      w.fw.setTabs(VIEW_SETTINGS_PAGES.map((p) => ({ id: p.id, label: p.title })), o.page);
      w.pane.set(o.sections, cur);
      w.fw.setWanted(true, d.beside, "beside");
      w.fw.clamp();
    },
    close() {
      tc.close();
      if (win && win.cur === cur) { win.cur = null; win.onClosed = null; win.fw.setWanted(false); win.pane.clear(); }
    },
  };
}
