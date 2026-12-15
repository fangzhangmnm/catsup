// src/user-space/ui-adapter/view-settings.ts —— 视图设置那扇窗：标题栏上的页签（渲染 / 单位）、里面一节一节的行、字段和钮（display.viewSettings.window ↔ 控件）。
// created 2026-12-10 by Claude Opus 5.5（画风工单第 3 刀）。同日改：画风的入口列表换成一格选择器（点开 = 带分页的菜单）。照物件设置窗口（./object-window.ts）的做法：只做翻译。
//   display.viewSettings.window 变了 → 照它重画；点一行 / 一颗钮 → ui.act(那一项的 id)；改一格 → ui.set(那一格的 group, key, 值)；
//   标题栏上的页签里换一页 → ui.set(VIEW_SETTINGS_GROUP, VIEW_SETTINGS_PAGE_KEY, 那一页)；点窗上的 × → ui.act(VIEW_SETTINGS_WINDOW)。窗开没开以 display 为准，这里不另记。
//   开窗的钮在右上角那一列（./view-column.ts）。每一项做什么、写到哪都在交互那一侧（src/user-space/interaction/view-settings.ts）。
// 浮窗整页只有一扇，换一份文档接着用；人挪过的位置只在这一次开页面期间记着（不写设备、不写文件）。
import { VIEW_SETTINGS_FOLD, VIEW_SETTINGS_GROUP, VIEW_SETTINGS_PAGES, VIEW_SETTINGS_PAGE_KEY, VIEW_SETTINGS_WINDOW, type InteractionActionItem, type InteractionUiInterface, type InteractionPicker, type InteractionPickerNode, type InteractionSection } from "../interaction/ui-interface.ts";
import { togglePopupMenu } from "../../app/ui/popup-menu.ts";
import { iconHtml } from "../../app/ui/icon.ts";
import { createFloatWin, type FloatWin } from "../../app/ui/menu-window.ts";
import { createTreeSelectField, fieldControl, fieldEditing, type TreeSelectItem } from "../../app/ui/field-control.ts";
import { pointColorPanel } from "./color-panel.ts";
import type { AdapterPart } from "./part.ts";

type Pos = Parameters<Parameters<typeof createFloatWin>[0]["store"]["set"]>[1];
/** 现在接着的那一份适配器：点、改一格交给谁；现在开着哪一页。 */
interface Current { page: string; act(id: string): void; set(group: string, key: string, value: string | number | boolean): void }
/** 画几节时点、改一格交给谁。 */
export type SectionsHost = Pick<Current, "act" | "set">;
let win: { readonly fw: FloatWin; readonly pane: HTMLElement; cur: Current | null; onClosed: (() => void) | null; pos: Pos | null } | null = null;
function windowOnce(): NonNullable<typeof win> {
  if (win) return win;
  const fw = createFloatWin({ id: "viewSettings", title: VIEW_SETTINGS_PAGES[0]!.title, bodyClass: "object-body", store: { get: () => win?.pos ?? null, set: (_id, p) => { if (win) win.pos = p; } },
    onUserClose: () => win?.onClosed?.(),
    tabs: { pick: (id) => win?.cur?.set(VIEW_SETTINGS_GROUP, VIEW_SETTINGS_PAGE_KEY, id) } });
  const pane = document.createElement("div"); pane.className = "object-pane view-settings-pane";
  fw.body.append(pane);
  win = { fw, pane, cur: null, onClosed: null, pos: null };
  return win;
}

/** 一项画成一颗钮（图标 + 字）：开着 = 亮；灰着 = 点了照样交回（交互内核说为什么）。 */
function itemButton(it: InteractionActionItem, cls: string, cur: SectionsHost): HTMLButtonElement {
  const b = document.createElement("button"); b.type = "button"; b.className = `${cls}${it.state === "on" ? " is-on" : ""}${it.disabled ? " is-disabled" : ""}`; b.dataset.item = it.id;
  b.title = it.disabled ? `${it.label}：${it.disabled}` : it.hint ?? it.label;
  if (it.state === "on") b.setAttribute("aria-pressed", "true");
  if (it.icon) b.innerHTML = iconHtml(it.icon);
  const t = document.createElement("span"); t.textContent = it.label; b.append(t);
  b.addEventListener("click", () => cur.act(it.id));
  return b;
}
/** 选择器：一格「名字 + 钮面」（和下拉同一个样子）；点开 = 带分类、能展开收起的树（界面零件库 0.9.2 的 select-field），点一项 = 交回它的 id。
 *  树的第一级画成弹层顶上一排页签、下面是这一页的树（零件库 0.9.3 的 topTabs；屏幕和画风工单第 23 件，user 12-14「第一级还是tab，下面是可以下拉的列表」）。 */
