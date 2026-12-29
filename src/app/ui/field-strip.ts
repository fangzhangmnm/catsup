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
// 每一格 = 一块预制块，经宿主挂（UI 预制件工单第 1 刀，2026-12-16 Claude Fable 5.2）：一条字段条一个宿主，值变了只更新挂着的那几块；
//   条的结构（哪几格、展没展开、标题）变了才重搭，搭的时候挂着的那几块原样搬过去。只是字宽变了：断行的地方没变就什么都不挪。
import { englishUI, uiText } from "../../controller/ui-language.ts";
import type { FieldDef, OptionValue } from "../../controller/tool-options.ts";
import { fieldHost, type FieldHost } from "./field-control.ts";
import { iconHtml } from "./icon.ts";
import type { IconGridBand } from "./icon-grid.ts";
import { toggleNavMenuPopup } from "./nav-menu.ts";
import { layoutLines, linesStillFit, maxWidthOf, type LineItem } from "./line-break.ts";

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
  /** changing = 手还没松。 */
  onChange(f: StripField, value: OptionValue, changing: boolean): void;
  /** 请宿主开取色面板指着这一格（path = 值里的哪一部分，空 = 整个值）；follow、path = null 照预制块的合同（field-controls/contract.ts 的 editPart）。不给 = 色块点不动。 */
  onPickColor?(f: StripField, path: readonly (string | number)[] | null, follow: boolean): void;
  /** 点了「…」：要展开 = true。 */
  onToggle(open: boolean): void;
  /** 有这个 = 条的最右边画一个关掉的钮。 */
  onDismiss?(): void;
}

/** 这一条的字段在宿主里的配置组（字段条不认识配置组：一条里键不重复）。 */
const GROUP = "";
const hostField = (f: StripField) => ({ group: GROUP, key: f.key, def: f.def, value: f.value, ...(f.once ? { once: true } : {}), ...(f.readOnly ? { readOnly: true } : {}) });
const iconOf = (d: FieldDef): string | undefined => (d.kind === "bool" ? d.icon : undefined);
/** 一格画成什么：带图标的开关 = 图标开关，别的照声明和默认；zero = 数值格带归零钮。 */
const cell = (host: FieldHost, f: StripField, zero = false): HTMLElement => host.cell(hostField(f), iconOf(f.def) ? { name: "icon_toggle" } : zero ? { zero: true } : undefined);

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

