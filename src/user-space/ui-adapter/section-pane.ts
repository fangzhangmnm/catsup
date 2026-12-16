// src/user-space/ui-adapter/section-pane.ts —— 窗里一节一节的字段（InteractionSection ↔ DOM）只有这一份画法：物件设置、视图设置、弹窗三扇窗，和大纲窗一行下面的抽屉。
// created 2026-12-15 by Claude Opus 5.5（user：「其他几个窗格……都比较紧凑，你只要和他们一样紧凑就可以……能不能把这些规则给收成一个深模块窄接口」）。
// 以前有两份：物件设置窗（小钮、标签一列控件一列）和视图设置（弹窗共用；大钮、各行自己排），同一格在两处长得不一样高。
// 对外三样：createSectionPane（一块窗格：set 交几节、clear）、createFieldRows（只要几行字段，不要节）、SectionHost（点、改一格交给谁）。
// 里面管的（宿主不用知道，也不许自己另写）：
//   · 一行 = 样式表的 --row-h，行和行之间不另加空（和层级的行一样）；标签一列、控件一列，列宽照这一节最长的标签；控件框 = --field-h。样式 = styles.css「窗格」那一段。
//   · 开关 = 勾选框一行；排成一排的节（inline）里 = 一颗亮 / 灭的钮。只露图标的下拉自己不带标签，这里补。
//   · 一节的标题行有三种：能折的（fold，折没折归交互那一侧）、块（blocks：照 Unity 的 Inspector，折没折这里记着）、一行小标题。
//   · 比一行高的一格（曲线、色带；绘制工单第 76 刀）= 占满标签和控件两列，高度照它自己。
//   · 每一格 = 一块预制块，经宿主挂（UI 预制件工单第 1 刀，2026-12-16 Claude Fable 5.2；src/app/ui/field-control.ts）：值变了只更新挂着的那一块，不重建。
//     一节的样子（哪几格、标题、钮、选择器……）没变 = 这一节的元素原样留着；变了 = 只重搭这一节，挂着的预制块搬进新搭的里面。
//     所以正在打字的框、正在拖的滑条和曲线、键盘的焦点都留得住，不用等、不用找回。一节的说明（note）只换字。
// 往几扇窗里加一种画法 = 在这里加，InteractionSection 加一格；不在某一扇窗的适配器里加。
import { VIEW_SETTINGS_FOLD, type InteractionActionItem, type InteractionField, type InteractionPicker, type InteractionPickerNode, type InteractionSection } from "../interaction/ui-interface.ts";
import { createTreeSelectField, fieldHost, placeChildren, type ControlOverride, type FieldHost, type TreeSelectItem } from "../../app/ui/field-control.ts";
import { togglePopupMenu } from "../../app/ui/popup-menu.ts";
import { iconHtml } from "../../app/ui/icon.ts";
import { pointColorPanel } from "./color-panel.ts";
import { stopColorKey } from "../../controller/curve-ramp-values.ts";

