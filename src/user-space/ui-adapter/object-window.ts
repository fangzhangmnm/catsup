// src/user-space/ui-adapter/object-window.ts —— 物件设置窗口：左上那颗钮、一扇浮窗、标题栏上的页签、里面一节一节的字段（display.object ↔ 字段的控件）。
// created 2026-12-07 by Claude Fable 5.2（UX 表第 58 件）。讨论 ai-docs/talks/20261207-object-settings-window-survey.md。
// 这里只做翻译：display.object 变了 → 照它重画窗里的几节；人改了一格 → ui.set(OBJECT_GROUP, 那一格的 key, 值)；标题栏上的页签里换一页 → ui.set(OBJECT_GROUP, OBJECT_PAGE_KEY, 那一页)；
//   点了窗里的一个钮 → ui.act(那一项的 id)；点左上那颗钮、点窗上的 × → ui.act(OBJECT_WINDOW)。窗开没开以 display 为准（那一栏是不是 null），这里不另记。
// 盯着谁、有哪几节、每一格读哪里写哪里都在交互那一侧（src/user-space/interaction/object-window.ts）。
// 一格的控件 = 界面小部件 field-control.ts（带单位的数、下拉、文字，和工具仪表盘同一份）；开关画成勾选框。2026-12-10 起一节 = 一个块（照 Unity 的 Inspector）：标题行 + 一个键一行（标签 | 控件）。
// 浮窗整页只有一扇，换一份文档接着用（位置只在这一次开页面期间记着，不写设备、不写文件；和层级窗口同一个做法）；钮跟着这一份适配器装、拆。
import { OBJECT_GROUP, OBJECT_PAGES, OBJECT_PAGE_KEY, OBJECT_WINDOW, WINDOW_PLACE_GROUP, windowPlaceKey, type InteractionUiInterface, type ObjectField, type ObjectWindowDisplay } from "../interaction/ui-interface.ts";
import { iconHtml } from "../../app/ui/icon.ts";
import { togglePopupMenu } from "../../app/ui/popup-menu.ts";
import { createFloatWin, type FloatWin } from "../../app/ui/menu-window.ts";
import { fieldControl, fieldEditing } from "../../app/ui/field-control.ts";
import type { AdapterPart } from "./part.ts";

type Pos = Parameters<Parameters<typeof createFloatWin>[0]["store"]["set"]>[1];
/** 现在接着的那一份适配器：改一格、点一个钮、换一页交给谁；现在开着哪一页。 */
interface Current { page: string; set(key: string, value: string | number | boolean): void; act(id: string): void; place(): Pos | null; moved(p: Pos): void }
/** 整页一扇：窗、里面装字段的那一块、现在接着的那一份（换一份文档 = 换掉）。 */
let win: { readonly fw: FloatWin; readonly pane: HTMLElement; cur: Current | null; onClosed: (() => void) | null } | null = null;
function windowOnce(): NonNullable<typeof win> {
  if (win) return win;
  const fw = createFloatWin({ id: "object", title: OBJECT_PAGES[0].title, bodyClass: "object-body", store: { get: () => win?.cur?.place() ?? null, set: (_id, p) => win?.cur?.moved(p) }, onOpenChange: (o) => { if (!o) win?.onClosed?.(); },
    tabs: { pick: (id) => win?.cur?.set(OBJECT_PAGE_KEY, id) } });
  const pane = document.createElement("div"); pane.className = "object-pane";
  fw.body.append(pane);
  win = { fw, pane, cur: null, onClosed: null };
  return win;
}

/** 按住一节的小标题拖着换先后（2026-12-09）：松手的位置在同一组的哪一节前面 = 交那一节在 drops 里的 id；在这一组最后 = drops[""]；没有（拖回原处）= 不交。
 *  只判是点还是拖、落在哪；做什么由交互内核定。挪过 4 像素才算拖。 */