function sheet(host: FieldHost, fields: readonly StripField[], zero: boolean): HTMLElement {
  const box = document.createElement("div");
  box.className = "fstrip-sheet";
  for (const s of sectionsOf(fields)) {
    const sec = document.createElement("div"); sec.className = "fstrip-section";
    if (s.title) { const h = document.createElement("div"); h.className = "fstrip-section-title"; h.textContent = s.title; sec.appendChild(h); }
    for (const row of rowsOf(s.fields)) {
      const r = document.createElement("div");
      if (row[0]!.def.kind === "bool") { r.className = "fstrip-toggles"; for (const f of row) r.appendChild(cell(host, f)); }
      else {
        r.className = "fstrip-row";
        const f = row[0]!, c = cell(host, f, zero), control = host.controlOf(hostField(f));
        if (control.layout === "row" && !control.labeled) {   // 名字不在自己身上的那一块（只露图标的下拉）：小窗里名字写在旁边（条上不写，省地方）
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

/** 盒子的总开关：图标钮 + 右下角小三角；小三角 / 右键 = 弹出这一盒的其余几格。 */
function boxMaster(host: FieldHost, master: StripField, members: () => readonly StripField[], change: (f: StripField, v: OptionValue) => void): HTMLElement {
  const w = document.createElement("span"); w.className = "fstrip-box";
  const b = cell(host, master); w.appendChild(b);
  if (master.readOnly || !members().length) return w;
  const caret = document.createElement("button"); caret.type = "button"; caret.className = "fstrip-box-caret"; caret.title = (englishUI ? `${master.def.label} options` : `${master.def.label}：选项`); caret.setAttribute("aria-haspopup", "true");
  w.appendChild(caret);
  const bands = (): IconGridBand[] => {
    const toggles = members().filter((f) => f.def.kind === "bool"), out: IconGridBand[] = [];
    if (toggles.length) out.push({ title: "", row: true, cells: toggles.map((f) => ({ id: `b:${f.key}`, label: f.def.label, ...(iconOf(f.def) ? { icon: iconOf(f.def)! } : {}), ...(f.value === true ? { look: "solid" as const } : {}) })) });
    return out;
  };
  const open = (): void => toggleNavMenuPopup({ anchor: w, place: "above", bands: bands(), onPick: (id: string) => {
    const [k, key, ...v] = id.split(":"), f = members().find((m) => m.key === key);
    if (!f) return;
    change(f, k === "b" ? f.value !== true : v.join(":"));
  } });
  caret.addEventListener("click", (e) => { e.stopPropagation(); open(); });
  // 右键（浏览器的 contextmenu：鼠标右键，安卓上手指长按也是它）= 弹出。这颗钮上自己另写的那份长按计时 2026-12-11 收掉了
  //   （输入模块施工单第 17 刀顺带，user 12-11 定：长按怎么判只留输入模块一份）；没有 contextmenu 的设备（iPad）点小三角。
  b.addEventListener("contextmenu", (e) => { e.preventDefault(); open(); });
  return w;
}
/** 条上同一行两样之间的空（像素）：和 styles.css 里 .fstrip-bar > .line 的 gap 同一个数。 */
const BAR_GAP_PX = 8;

export interface FieldStrip {
  /** 照 d 画。交回 false = 这一次有该做的没做（断行的地方变了，而条上正有一格在打字：挪元素会把打到一半的字收掉），宿主下一次再叫。 */
  render(d: FieldStripInput, cb: FieldStripCallbacks): boolean;
  close(): void;
}
/** 在 root 里开一条字段条。 */
export function createFieldStrip(root: HTMLElement): FieldStrip {
  let now: { d: FieldStripInput; cb: FieldStripCallbacks } | null = null, shape = "", bar: HTMLElement | null = null, items: LineItem[] = [];
  const find = (key: string): StripField | undefined => (now ? [...now.d.bar, ...now.d.more].find((x) => x.key === key) : undefined);
  const host = fieldHost({
    set: (f, v, changing) => { const g = find(f.key); if (g) now?.cb.onChange(g, v, changing); },
    editPart: (f, path, follow) => { const g = find(f.key); if (g) now?.cb.onPickColor?.(g, path, follow); },
  });
  const boxOf = (f: StripField) => boxOfDef(f.def);
  /** 条长什么样的记号：值不在里面（值变了只更新挂着的预制块）。 */
  const shapeOf = (d: FieldStripInput, cb: FieldStripCallbacks): string => JSON.stringify([d.title, !!d.titleOnce, d.note ?? null, d.open, !!d.zero, !!d.confirm, !!cb.onDismiss,
    [d.bar, d.more].map((fs) => fs.map((f) => [f.key, f.def.label, host.controlOf(hostField(f), iconOf(f.def) ? { name: "icon_toggle" } : undefined).name, sectionOfDef(f.def), boxOf(f) ?? null, !!f.readOnly]))]);
  const avail = (): number => { const w = maxWidthOf(root.parentElement ?? root) - 16; return w > 0 ? w : innerWidth - 32; };   // 一行最多多宽 = 外面那一块最多能有多宽（它的 max-width，样式里定）减去条自己的左右边距（.hud-dash > .fstrip 的 padding）
  const typing = (): boolean => { const a = document.activeElement; return a instanceof HTMLInputElement && root.contains(a); };
  function build(d: FieldStripInput, cb: FieldStripCallbacks): void {
    const kids: HTMLElement[] = [];
    const masters = new Map<string, StripField>();
    for (const f of d.bar) { const k = boxOf(f); if (k && !masters.has(k)) masters.set(k, f); }
    const isMember = (f: StripField): boolean => { const k = boxOf(f); return !!k && masters.has(k) && masters.get(k) !== f; };
    const more = d.more.filter((f) => !isMember(f));
    if (d.open && more.length) kids.push(sheet(host, more, !!d.zero));
    bar = document.createElement("div"); bar.className = "fstrip-bar";
    items = [];
    const t = document.createElement("span"); t.className = `fstrip-title${d.titleOnce ? " once" : ""}`; t.textContent = d.title; items.push({ el: t });
    if (d.note) { const n = document.createElement("span"); n.className = "fstrip-note"; n.textContent = d.note; items.push({ el: n, glue: "prev" as const }); }
    for (const f of d.bar) {
      if (isMember(f)) continue;
      const k = boxOf(f);
      const members = (): readonly StripField[] => (now ? [...now.d.bar, ...now.d.more] : []).filter((m) => boxOf(m) === k && m.key !== f.key);   // 弹出时照这一刻的值
      items.push({ el: k && masters.get(k) === f ? boxMaster(host, f, members, (m, v) => now?.cb.onChange(m, v, false)) : cell(host, f, !!d.zero), ...(items.length === 1 ? { glue: "prev" as const } : {}) });   // 标题黏着第一格
    }
    const tail = document.createElement("span"); tail.className = "fstrip-tail";   // 「…」和关掉钉在一起、不折行
    if (more.length) {
      const m = document.createElement("button"); m.type = "button"; m.className = `fstrip-more${d.open ? " on" : ""}`;
      m.innerHTML = iconHtml(d.open ? "chevron-down" : "chevron-up"); m.title = d.open ? uiText("收起", "Collapse") : (englishUI ? `${more.length} more` : `还有 ${more.length} 项`); m.setAttribute("aria-expanded", d.open ? "true" : "false");
      m.addEventListener("click", () => now?.cb.onToggle(!now.d.open));
      tail.appendChild(m);
    }
    if (cb.onDismiss) {
      const x = document.createElement("button"); x.type = "button"; x.className = `fstrip-dismiss${d.confirm ? " is-confirm" : ""}`; x.title = d.confirm ? uiText("确定（这一步已经做了，收起这一格）", "Done (changes already applied)") : uiText("关掉", "Close"); x.innerHTML = iconHtml(d.confirm ? "check" : "x");
      x.addEventListener("click", () => now?.cb.onDismiss?.());
      tail.appendChild(x);
    }
    if (tail.childElementCount) items.push({ el: tail, glue: "prev" });   // 「…」黏着最后一格
    kids.push(bar);
    root.replaceChildren(...kids);
    layoutLines(bar, items, avail(), BAR_GAP_PX);
    host.sweep();
  }
  return {
    render(d, cb) {
      const s = shapeOf(d, cb);
      now = { d, cb };
      if (s !== shape || !bar) { shape = s; build(d, cb); return true; }
      for (const f of [...d.bar, ...d.more]) host.refresh(hostField(f));
      host.sweep();
      if (linesStillFit(bar, items, avail(), BAR_GAP_PX)) return true;
      if (typing()) return false;
      layoutLines(bar, items, avail(), BAR_GAP_PX);
      return true;
    },
    close() { host.clear(); root.replaceChildren(); now = null; bar = null; shape = ""; },
  };
}
