// src/app/ui/field-strip.ts —— 一条带「…」的字段条：条上几格 + 「…」点开一块能滚动的小窗，小窗里的格照规则自动排。界面小部件：只吃自己的输入和回调。
// created 2026-12-02 by Claude Opus 5.5（UX 表第 43 件）。工具仪表盘（ui-adapter/tool-config.ts）和马后炮（ui-adapter/last-step-edit.ts）共用这一份，两处摆法一致。
// 小窗里怎么摆（user 12-02「你思考一下如何过程地放，但是工具可以声明顺序和分组」）——只看每一格的声明，不看是哪把工具：
//   ① 分节：照每一格 def.section；节的先后 = 它第一次出现的先后，同一节写散了也收在一起；没写节的那些也是一节（没有小标题），排在它第一次出现的地方。
//   ② 节里照声明的先后；连着的几个开关（bool）并成一排、放不下就折行；带图标的开关画成图标钮（拾取范围的点 / 边 / 面）。
//   ③ 别的（几选一、数）一格一行：名字在左、控件在右（控件 = field-control.ts，和以前的选项条同一份）。
//   ④ 空心（只管这一下的值）的那一格加 .once。
// 条上那几格照先后一字排开，同 ③ 的控件。
import type { OptionDef, OptionValue } from "../../controller/tool-options.ts";
import { fieldControl, fieldEditing } from "./field-control.ts";
import { iconHtml } from "./icon.ts";

/** 一格：键、声明、现在的值、是不是空心。 */
/** readOnly = 只披露、点不了（值照常亮，没有钮的样子；不是灰着）。 */
export interface StripField { readonly key: string; readonly def: OptionDef; readonly value: OptionValue; readonly once?: boolean; readonly readOnly?: boolean }
export interface FieldStripInput {
  readonly title: string;
  /** 标题画成空心（快捷工具）。 */
  readonly titleOnce?: boolean;
  readonly bar: readonly StripField[];
  readonly more: readonly StripField[];
  /** 「…」展开着。 */
  readonly open: boolean;
  /** 数值格多一颗「0」归零钮（马后炮；field-control.ts opts.zero）。 */
  readonly zero?: boolean;
}
export interface FieldStripCallbacks {
  onChange(f: StripField, value: OptionValue): void;
  /** 点了「…」：要展开 = true。 */
  onToggle(open: boolean): void;
  /** 有这个 = 条的最右边画一个关掉的钮。 */
  onDismiss?(): void;
}

/** 只读的一格：点、按键都到不了里面的控件；样子归 .read-only（styles.css）。 */
const readOnly = (el: HTMLElement): HTMLElement => {
  el.classList.add("read-only"); el.setAttribute("aria-readonly", "true");
  for (const t of ["click", "pointerdown", "mousedown", "keydown"]) el.addEventListener(t, (e) => { e.stopPropagation(); e.preventDefault(); }, true);
  for (const c of el.querySelectorAll<HTMLElement>("button, input, select")) c.tabIndex = -1;
  if (el.matches("button, input, select")) el.tabIndex = -1;
  return el;
};
const cell = (f: StripField, cb: FieldStripCallbacks, zero = false): HTMLElement => {
  const el = fieldControl(f.def, f.value, (v) => cb.onChange(f, v), { zero });
  if (f.once) el.classList.add("once");
  return f.readOnly ? readOnly(el) : el;
};
const iconToggle = (f: StripField, cb: FieldStripCallbacks): HTMLElement => {
  const on = f.value === true, b = document.createElement("button");
  b.type = "button"; b.className = `strip-icon-toggle${on ? " on" : ""}${f.once ? " once" : ""}`; b.title = `${f.def.label}：${on ? "开着" : "关着"}`;
  b.setAttribute("aria-pressed", on ? "true" : "false"); b.innerHTML = iconHtml((f.def as { icon?: string }).icon!);
  b.addEventListener("click", () => cb.onChange(f, !on));
  return f.readOnly ? readOnly(b) : b;
};

/** 小窗里的分节（规则 ①）。导出给测试。 */
export function sectionsOf(fields: readonly StripField[]): { readonly title: string | null; readonly fields: readonly StripField[] }[] {
  const out: { title: string | null; fields: StripField[] }[] = [];
  for (const f of fields) {
    const t = f.def.section ?? null;
    let s = out.find((x) => x.title === t);
    if (!s) out.push((s = { title: t, fields: [] }));
    s.fields.push(f);
  }
  return out;
}
/** 一节里的行（规则 ②③）：连着的开关一排，别的一格一行。导出给测试。 */
export function rowsOf(fields: readonly StripField[]): readonly (readonly StripField[])[] {
  const rows: StripField[][] = [];
  for (const f of fields) {
    const last = rows[rows.length - 1];
    if (f.def.kind === "bool" && last && last[0]!.def.kind === "bool") last.push(f); else rows.push([f]);
  }
  return rows;
}

