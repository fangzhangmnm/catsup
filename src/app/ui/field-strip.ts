// src/app/ui/field-strip.ts —— 一条带「…」的字段条：条上几格 + 「…」点开一块能滚动的小窗，小窗里的格照规则自动排。界面小部件：只吃自己的输入和回调。
// created 2026-12-02 by Claude Opus 5.5（UX 表第 43 件）。工具仪表盘（ui-adapter/tool-config.ts）和马后炮（ui-adapter/last-step-edit.ts）共用这一份，两处摆法一致。
// 小窗里怎么摆（user 12-02「你思考一下如何过程地放，但是工具可以声明顺序和分组」）——只看每一格的声明，不看是哪把工具：
//   ① 分节：照每一格 def.section；节的先后 = 它第一次出现的先后，同一节写散了也收在一起；没写节的那些也是一节（没有小标题），排在它第一次出现的地方。
//   ② 节里照声明的先后；连着的几个开关（bool）并成一排、放不下就折行；带图标的开关画成图标钮（拾取范围的点 / 边 / 面）。
//   ③ 别的（几选一、数）一格一行：名字在左、控件在右（控件 = field-control.ts，和以前的选项条同一份）。
//   ④ 空心（只管这一下的值）的那一格加 .once。
// 条上那几格照先后一字排开，同 ③ 的控件；放不下时在哪里断归 line-break.ts（标题黏着第一格、「…」黏着最后一格，不单独掉下去）。
// 合租一个盒子（声明里的 box；UX 表第 86 件，2026-12-03）：条上只露第一格（总开关，画成图标钮，右下角一个小三角）；点钮 = 开关，
//   点小三角 / 长按 / 右键 = 在钮上面弹出这一盒的其余几格（开关画成可以多选的格子；几选一不进盒子，用下拉）。盒子里的格不再进「…」。
//   user 12-03「那个吸铁石点开才是选项的也没做」。
import type { FieldDef, OptionValue } from "../../controller/tool-options.ts";
import { fieldControl, fieldEditing } from "./field-control.ts";
import { iconHtml } from "./icon.ts";
import type { IconGridBand } from "./icon-grid.ts";
import { toggleNavMenuPopup } from "./nav-menu.ts";
import { layoutLines, maxWidthOf, type LineItem } from "./line-break.ts";

