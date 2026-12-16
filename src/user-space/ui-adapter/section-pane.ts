// src/user-space/ui-adapter/section-pane.ts —— 窗里一节一节的字段（InteractionSection ↔ DOM）只有这一份画法：物件设置、视图设置、弹窗三扇窗，和大纲窗一行下面的抽屉。
// created 2026-12-15 by Claude Opus 5.5（user：「其他几个窗格……都比较紧凑，你只要和他们一样紧凑就可以……能不能把这些规则给收成一个深模块窄接口」）。
// 以前有两份：物件设置窗（小钮、标签一列控件一列）和视图设置（弹窗共用；大钮、各行自己排），同一格在两处长得不一样高。
// 对外三样：createSectionPane（一块窗格：set 交几节、waiting、clear）、fieldRows（只要几行字段，不要节）、SectionHost（点、改一格交给谁）。
// 里面管的（宿主不用知道，也不许自己另写）：
//   · 一行 = 样式表的 --row-h，行和行之间不另加空（和层级的行一样）；标签一列、控件一列，列宽照这一节最长的标签；控件框 = --field-h。样式 = styles.css「窗格」那一段。
//   · 开关 = 勾选框一行；排成一排的节（inline）里 = 一颗亮 / 灭的钮。只露图标的下拉自己不带标签，这里补。
//   · 一节的标题行有三种：能折的（fold，折没折归交互那一侧）、块（blocks：照 Unity 的 Inspector，折没折这里记着）、一行小标题。
//   · 比一行高的一格（曲线、色带；绘制工单第 76 刀）= 占满标签和控件两列，高度照它自己。
//   · 重画之后键盘还在原来那一格的控件上（滑条、曲线、色带用方向键挪：每挪一下都会重画）。
//   · 有一格正在打字、滑条正在拖 = 先不重画（重画会把框换掉），记在 waiting；宿主每一帧 sync 时看到它就再 set 一次。
// 往几扇窗里加一种画法 = 在这里加，InteractionSection 加一格；不在某一扇窗的适配器里加。
import { VIEW_SETTINGS_FOLD, type InteractionActionItem, type InteractionField, type InteractionPicker, type InteractionPickerNode, type InteractionSection } from "../interaction/ui-interface.ts";
import { createTreeSelectField, fieldControl, fieldEditing, type TreeSelectItem } from "../../app/ui/field-control.ts";
import { togglePopupMenu } from "../../app/ui/popup-menu.ts";
import { iconHtml } from "../../app/ui/icon.ts";
import { pointColorPanel } from "./color-panel.ts";
import { stopColorKey } from "../../controller/curve-ramp-values.ts";