/** 点一项、改一格交给谁。 */
export interface SectionHost { act(id: string): void; set(group: string, key: string, value: string | number | boolean, changing?: boolean): void }
export interface SectionPane {
  readonly el: HTMLElement;
  /** 照这几节画。lead = 放在最前面的一行（物件设置的「盯着的是谁」）；fresh = 换了一份东西：上一份挂着的预制块（连同里面打到一半的字）都收掉，从头搭。 */
  set(sections: readonly InteractionSection[], host: SectionHost, o?: { readonly lead?: HTMLElement; readonly fresh?: boolean }): void;
  clear(): void;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const button = (cls: string): HTMLButtonElement => { const b = el("button", cls); b.type = "button"; return b; };

/** 这个模块的宿主：改一格、取色面板指着哪一格都交给现在的 SectionHost。窗里不画空心和只读（marks: false，和以前一样）。 */
const hostFor = (to: () => SectionHost | null): FieldHost => fieldHost({ marks: false,
  set: (f, v, changing) => to()?.set(f.group, f.key, v, changing),
  editPart: (f, path) => { const h = to(); if (h) pointColorPanel(h, f.def.kind === "ramp" && path.length ? { group: f.group, key: stopColorKey(f.key) } : f); } });
/** 窗里一格用哪一块：开关 = 勾选框（排成一排的节里 = 一颗钮）；数值带归零钮。 */
const choiceOf = (f: InteractionField, o: { readonly zero: boolean; readonly inline?: boolean }): ControlOverride | undefined => (f.def.kind === "bool" && !o.inline ? { name: "checkbox" } : o.zero ? { zero: true } : undefined);
/** 一格字段 = 一行：标签 | 控件。 */
function fieldRow(cells: FieldHost, f: InteractionField, zero: boolean, scope?: string): HTMLElement {
  const choice = choiceOf(f, { zero }), c = cells.cell(f, choice, scope), control = cells.controlOf(f, choice);
  let r = c;
  if (control.layout === "row" && !control.labeled) { r = el("div", ""); r.append(el("span", "strip-label", f.def.label), c); }   // 名字不在自己身上的那一块（勾选框、只露图标的下拉）：这里补
  r.classList.add("inspector-row"); r.dataset.field = f.key;
  return r;
}
/** 一格在「样子的记号」里占的那一段：值不在里面。 */
const fieldShape = (cells: FieldHost, f: InteractionField, o: { readonly zero: boolean; readonly inline?: boolean }): readonly unknown[] => [f.group, f.key, f.def.label, cells.controlOf(f, choiceOf(f, o)).name];
/** 几格字段，一格一行，没有节（大纲窗的抽屉）。scope = 这几格属于谁（哪一行）：同一个（配置组、键）在几行的抽屉里各是各的。 */
export interface FieldRows {
  /** 现搭这几行（已经挂着的预制块搬进来）。 */
  rows(fields: readonly InteractionField[], scope: string): HTMLElement;
  /** 这几行长什么样的记号（值不在里面）：记号没变 = 不用重搭，叫 refresh 就行。 */
  shape(fields: readonly InteractionField[]): string;
  /** 值变了：只更新挂着的。 */
  refresh(fields: readonly InteractionField[], scope: string): void;
  /** 一轮画完：这一轮没搭过、没更新过的收掉。 */
  sweep(): void;
  clear(): void;
}
export function createFieldRows(host: SectionHost): FieldRows {
  const cells = hostFor(() => host);
  return {
    rows(fields, scope) { const body = el("div", "inspector-body"); for (const f of fields) body.append(fieldRow(cells, f, false, scope)); return body; },
    shape: (fields) => JSON.stringify(fields.map((f) => fieldShape(cells, f, { zero: false }))),
    refresh(fields, scope) { for (const f of fields) cells.refresh(f, scope); },
    sweep: () => cells.sweep(), clear: () => cells.clear(),
  };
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
function blockHead(cells: FieldHost, s: InteractionSection, folded: boolean, toggle: () => void, host: SectionHost): HTMLElement {
  const h = el("div", "object-section-title inspector-head"), caret = button("inspector-caret");
  caret.textContent = folded ? "▸" : "▾"; caret.setAttribute("aria-label", folded ? "展开" : "收起"); caret.addEventListener("click", toggle);
  h.append(caret);
  if (s.icon) h.insertAdjacentHTML("beforeend", iconHtml(s.icon));
  h.append(el("span", "inspector-name", s.title!));
  for (const m of s.marks ?? []) { const k = el("span", "object-section-mark"); k.title = m.hint; k.setAttribute("aria-label", m.hint); k.innerHTML = iconHtml(m.icon); h.append(k); }
  const tail = el("span", "inspector-tail");
  if (s.toggle) tail.append(cells.cell(s.toggle, { name: "checkbox" }));
  if (s.menu?.length) { const m = button("inspector-menu"); m.title = "更多"; m.setAttribute("aria-label", `${s.title}：更多`); m.innerHTML = iconHtml("more"); itemsMenu(m, "end", s.menu, host); tail.append(m); }
  h.append(tail);
  return h;
}

/** 一块窗格。blocks = 有标题的节画成块（能折，折没折只在这块窗格里记着，不进视图、不进文件）。 */
export function createSectionPane(o: { readonly blocks?: true } = {}): SectionPane {
  const pane = el("div", `object-pane${o.blocks ? " has-blocks" : ""}`), folded = new Set<string>();
  let last: { readonly sections: readonly InteractionSection[]; readonly host: SectionHost; readonly lead: HTMLElement | undefined } | null = null;
  const cells = hostFor(() => last?.host ?? null);
  /** 搭好的每一节：样子的记号、元素、说明那一行。 */
  const built = new Map<string, { readonly shape: string; readonly el: HTMLElement; readonly note: HTMLElement | null }>();
  /** 一节长什么样的记号：字段的值、说明的字不在里面；能折的一节开着时摘要不画，也不在里面。 */
  const shapeOf = (s: InteractionSection): string => JSON.stringify({ ...s, note: s.note != null, shut: folded.has(s.id),
    fold: s.fold ? (s.fold.open ? { open: true } : s.fold) : null,
    toggle: s.toggle ? [s.toggle.group, s.toggle.key] : null,
    fields: s.fields.map((f) => fieldShape(cells, f, { zero: true, inline: !!s.inline })) });
  function section(s: InteractionSection, host: SectionHost): { readonly el: HTMLElement; readonly note: HTMLElement | null } {
    const sec = el("div", `object-section${s.sub ? " is-sub" : ""}`); sec.dataset.section = s.id;
    let noted: HTMLElement | null = null;
    const note = (): void => { if (s.note) { noted = el("div", `object-note${s.warn ? " is-warn" : ""}`, s.note); sec.append(noted); } };
    const done = () => ({ el: sec, note: noted });
    if (s.adder) {   // 「加…」= 一颗撑满的下拉（照 Unity 的 Add Component）
      const b = button("inspector-add"); b.textContent = `${s.title ?? "加"} ▾`; b.disabled = s.items.length === 0; itemsMenu(b, "start", s.items, host);
      sec.append(b); note(); return done();
    }
    if (s.title && s.fold) { sec.append(foldHead(s, s.fold, host)); if (!s.fold.open) { sec.classList.add("is-folded"); return done(); } }
    else if (s.title && o.blocks) {
      const shut = folded.has(s.id);
      sec.append(blockHead(cells, s, shut, () => { if (shut) folded.delete(s.id); else folded.add(s.id); draw(); }, host));
      if (shut) return done();
    } else if (s.title) sec.append(el("div", "object-section-title", s.title));
    const picker = s.picker && !s.fold ? pickerControl(s.picker, host) : null;
    if (s.inline) {   // 排一排：选择器和几格放进同一行
      const row = el("div", "object-inline");
      if (picker) row.append(picker);
      for (const f of s.fields) { const c = cells.cell(f, choiceOf(f, { zero: true, inline: true })); c.dataset.field = f.key; row.append(c); }
      sec.append(row);
    } else if (picker || s.fields.length) {
      const body = el("div", "inspector-body");
      if (picker) { picker.classList.add("inspector-row"); body.append(picker); }
      for (const f of s.fields) body.append(fieldRow(cells, f, true));
      sec.append(body);
    }
    if (s.swatches) {   // 一排色块：颜色、数、名字（放不下就换行）
      const row = el("div", "chip-row");
      for (const w of s.swatches) { const c = el("span", "color-chip"), chip = el("i", "color-chip-color"); chip.style.background = w.color; c.title = `${w.label} ${w.color} ${w.value}`; c.append(chip, el("span", "color-chip-value", w.value), el("span", "color-chip-name", w.label)); row.append(c); }
      sec.append(row);
    }
    note();
    if (s.items.length) { const r = el("div", "object-items"); r.append(...s.items.map((it) => itemButton(it, host))); sec.append(r); }
    return done();
  }
  function draw(): void {
    if (!last) return;
    const want: HTMLElement[] = last.lead ? [last.lead] : [], seen = new Set<string>();
    for (const s of last.sections) {
      const shape = shapeOf(s);
      let b = built.get(s.id);
      if (b && b.shape === shape && !seen.has(s.id)) {   // 样子没变：这一节原样留着，只更新值和说明的字
        for (const f of s.fields) cells.refresh(f);
        if (s.toggle) cells.refresh(s.toggle);
        if (b.note) b.note.textContent = s.note ?? "";
      } else { b = { shape, ...section(s, last.host) }; built.set(s.id, b); }
      seen.add(s.id); want.push(b.el);
    }
    for (const id of [...built.keys()]) if (!seen.has(id)) built.delete(id);
    placeChildren(pane, want);
    cells.sweep();
  }
  const reset = (): void => { built.clear(); cells.clear(); };
  return {
    el: pane,
    set(sections, host, how = {}) {
      if (how.fresh || (last && last.host !== host)) { last = null; reset(); }   // 换了一份东西：上一份拖到一半的不补交（会交到新的这一份上）
      last = { sections, host, lead: how.lead }; draw();
    },
    clear() { reset(); last = null; pane.replaceChildren(); },
  };
}