/** 声明里管摆法的两格（section、box）只有工具选项的三种有；文字的字段没有 = 不分节、不进盒子。 */
const sectionOfDef = (d: FieldDef): string | null => ("section" in d ? d.section ?? null : null);
const boxOfDef = (d: FieldDef): string | undefined => ("box" in d ? d.box : undefined);
/** 一格：键、声明、现在的值、是不是空心。 */
/** readOnly = 只披露、点不了（值照常亮，没有钮的样子；不是灰着）。 */
export interface StripField { readonly key: string; readonly def: FieldDef; readonly value: OptionValue; readonly once?: boolean; readonly readOnly?: boolean }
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
  /** 标题后面的一句小字（马后炮：这一步做了什么）。 */
  readonly note?: string | null;
  /** 最右边那颗钮画成「确定」（勾）而不是「关掉」（叉）：马后炮——那一步已经做了，点了只是收起。 */
  readonly confirm?: boolean;
}
export interface FieldStripCallbacks {
  onChange(f: StripField, value: OptionValue): void;
  /** 点了一格颜色的色块（宿主去开取色面板、让它指着这一格）。不给 = 色块点不动。 */
  onPickColor?(f: StripField): void;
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
  const el = fieldControl(f.def, f.value, (v) => cb.onChange(f, v), { zero, ...(cb.onPickColor ? { pickColor: () => cb.onPickColor!(f) } : {}) });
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
    const t = sectionOfDef(f.def);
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
/** 盒子的总开关：图标钮 + 右下角小三角；小三角 / 右键 = 弹出这一盒的其余几格。 */
function boxMaster(master: StripField, members: readonly StripField[], cb: FieldStripCallbacks): HTMLElement {
  const w = document.createElement("span"); w.className = "fstrip-box";
  const b = iconToggle(master, cb); w.appendChild(b);
  if (master.readOnly || !members.length) return w;
  const caret = document.createElement("button"); caret.type = "button"; caret.className = "fstrip-box-caret"; caret.title = `${master.def.label}：选项`; caret.setAttribute("aria-haspopup", "true");
  w.appendChild(caret);
  const bands = (): IconGridBand[] => {
    const toggles = members.filter((f) => f.def.kind === "bool"), out: IconGridBand[] = [];
    if (toggles.length) out.push({ title: "", row: true, cells: toggles.map((f) => ({ id: `b:${f.key}`, label: f.def.label, ...((f.def as { icon?: string }).icon ? { icon: (f.def as { icon?: string }).icon! } : {}), ...(f.value === true ? { look: "solid" as const } : {}) })) });
    return out;
  };
  const open = (): void => toggleNavMenuPopup({ anchor: w, place: "above", bands: bands(), onPick: (id: string) => {
    const [k, key, ...v] = id.split(":"), f = members.find((m) => m.key === key);
    if (!f) return;
    cb.onChange(f, k === "b" ? f.value !== true : v.join(":"));
  } });
  caret.addEventListener("click", (e) => { e.stopPropagation(); open(); });
  // 右键（浏览器的 contextmenu：鼠标右键，安卓上手指长按也是它）= 弹出。这颗钮上自己另写的那份长按计时 2026-12-11 收掉了
  //   （输入模块施工单第 17 刀顺带，user 12-11 定：长按怎么判只留输入模块一份）；没有 contextmenu 的设备（iPad）点小三角。
  b.addEventListener("contextmenu", (e) => { e.preventDefault(); open(); });
  return w;
}
/** 条上同一行两样之间的空（像素）：和 styles.css 里 .fstrip-bar > .line 的 gap 同一个数。 */
const BAR_GAP_PX = 8;

export function renderFieldStrip(root: HTMLElement, d: FieldStripInput, cb: FieldStripCallbacks): boolean {
  if (fieldEditing(root)) return false;
  const kids: HTMLElement[] = [];
  const all = [...d.bar, ...d.more], boxOf = (f: StripField) => boxOfDef(f.def), masters = new Map<string, StripField>();
  for (const f of d.bar) { const k = boxOf(f); if (k && !masters.has(k)) masters.set(k, f); }
  const isMember = (f: StripField): boolean => { const k = boxOf(f); return !!k && masters.has(k) && masters.get(k) !== f; };
  const more = d.more.filter((f) => !isMember(f));
  if (d.open && more.length) kids.push(sheet(more, cb, !!d.zero));
  const bar = document.createElement("div"); bar.className = "fstrip-bar";
  const items: LineItem[] = [];
  const t = document.createElement("span"); t.className = `fstrip-title${d.titleOnce ? " once" : ""}`; t.textContent = d.title; items.push({ el: t });
  if (d.note) { const n = document.createElement("span"); n.className = "fstrip-note"; n.textContent = d.note; items.push({ el: n, glue: "prev" as const }); }
  const one = (f: StripField): HTMLElement => (f.def.kind === "bool" && (f.def as { icon?: string }).icon ? iconToggle(f, cb) : cell(f, cb, !!d.zero));
  for (const f of d.bar) {
    if (isMember(f)) continue;
    const k = boxOf(f);
    items.push({ el: k && masters.get(k) === f ? boxMaster(f, all.filter((m) => boxOf(m) === k && m !== f), cb) : one(f), ...(items.length === 1 ? { glue: "prev" as const } : {}) });   // 标题黏着第一格
  }
  const tail = document.createElement("span"); tail.className = "fstrip-tail";   // 「…」和关掉钉在一起、不折行
  if (more.length) {
    const m = document.createElement("button"); m.type = "button"; m.className = `fstrip-more${d.open ? " on" : ""}`;
    m.innerHTML = iconHtml(d.open ? "chevron-down" : "chevron-up"); m.title = d.open ? "收起" : `还有 ${more.length} 项`; m.setAttribute("aria-expanded", d.open ? "true" : "false");
    m.addEventListener("click", () => cb.onToggle(!d.open));
    tail.appendChild(m);
  }
  if (cb.onDismiss) {
    const x = document.createElement("button"); x.type = "button"; x.className = `fstrip-dismiss${d.confirm ? " is-confirm" : ""}`; x.title = d.confirm ? "确定（这一步已经做了，收起这一格）" : "关掉"; x.innerHTML = iconHtml(d.confirm ? "check" : "x");
    x.addEventListener("click", () => cb.onDismiss!());
    tail.appendChild(x);
  }
  if (tail.childElementCount) items.push({ el: tail, glue: "prev" });   // 「…」黏着最后一格
  kids.push(bar);
  root.replaceChildren(...kids);
  const avail = maxWidthOf(root.parentElement ?? root) - 16;   // 一行最多多宽 = 外面那一块最多能有多宽（它的 max-width，样式里定）减去条自己的左右边距（.hud-dash > .fstrip 的 padding）
  layoutLines(bar, items, avail > 0 ? avail : innerWidth - 32, BAR_GAP_PX);
  return true;
}