/** 条上的格按「合租一个盒子」分组（声明里的 box：连着的、同一个名字的一组；没写的各自一组）。导出给测试。 */
export function boxesOf(fields: readonly StripField[]): readonly (readonly StripField[])[] {
  const out: StripField[][] = [];
  for (const f of fields) { const last = out[out.length - 1]; if (f.def.box && last && last[0]!.def.box === f.def.box) last.push(f); else out.push([f]); }
  return out;
}
function sheet(fields: readonly StripField[], cb: FieldStripCallbacks, zero: boolean): HTMLElement {
  const box = document.createElement("div");
  box.className = "fstrip-sheet";
  for (const s of sectionsOf(fields)) {
    const sec = document.createElement("div"); sec.className = "fstrip-section";
    if (s.title) { const h = document.createElement("div"); h.className = "fstrip-section-title"; h.textContent = s.title; sec.appendChild(h); }
    for (const row of rowsOf(s.fields)) {
      const r = document.createElement("div");
      if (row[0]!.def.kind === "bool") { r.className = "fstrip-toggles"; for (const f of row) r.appendChild((f.def as { icon?: string }).icon ? iconToggle(f, cb) : cell(f, cb)); }
      else {
        r.className = "fstrip-row";
        const f = row[0]!, c = cell(f, cb, zero);
        if (f.def.kind === "enum" && f.def.values.every((v) => v.icon)) {   // 只露图标的下拉：小窗里名字写在旁边（条上不写，省地方）
          const w = document.createElement("span"), l = document.createElement("span");
          w.className = "strip-field"; l.className = "strip-label"; l.textContent = f.def.label; w.append(l, c); r.appendChild(w);
        } else r.appendChild(c);
      }
      sec.appendChild(r);
    }
    box.appendChild(sec);
  }
  return box;
}

/** 画一条进 root（整条重画）。root 里正在打字 = 不重画，交回 false（宿主下一次再画）。 */
export function renderFieldStrip(root: HTMLElement, d: FieldStripInput, cb: FieldStripCallbacks): boolean {
  if (fieldEditing(root)) return false;
  const kids: HTMLElement[] = [];
  if (d.open && d.more.length) kids.push(sheet(d.more, cb, !!d.zero));
  const bar = document.createElement("div"); bar.className = "fstrip-bar";
  const t = document.createElement("span"); t.className = `fstrip-title${d.titleOnce ? " once" : ""}`; t.textContent = d.title; bar.appendChild(t);
  const one = (f: StripField): HTMLElement => (f.def.kind === "bool" && (f.def as { icon?: string }).icon ? iconToggle(f, cb) : cell(f, cb, !!d.zero));
  for (const g of boxesOf(d.bar)) {
    if (g.length === 1 || !g[0]!.def.box) { for (const f of g) bar.appendChild(one(f)); continue; }
    const b = document.createElement("span"); b.className = "fstrip-box";   // 合租一个盒子：第一格是总开关，关着时后面几格变淡
    const on = g[0]!.value === true;
    g.forEach((f, i) => { const e = one(f); if (i > 0) { e.classList.add("box-member"); if (!on) e.classList.add("box-off"); } b.appendChild(e); });
    bar.appendChild(b);
  }
  const tail = document.createElement("span"); tail.className = "fstrip-tail";   // 「…」和关掉钉在一起、不折行
  if (d.more.length) {
    const m = document.createElement("button"); m.type = "button"; m.className = `fstrip-more${d.open ? " on" : ""}`;
    m.innerHTML = iconHtml(d.open ? "chevron-down" : "chevron-up"); m.title = d.open ? "收起" : `还有 ${d.more.length} 项`; m.setAttribute("aria-expanded", d.open ? "true" : "false");
    m.addEventListener("click", () => cb.onToggle(!d.open));
    tail.appendChild(m);
  }
  if (cb.onDismiss) {
    const x = document.createElement("button"); x.type = "button"; x.className = "fstrip-dismiss"; x.title = "关掉"; x.innerHTML = iconHtml("x");
    x.addEventListener("click", () => cb.onDismiss!());
    tail.appendChild(x);
  }
  if (tail.childElementCount) bar.appendChild(tail);
  kids.push(bar);
  root.replaceChildren(...kids);
  return true;
}