function dragByTitle(pane: HTMLElement, h: HTMLElement, sec: HTMLElement, drops: { readonly [before: string]: string }, cur: Current): void {
  h.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    const x0 = e.clientX, y0 = e.clientY, group = sec.dataset.dragGroup;
    let dragging = false, target: string | null = null, marked: HTMLElement | null = null;
    const mates = (): HTMLElement[] => [...pane.querySelectorAll<HTMLElement>(".object-section")].filter((x) => x.dataset.dragGroup === group);
    const mark = (el: HTMLElement | null, end: boolean): void => {
      marked?.classList.remove("is-drop-before", "is-drop-after"); marked = el;
      el?.classList.add(end ? "is-drop-after" : "is-drop-before");
    };
    const move = (ev: PointerEvent): void => {
      if (!dragging && (ev.clientX - x0) * (ev.clientX - x0) + (ev.clientY - y0) * (ev.clientY - y0) < 16) return;
      if (!dragging) { dragging = true; sec.classList.add("is-dragging"); }
      const all = mates(), next = all.find((x) => { const r = x.getBoundingClientRect(); return ev.clientY < r.top + r.height / 2; });
      target = next ? next.dataset.section ?? null : "";
      const ok = target !== null && drops[target] !== undefined;
      mark(ok ? (next ?? all[all.length - 1] ?? null) : null, ok && !next);
    };
    const up = (): void => {
      h.removeEventListener("pointermove", move); h.removeEventListener("pointerup", up); h.removeEventListener("pointercancel", cancel);
      sec.classList.remove("is-dragging"); mark(null, false);
      if (dragging && target !== null && drops[target] !== undefined) cur.act(drops[target]!);
    };
    const cancel = (): void => { target = null; up(); };
    h.setPointerCapture(e.pointerId);
    h.addEventListener("pointermove", move); h.addEventListener("pointerup", up); h.addEventListener("pointercancel", cancel);
  });
}
/** 折起来的块（这扇窗里记着；不进视图、不进文件）。 */
const foldedBlocks = new Set<string>();
/** 勾选框：一个小方块，勾着 = 实心带勾。 */
function checkbox(label: string, on: boolean, onChange: (v: boolean) => void): HTMLButtonElement {
  const b = document.createElement("button"); b.type = "button"; b.className = `inspector-check${on ? " is-on" : ""}`; b.setAttribute("role", "checkbox"); b.setAttribute("aria-checked", String(on)); b.setAttribute("aria-label", label); b.title = `${label}：${on ? "开着" : "关着"}`;
  if (on) b.innerHTML = iconHtml("check");
  b.addEventListener("click", (e) => { e.stopPropagation(); onChange(!on); });
  return b;
}
/** 照 display.object 重画窗里的几节（整块重画）。 */
function draw(pane: HTMLElement, d: ObjectWindowDisplay, cur: Current): void {
  const kids: HTMLElement[] = [];
  const who = document.createElement("div"); who.className = "object-who"; who.innerHTML = iconHtml(d.icon);
  const whoText = document.createElement("span"); whoText.textContent = d.who; who.append(whoText);
  for (const b of d.badges ?? []) {   // 带着的修改器的小图标（2026-12-09）：点了 = 交回 id
    const k = document.createElement("button"); k.type = "button"; k.className = `object-badge${b.on ? "" : " is-off"}`; k.title = b.label; k.setAttribute("aria-label", b.label); k.innerHTML = iconHtml(b.icon);
    k.addEventListener("click", () => cur.act(b.id));
    who.append(k);
  }
  kids.push(who);
  for (const s of d.sections) {
    // 照 Unity 的 Inspector 画成一块（2026-12-10 user「按照一个json块编辑器的思路做」）：标题行 = 折叠箭头、图标、名字、记号 | 启用的勾选框、「⋯」；下面一个键一行（标签 | 控件）
    const sec = document.createElement("div"); sec.className = "object-section inspector-block"; sec.dataset.section = s.id;
    if (s.adder) {   // 「加…」= 一颗撑满的下拉（照 Unity 的 Add Component）
      const b = document.createElement("button"); b.type = "button"; b.className = "inspector-add"; b.textContent = `${s.title ?? "加"} ▾`; b.disabled = s.items.length === 0;
      b.addEventListener("click", () => togglePopupMenu<string>({ anchor: b, align: "start", items: () => s.items.map((it) => ({ id: it.id, label: it.label, ...(it.icon ? { icon: it.icon } : {}), ...(it.hint ? { tip: it.hint } : {}), ...(it.disabled ? { disabled: true } : {}) })), onPick: (id) => cur.act(id) }));
      sec.append(b);
      if (s.note) { const n = document.createElement("div"); n.className = "object-note"; n.textContent = s.note; sec.append(n); }
      kids.push(sec); continue;
    }
    const folded = s.title !== null && foldedBlocks.has(s.id);
    if (s.title) {
      const h = document.createElement("div"); h.className = "object-section-title inspector-head";
      const caret = document.createElement("button"); caret.type = "button"; caret.className = "inspector-caret"; caret.textContent = folded ? "▸" : "▾"; caret.setAttribute("aria-label", folded ? "展开" : "收起");
      caret.addEventListener("click", () => { if (foldedBlocks.has(s.id)) foldedBlocks.delete(s.id); else foldedBlocks.add(s.id); draw(pane, d, cur); });
      h.append(caret);
      if (s.icon) h.insertAdjacentHTML("beforeend", iconHtml(s.icon));
      const t = document.createElement("span"); t.className = "inspector-name"; t.textContent = s.title; h.append(t);
      for (const m of s.marks ?? []) { const k = document.createElement("span"); k.className = "object-section-mark"; k.title = m.hint; k.setAttribute("aria-label", m.hint); k.innerHTML = iconHtml(m.icon); h.append(k); }
      const tail = document.createElement("span"); tail.className = "inspector-tail";
      if (s.toggle) { const f = s.toggle; tail.append(checkbox(f.def.label, f.value === true, (v) => cur.set(f.key, v))); }
      if (s.menu?.length) {
        const m = document.createElement("button"); m.type = "button"; m.className = "inspector-menu"; m.title = "更多"; m.setAttribute("aria-label", `${s.title}：更多`); m.innerHTML = iconHtml("more");
        const items = s.menu;
        m.addEventListener("click", () => togglePopupMenu<string>({ anchor: m, align: "end", items: () => items.map((it) => ({ id: it.id, label: it.label, ...(it.icon ? { icon: it.icon } : {}), ...(it.hint ? { tip: it.hint } : {}), ...(it.disabled ? { disabled: true } : {}) })), onPick: (id) => cur.act(id) }));
        tail.append(m);
      }
      h.append(tail);
      if (s.drag) { sec.dataset.dragGroup = s.drag.group; h.classList.add("is-draggable"); h.title = "按住这一条拖：换先后"; dragByTitle(pane, h, sec, s.drag.drops, cur); }
      sec.append(h);
    }
    if (!folded) {
      const body = document.createElement("div"); body.className = "inspector-body";
      for (const f of s.fields) {
        if (f.def.kind === "bool") { const r = document.createElement("div"); r.className = "inspector-row"; const l = document.createElement("span"); l.className = "strip-label"; l.textContent = f.def.label; r.append(l, checkbox(f.def.label, f.value === true, (v) => cur.set(f.key, v))); r.dataset.field = f.key; body.append(r); continue; }
        const c = fieldControl(f.def, f.value, (v) => cur.set(f.key, v), { zero: true });
        let r: HTMLElement = c;
        if (!c.classList.contains("strip-field")) { r = document.createElement("div"); const l = document.createElement("span"); l.className = "strip-label"; l.textContent = f.def.label; r.append(l, c); }   // 只露图标的下拉自己不带标签
        r.classList.add("inspector-row"); r.dataset.field = f.key; body.append(r);
      }
      if (s.note) { const n = document.createElement("div"); n.className = "object-note"; n.textContent = s.note; body.append(n); }
      if (s.items.length) {
        const r = document.createElement("div"); r.className = "object-items";
        for (const it of s.items) {
          const b = document.createElement("button"); b.type = "button"; b.className = "object-item"; b.dataset.item = it.id; if (it.hint) b.title = it.hint;
          b.innerHTML = it.icon ? iconHtml(it.icon) : "";
          const t = document.createElement("span"); t.textContent = it.label; b.append(t);
          b.addEventListener("click", () => cur.act(it.id));
          r.append(b);
        }
        body.append(r);
      }
      if (body.childNodes.length) sec.append(body);
    }
    kids.push(sec);
  }
  pane.replaceChildren(...kids);
}