function pickerControl(p: InteractionPicker, cur: SectionsHost): HTMLElement {
  const wrap = document.createElement("label"); wrap.className = "strip-field"; if (p.key) wrap.dataset.field = p.key;
  const lab = document.createElement("span"); lab.className = "strip-label"; lab.textContent = p.label;
  const tabs = p.tree.some((n) => n.children?.length);   // 第一级有分类才排成页签；平铺的一列（环境、主题色……）不排
  const toItem = (n: InteractionPickerNode): TreeSelectItem => ({ value: n.id, label: n.label, ...(n.short ? { short: n.short } : {}), ...(n.hint ? { hint: n.hint } : {}), ...(n.disabled ? { disabled: n.disabled } : {}), ...(n.children ? { children: n.children.map(toItem) } : {}) });
  const f = createTreeSelectField({ items: () => p.tree.map(toItem), value: () => p.current ?? p.value, onChange: (id) => cur.act(id), topTabs: tabs ? { moreTitle: "别的几页" } : false, className: "strip-select cu-select-field view-settings-picker" });
  f.el.title = p.hint ?? p.value;
  if (p.label) wrap.append(lab);
  wrap.append(f.el);
  return wrap;
}
/** 把几节平铺着画进 pane（视图设置那扇窗、弹窗共用这一份画法；绘制工单第 20 刀交出去的）。 */
export function drawSections(pane: HTMLElement, sections: readonly InteractionSection[], cur: SectionsHost): void {
  const kids: HTMLElement[] = [];
  for (const s of sections) {
    const sec = document.createElement("div"); sec.className = `object-section${s.sub ? " is-sub" : ""}`; sec.dataset.section = s.id;
    if (s.fold && s.title) {   // 能折的一节：标题是一颗钮（▸ / ▾ + 标题 + 折着时每格现在的值）；有选择器 = 画在标题行右边（这一节的预设，折着也看得见；2026-12-15 屏幕和画风工单第 74 件）
      const h = document.createElement("button"); h.type = "button"; h.className = `object-section-title view-fold${s.fold.open ? " is-open" : ""}`; h.setAttribute("aria-expanded", String(s.fold.open));
      const c = document.createElement("span"); c.className = "view-fold-caret"; c.setAttribute("aria-hidden", "true"); c.textContent = s.fold.open ? "▾" : "▸";
      const t = document.createElement("span"); t.className = "view-fold-title"; t.textContent = s.title;
      h.append(c, t);
      if (!s.fold.open && s.fold.summary) { const m = document.createElement("span"); m.className = "view-fold-summary"; m.textContent = s.fold.summary; h.append(m); h.title = s.fold.summary; }
      h.addEventListener("click", () => cur.act(`${VIEW_SETTINGS_FOLD}${s.id}`));
      if (s.picker) {
        const row = document.createElement("div"); row.className = "view-fold-head";
        const pc = pickerControl(s.picker, cur); pc.classList.add("view-fold-preset");
        if (!s.fold.open) h.querySelector(".view-fold-summary")?.remove();   // 预设就是这一节的摘要：折着时不再写一排每格的值
        row.append(h, pc); sec.append(row);
      } else sec.append(h);
      if (!s.fold.open) { sec.classList.add("is-folded"); kids.push(sec); continue; }
    } else if (s.title) { const h = document.createElement("div"); h.className = "object-section-title"; const t = document.createElement("span"); t.textContent = s.title; h.append(t); sec.append(h); }
    const host: HTMLElement = s.inline ? Object.assign(document.createElement("div"), { className: "object-inline" }) : sec;   // 排一排：选择器和几格放进同一行
    if (s.inline) sec.append(host);
    if (s.picker && !s.fold) host.append(pickerControl(s.picker, cur));
    for (const f of s.fields) { const r = document.createElement("div"); r.className = "object-row"; const c = fieldControl(f.def, f.value, (v) => cur.set(f.group, f.key, v), { zero: true, pickColor: () => pointColorPanel(cur, f) }); c.dataset.field = f.key; r.append(c); host.append(r); }
    if (s.note) { const n = document.createElement("div"); n.className = `object-note${s.warn ? " is-warn" : ""}`; n.textContent = s.note; sec.append(n); }
    if (s.items.length) { const r = document.createElement("div"); r.className = "object-items"; for (const it of s.items) r.append(itemButton(it, "object-item", cur)); sec.append(r); }
    kids.push(sec);
  }
  pane.replaceChildren(...kids);
}

/** beside = 第一次打开时窗摆在谁的左边（右上角那一列）。 */
export function viewSettingsPart(d: { readonly ui: InteractionUiInterface; readonly beside: HTMLElement }): AdapterPart {
  const { ui } = d, tc = ui.cursor();
  let pending = false;
  const cur: Current = { page: VIEW_SETTINGS_PAGES[0]!.id, act: (id) => ui.act(id), set: (g, k, v) => ui.set(g, k, v) };
  return {
    sync() {
      const f = tc.take();
      if (f && !f.has("viewSettings") && !pending) return;
      const o = ui.display.viewSettings.window;
      if (!o) {
        pending = false;
        if (win && win.cur === cur) win.fw.setWanted(false);
        return;
      }
      const w = windowOnce();
      cur.page = o.page;
      w.cur = cur; w.onClosed = () => { if (ui.display.viewSettings.window) ui.act(VIEW_SETTINGS_WINDOW); };   // 人点了窗上的 × = 交回开关这扇窗的动作
      w.fw.setTabs(VIEW_SETTINGS_PAGES.map((p) => ({ id: p.id, label: p.title })), o.page);
      if (fieldEditing(w.pane)) pending = true;   // 正在打名字：重画会把框换掉
      else { pending = false; drawSections(w.pane, o.sections, cur); }
      w.fw.setWanted(true, d.beside, "beside");
      w.fw.clamp();
    },
    close() {
      tc.close();
      if (win && win.cur === cur) { win.cur = null; win.onClosed = null; win.fw.setWanted(false); win.pane.replaceChildren(); }
    },
  };
}