/** 点一项、改一格交给谁。 */
export interface SectionHost { act(id: string): void; set(group: string, key: string, value: string | number | boolean): void }
export interface SectionPane {
  readonly el: HTMLElement;
  /** 照这几节重画。lead = 放在最前面的一行（物件设置的「盯着的是谁」）；fresh = 换了一份东西，正在打字也照新的画。 */
  set(sections: readonly InteractionSection[], host: SectionHost, o?: { readonly lead?: HTMLElement; readonly fresh?: boolean }): void;
  /** 上一次 set 因为正在打字、拖滑条没画。 */
  readonly waiting: boolean;
  clear(): void;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const button = (cls: string): HTMLButtonElement => { const b = el("button", cls); b.type = "button"; return b; };

/** 勾选框：一个小方块，勾着 = 实心带勾。 */
function checkbox(f: InteractionField, host: SectionHost): HTMLButtonElement {
  const on = f.value === true, label = f.def.label, b = button(`inspector-check${on ? " is-on" : ""}`);
  b.setAttribute("role", "checkbox"); b.setAttribute("aria-checked", String(on)); b.setAttribute("aria-label", label); b.title = `${label}：${on ? "开着" : "关着"}`;
  if (on) b.innerHTML = iconHtml("check");
  b.addEventListener("click", (e) => { e.stopPropagation(); host.set(f.group, f.key, !on); });
  return b;
}
const control = (f: InteractionField, host: SectionHost, zero: boolean): HTMLElement => fieldControl(f.def, f.value, (v) => host.set(f.group, f.key, v), { zero, pickColor: () => pointColorPanel(host, f.def.kind === "ramp" ? { group: f.group, key: stopColorKey(f.key) } : f) });
/** 一格字段 = 一行：标签 | 控件。 */
function fieldRow(f: InteractionField, host: SectionHost, zero: boolean): HTMLElement {
  const c = f.def.kind === "bool" ? checkbox(f, host) : control(f, host, zero);
  let r = c;
  if (!c.classList.contains("strip-field")) { r = el("div", ""); r.append(el("span", "strip-label", f.def.label), c); }
  r.classList.add("inspector-row"); r.dataset.field = f.key;
  return r;
}
/** 几格字段，一格一行，没有节（大纲窗的抽屉）。 */
export function fieldRows(fields: readonly InteractionField[], host: SectionHost): HTMLElement {
  const body = el("div", "inspector-body");
  for (const f of fields) body.append(fieldRow(f, host, false));
  return body;
}

/** 一项画成一颗钮（图标 + 字）：开着 = 亮；灰着 = 点了照样交回（交互内核说为什么）。 */
function itemButton(it: InteractionActionItem, host: SectionHost): HTMLButtonElement {
  const b = button(`object-item${it.state === "on" ? " is-on" : ""}${it.disabled ? " is-disabled" : ""}`); b.dataset.item = it.id;
  b.title = it.disabled ? `${it.label}：${it.disabled}` : it.hint ?? it.label;
  if (it.state === "on") b.setAttribute("aria-pressed", "true");
  if (it.icon) b.innerHTML = iconHtml(it.icon);
  b.append(el("span", "", it.label));
  b.addEventListener("click", () => host.act(it.id));
  return b;
}
/** 几项收进一个弹出菜单，点一项 = 交回它的 id。 */
const itemsMenu = (b: HTMLElement, align: "start" | "end", items: readonly InteractionActionItem[], host: SectionHost): void => b.addEventListener("click", () => togglePopupMenu<string>({ anchor: b, align,
  items: () => items.map((it) => ({ id: it.id, label: it.label, ...(it.icon ? { icon: it.icon } : {}), ...(it.hint ? { tip: it.hint } : {}), ...(it.disabled ? { disabled: true } : {}) })), onPick: (id) => host.act(id) }));

/** 选择器：一格「名字 + 钮面」（和下拉同一个样子）；点开 = 带分类、能展开收起的树（界面零件库 0.9.2 的 select-field），点一项 = 交回它的 id。
 *  树的第一级画成弹层顶上一排页签、下面是这一页的树（零件库 0.9.3 的 topTabs；屏幕和画风工单第 23 件，user 12-14「第一级还是tab，下面是可以下拉的列表」）。 */
function pickerControl(p: InteractionPicker, host: SectionHost): HTMLElement {
  const wrap = el("label", "strip-field"); if (p.key) wrap.dataset.field = p.key;
  const tabs = p.tree.some((n) => n.children?.length);   // 第一级有分类才排成页签；平铺的一列（环境、主题色……）不排
  const toItem = (n: InteractionPickerNode): TreeSelectItem => ({ value: n.id, label: n.label, ...(n.short ? { short: n.short } : {}), ...(n.hint ? { hint: n.hint } : {}), ...(n.disabled ? { disabled: n.disabled } : {}), ...(n.children ? { children: n.children.map(toItem) } : {}) });
  const f = createTreeSelectField({ items: () => p.tree.map(toItem), value: () => p.current ?? p.value, onChange: (id) => host.act(id), topTabs: tabs ? { moreTitle: "别的几页" } : false, className: "strip-select cu-select-field view-settings-picker" });
  f.el.title = p.hint ?? p.value;
  if (p.label) wrap.append(el("span", "strip-label", p.label));
  wrap.append(f.el);
  return wrap;
}

/** 能折的一节的标题行：一颗钮（▸ / ▾ + 标题 + 折着时每格现在的值）；有选择器 = 画在右边（这一节的预设，折着也看得见，这时不再写摘要；2026-12-15 屏幕和画风工单第 74 件）。 */
function foldHead(s: InteractionSection, fold: NonNullable<InteractionSection["fold"]>, host: SectionHost): HTMLElement {
  const h = button(`object-section-title view-fold${fold.open ? " is-open" : ""}`); h.setAttribute("aria-expanded", String(fold.open));
  const c = el("span", "view-fold-caret", fold.open ? "▾" : "▸"); c.setAttribute("aria-hidden", "true");
  h.append(c, el("span", "view-fold-title", s.title!));
  if (!fold.open && fold.summary) { h.title = fold.summary; if (!s.picker) h.append(el("span", "view-fold-summary", fold.summary)); }
  h.addEventListener("click", () => host.act(`${VIEW_SETTINGS_FOLD}${s.id}`));
  if (!s.picker) return h;
  const row = el("div", "view-fold-head"), pc = pickerControl(s.picker, host); pc.classList.add("view-fold-preset");
  row.append(h, pc);
  return row;
}
/** 块的标题行（照 Unity 的 Inspector；2026-12-10 user「按照一个json块编辑器的思路做」）：折叠箭头、图标、名字、记号 | 启用的勾选框、「⋯」。 */
function blockHead(s: InteractionSection, folded: boolean, toggle: () => void, host: SectionHost): HTMLElement {
  const h = el("div", "object-section-title inspector-head"), caret = button("inspector-caret");
  caret.textContent = folded ? "▸" : "▾"; caret.setAttribute("aria-label", folded ? "展开" : "收起"); caret.addEventListener("click", toggle);
  h.append(caret);
  if (s.icon) h.insertAdjacentHTML("beforeend", iconHtml(s.icon));
  h.append(el("span", "inspector-name", s.title!));
  for (const m of s.marks ?? []) { const k = el("span", "object-section-mark"); k.title = m.hint; k.setAttribute("aria-label", m.hint); k.innerHTML = iconHtml(m.icon); h.append(k); }
  const tail = el("span", "inspector-tail");
  if (s.toggle) tail.append(checkbox(s.toggle, host));
  if (s.menu?.length) { const m = button("inspector-menu"); m.title = "更多"; m.setAttribute("aria-label", `${s.title}：更多`); m.innerHTML = iconHtml("more"); itemsMenu(m, "end", s.menu, host); tail.append(m); }
  h.append(tail);
  return h;
}

/** 一块窗格。blocks = 有标题的节画成块（能折，折没折只在这块窗格里记着，不进视图、不进文件）。 */
export function createSectionPane(o: { readonly blocks?: true } = {}): SectionPane {
  const pane = el("div", `object-pane${o.blocks ? " has-blocks" : ""}`), folded = new Set<string>();
  let waiting = false, last: { readonly sections: readonly InteractionSection[]; readonly host: SectionHost; readonly lead: HTMLElement | undefined } | null = null;
  function section(s: InteractionSection, host: SectionHost): HTMLElement {
    const sec = el("div", `object-section${s.sub ? " is-sub" : ""}`); sec.dataset.section = s.id;
    const note = (): void => { if (s.note) sec.append(el("div", `object-note${s.warn ? " is-warn" : ""}`, s.note)); };
    if (s.adder) {   // 「加…」= 一颗撑满的下拉（照 Unity 的 Add Component）
      const b = button("inspector-add"); b.textContent = `${s.title ?? "加"} ▾`; b.disabled = s.items.length === 0; itemsMenu(b, "start", s.items, host);
      sec.append(b); note(); return sec;
    }
    if (s.title && s.fold) { sec.append(foldHead(s, s.fold, host)); if (!s.fold.open) { sec.classList.add("is-folded"); return sec; } }
    else if (s.title && o.blocks) {
      const shut = folded.has(s.id);
      sec.append(blockHead(s, shut, () => { if (shut) folded.delete(s.id); else folded.add(s.id); draw(); }, host));
      if (shut) return sec;
    } else if (s.title) sec.append(el("div", "object-section-title", s.title));
    const picker = s.picker && !s.fold ? pickerControl(s.picker, host) : null;
    if (s.inline) {   // 排一排：选择器和几格放进同一行
      const row = el("div", "object-inline");
      if (picker) row.append(picker);
      for (const f of s.fields) { const c = control(f, host, true); c.dataset.field = f.key; row.append(c); }
      sec.append(row);
    } else if (picker || s.fields.length) {
      const body = el("div", "inspector-body");
      if (picker) { picker.classList.add("inspector-row"); body.append(picker); }
      for (const f of s.fields) body.append(fieldRow(f, host, true));
      sec.append(body);
    }
    if (s.swatches) {   // 一排色块：颜色、数、名字（放不下就换行）
      const row = el("div", "chip-row");
      for (const w of s.swatches) { const c = el("span", "color-chip"), chip = el("i", "color-chip-color"); chip.style.background = w.color; c.title = `${w.label} ${w.color} ${w.value}`; c.append(chip, el("span", "color-chip-value", w.value), el("span", "color-chip-name", w.label)); row.append(c); }
      sec.append(row);
    }
    note();
    if (s.items.length) { const r = el("div", "object-items"); r.append(...s.items.map((it) => itemButton(it, host))); sec.append(r); }
    return sec;
  }
  /** 收方向键的控件（里面自己带 tabindex 的那一个；一格最多一个）。 */
  const keyed = (field: string): HTMLElement | null => pane.querySelector(`[data-field="${CSS.escape(field)}"] div[tabindex="0"]`);
  function draw(): void {
    if (!last) return;
    const at = document.activeElement as HTMLElement | null, field = at && pane.contains(at) ? at.closest<HTMLElement>("[data-field]")?.dataset.field : undefined, held = field !== undefined && keyed(field) === at;
    pane.replaceChildren(...(last.lead ? [last.lead] : []), ...last.sections.map((s) => section(s, last!.host)));
    if (held) keyed(field!)?.focus({ preventScroll: true });
  }
  return {
    el: pane,
    set(sections, host, how = {}) {
      waiting = !how.fresh && fieldEditing(pane);
      if (waiting) return;
      last = { sections, host, lead: how.lead }; draw();
    },
    get waiting() { return waiting; },
    clear() { last = null; waiting = false; pane.replaceChildren(); },
  };
}