/** before = 钮插在谁前面（左上那一排）；beside = 第一次打开时窗摆在谁的左边（右上角那一列：层级窗口在左、这扇窗在右，两扇不叠在一起；人拖过之后照拖到的位置）。 */
export function objectWindowPart(d: { readonly ui: InteractionUiInterface; readonly before: HTMLElement; readonly beside: HTMLElement }): AdapterPart {
  const { ui } = d, tc = ui.cursor();
  const btn = document.createElement("button");
  btn.type = "button"; btn.className = "tb-btn gizmo-object"; btn.title = "物件设置"; btn.innerHTML = iconHtml("object"); btn.setAttribute("aria-pressed", "false");
  btn.addEventListener("click", () => ui.act(OBJECT_WINDOW));
  d.before.before(btn);
  /** 正在照 display 开关窗：这时窗报的「关了」不是人点的。 */
  let syncing = false;
  /** 有一格正在打字，上一次没重画：下一次同步再画。 */
  let pending = false;
  const cur: Current = { page: OBJECT_PAGES[0].id, set: (key, value) => ui.set(OBJECT_GROUP, key, value), act: (id) => ui.act(id),
    place: () => ui.display.places[OBJECT_WINDOW] ?? null,   // 窗开的时候照它摆（这一份文档上次摆在哪；2026-12-09）
    moved: (p) => { ui.set(WINDOW_PLACE_GROUP, windowPlaceKey(OBJECT_WINDOW, "left"), p.left); ui.set(WINDOW_PLACE_GROUP, windowPlaceKey(OBJECT_WINDOW, "top"), p.top); } };
  return {
    sync() {
      const f = tc.take();
      if (f && !f.has("object") && !pending) return;
      const o = ui.display.object;
      btn.setAttribute("aria-pressed", String(o !== null));
      if (!o) {
        pending = false;
        if (win?.fw.isOpen() && win.cur === cur) { syncing = true; win.fw.close(); syncing = false; }
        return;
      }
      const w = windowOnce();
      cur.page = o.page;
      w.cur = cur; w.onClosed = () => { if (!syncing && ui.display.object) ui.act(OBJECT_WINDOW); };   // 人点了窗上的 × = 交回开关这扇窗的动作
      w.fw.setTabs(OBJECT_PAGES.map((p) => ({ id: p.id, label: p.title })), o.page);
      if (fieldEditing(w.pane)) pending = true;   // 正在打字：重画会把框换掉、打到一半的字就没了
      else { pending = false; draw(w.pane, o, cur); }
      if (!w.fw.isOpen()) { syncing = true; w.fw.open(d.beside, "beside"); syncing = false; }
      w.fw.clamp();
    },
    close() {
      tc.close(); btn.remove();
      if (win && win.cur === cur) { win.cur = null; win.onClosed = null; if (win.fw.isOpen()) win.fw.close(); win.pane.replaceChildren(); }
    },
  };
}
