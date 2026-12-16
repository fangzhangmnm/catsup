// src/user-space/ui-adapter/hierarchy.ts —— 大纲窗（Outliner；层级、图层、资源三页）：左上那颗钮、一扇浮窗、标题栏上的页签和开关、列表上面的说明和命令钮、里面一个树形列表（display.lists 的一张 ↔ 树形列表）。
// 2026-12-10（Claude Opus 5.5）：标题的下拉换成页签（user「还是想要tab」）；页签露哪几页照那一张的 pages；没有行时画灰框（empty）。
// created 2026-12-06 by Claude Fable 5.2。讨论 ai-docs/talks/20261206-hierarchy-window-architecture.md。
// 这里只做翻译：那一张清单变了 → 把行原样交给树形列表（@internal/workbench-elements 的 mountTreeList，不认识接口）；人在一行上做了什么 → ui.list(那一张, 动作)；
//   点钮、点窗上的 × → ui.act(开关这扇窗的动作)。窗开没开以 display 为准（这扇窗的几页里有没有一张不是 null），这里不另记。
// 一行是什么、点了做什么、展开着哪些、合不合成一行都在交互那一侧（src/user-space/interaction/lists/hierarchy.ts）。
// 2026-12-07（Claude Opus 5.5，UX 表第 102 件）：树形列表搬进界面零件库（user「搬」）；标题 = 下拉（交过来的几页，只有一页也是下拉，user「只有一个的下拉也是下拉」）；
//   标题栏上的开关（display 里清单的 options）；右键一行 = list(…, context)，右键弹出来的窗钉在那一行上 —— 钉子 = listRowAnchor（右键弹出那一块来问）。
// 浮窗整页只有一扇，换一份文档接着用（位置只在这一次开页面期间记着，不写设备、不写文件）；钮跟着这一份适配器装、拆。
import { mountTreeList, settingRowHtml, wireSettingRows, type TreeList, type TreeListCallbacks, type TreeListText } from "@internal/workbench-elements";
import { togglePopupMenu } from "../../app/ui/popup-menu.ts";
import { HIERARCHY_WINDOW, LIST_PAGES, WINDOW_PLACE_GROUP, windowPlaceKey, LIST_RENAME, type InteractionField, type InteractionUiInterface, type ListDisplay, type ListOption, type ListRow } from "../interaction/ui-interface.ts";
import { pointColorPanel } from "./color-panel.ts";
import { fieldControl, fieldEditing } from "../../app/ui/field-control.ts";
import type { OptionValue } from "../../controller/tool-options.ts";
import { iconHtml } from "../../app/ui/icon.ts";
import { createFloatWin, type FloatWin } from "../../app/ui/menu-window.ts";
import type { AdapterPart } from "./part.ts";

/** 树形列表上给人看的字（库里不带默认文字）。 */
const TEXT: TreeListText = { expand: "展开", collapse: "收起", rename: "改名", nameField: "名字", mergeCopies: "合起来", spreadCopies: "摊开每一份", unnamedSuffix: "（没起名）", menu: "更多（改名、上移下移……）" };

type Pos = Parameters<Parameters<typeof createFloatWin>[0]["store"]["set"]>[1];
/** 整页一扇：窗、标题栏上的开关钮、里面的树形列表、现在接着的那一份（换一份文档 = 换掉）。 */
let page: { readonly fw: FloatWin; readonly tree: TreeList; readonly head: HTMLElement; readonly empty: HTMLElement; cur: Current | null; onClosed: (() => void) | null } | null = null;
/** 现在接着的那一份适配器：回调、现在开着哪一页、开关。 */
interface Current { readonly cb: TreeListCallbacks; list: string; options: readonly ListOption[]; rows: readonly ListRow[]; field(f: InteractionField, v: OptionValue): void; pickColor(f: InteractionField): void; statusMode(mode: string): void; option(id: string): void; command(id: string): void; pick(page: string): void; place(): Pos | null; moved(p: Pos): void }
function windowOnce(): NonNullable<typeof page> {
  if (page) return page;
  const fw = createFloatWin({ id: "hierarchy", title: "大纲", bodyClass: "tree-body", store: { get: () => page?.cur?.place() ?? null, set: (_id, p) => page?.cur?.moved(p) }, onUserClose: () => page?.onClosed?.(),
    tabs: { pick: (id) => page?.cur?.pick(id) } });
  // 页头一行（照 Blender 大纲视图）：搜索框、「?」（这一页是做什么的，点了在下面展开；零件库的设置行，和写歌同一个）、命令钮、「…」显示设置（这一页怎么显示的开关）
  const head = document.createElement("div"); head.className = "outliner-head"; head.hidden = true;
  wireSettingRows(head);
  head.addEventListener("click", (e) => {
    const t = e.target as Element, b = t.closest<HTMLButtonElement>("[data-command]");
    if (b && !b.disabled) { page?.cur?.command(b.dataset.command!); return; }
    const sm = t.closest<HTMLButtonElement>("[data-status-mode]");
    if (sm) { page?.cur?.statusMode(sm.dataset.statusMode!); return; }
    const show = t.closest<HTMLButtonElement>(".outliner-show");
    if (show) togglePopupMenu<string>({ anchor: show, align: "end", items: () => (page?.cur?.options ?? []).map((o) => ({ id: o.id, label: o.label, checked: o.on })), onPick: (id) => page?.cur?.option(id) });
  });
  const empty = document.createElement("div"); empty.className = "outliner-empty"; empty.hidden = true;
  const pane = document.createElement("div");
  fw.body.append(head, empty, pane);
  const to = (): TreeListCallbacks | null => page?.cur?.cb ?? null;
  const tree = mountTreeList(pane, {
    tap: (row, how) => to()?.tap(row, how), expand: (row, open) => to()?.expand(row, open), count: (row) => to()?.count(row),
    cell: (row, cell) => to()?.cell(row, cell), rename: (row, name) => to()?.rename(row, name), drop: (row, parent, before) => to()?.drop(row, parent, before),
    context: (row) => to()?.context?.(row), drawer: (row, el) => to()?.drawer?.(row, el),
    status: (rows, how) => to()?.status?.(rows, how), menu: (row, anchor) => to()?.menu?.(row, anchor),
  }, { text: TEXT, scroller: fw.body, rowHeight: 28 });   // = 样式表的 --row-h（字体和间距规范）
  page = { fw, tree, head, empty, cur: null, onClosed: null };
  return page;
}
/** 大纲窗里 row 那一行的钉子（右键弹出来的窗钉在它上面）：窗整页只有一扇，所以不分哪一张清单；窗还没建 = null。 */
export function listRowAnchor(row: string): HTMLElement | null { return page?.tree.anchor(row) ?? null; }
const esc = (x: string): string => x.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
/** 页头（样子一样就不动）。 */
function drawHead(el: HTMLElement, l: ListDisplay): void {
  const key = JSON.stringify([l.help, l.search, l.commands, l.options.map((o) => o.id), l.statusModes]);
  if (el.dataset.key === key) return;
  el.dataset.key = key;
  el.hidden = l.help === null && l.search === null && l.commands.length === 0 && l.options.length === 0 && l.statusModes === null;
  const search = l.search ? `<input class="outliner-search" type="search" placeholder="${esc(l.search.placeholder)}"${l.search.disabled ? ` disabled title="${esc(`搜索：${l.search.disabled}`)}"` : ""}>` : "";
  const commands = l.commands.map((c) => `<button type="button" class="outliner-command" data-command="${esc(c.id)}"${c.disabled ? " disabled" : ""} title="${esc(c.disabled ? `${c.label}：${c.disabled}` : c.hint ?? c.label)}">${esc(c.label)}</button>`).join("");
  // 显示设置 = 一颗「…」（user 12-10：「这个应该叫显示设置吧，是不是用...或者扳手就行了」）：钮上不写字，悬停 / 读屏写「显示设置」
  // 点状态改哪一样（2026-12-14 tentative）：几颗只露图标的钮，按着的那一颗 = 现在改的那一样
  const modes = l.statusModes ? `<span class="outliner-modes" role="radiogroup" aria-label="点状态改哪一样">${l.statusModes.items.map((m) => `<button type="button" class="outliner-mode${m.id === l.statusModes!.current ? " is-on" : ""}" data-status-mode="${esc(m.id)}" role="radio" aria-checked="${m.id === l.statusModes!.current}" title="${esc(m.label)}" aria-label="${esc(m.label)}">${iconHtml(m.icon)}</button>`).join("")}</span>` : "";
  const show = l.options.length ? `<button type="button" class="outliner-show" aria-haspopup="menu" title="显示设置" aria-label="显示设置">${iconHtml("more")}</button>` : "";
  el.innerHTML = settingRowHtml({ labelHtml: search, notes: l.help ? [{ mark: "?", label: "这是什么", html: esc(l.help).replace(/\n/g, "<br>") }] : [], ...(commands || show || modes ? { controlHtml: commands + modes + show } : {}) });
}

/** 一行的抽屉里装那一行的字段（行的 drawer）。一格的控件 = 和工具仪表盘、物件设置窗口同一份（field-control.ts）。
 *  什么时候重填归树形列表：字段变了（记号 = 字段的 JSON）才叫这里，样子一样不重填、正在打字不被打断。 */
function fillDrawer(el: HTMLElement, fields: readonly InteractionField[], cur: Current): void {
  for (const f of fields) {
    const c = fieldControl(f.def, f.value, (v) => cur.field(f, v), { pickColor: () => cur.pickColor(f) });   // 颜色那一格的色块：取色面板指着它
    let r: HTMLElement = c;
    if (!c.classList.contains("strip-field")) { r = document.createElement("div"); const t = document.createElement("span"); t.className = "strip-label"; t.textContent = f.def.label; r.append(t, c); }
    r.classList.add("inspector-row"); r.dataset.field = f.key; el.append(r);
  }
}
/** before = 钮插在谁前面（左上那一排）。 */
export function hierarchyPart(d: { readonly ui: InteractionUiInterface; readonly before: HTMLElement }): AdapterPart {
  const { ui } = d, tc = ui.cursor();
  const btn = document.createElement("button");
  btn.type = "button"; btn.className = "tb-btn gizmo-hier"; btn.title = "大纲"; btn.innerHTML = iconHtml("hierarchy-tree"); btn.setAttribute("aria-pressed", "false");
  btn.addEventListener("click", () => ui.act(HIERARCHY_WINDOW));
  d.before.before(btn);
  const cur: Current = {
    list: LIST_PAGES[0].id, options: [], rows: [],
    cb: {
      tap: (row, how) => act({ kind: "tap", row, ...how }), expand: (row, open) => act({ kind: "expand", row, open }), count: (row) => act({ kind: "count", row }),
      cell: (row, cell) => act({ kind: "cell", row, cell }), rename: (row, name) => act({ kind: "rename", row, name }), drop: (row, parent, before) => act({ kind: "drop", row, parent, before }),
      context: (row) => act({ kind: "context", row }),
      drawer: (row, el) => { const r = cur.rows.find((x) => x.id === row); if (r?.drawer) fillDrawer(el, r.drawer, cur); },
      status: (rows, how) => act({ kind: "status", rows, alt: how.alt }),
      menu: (row, anchor) => {   // 「…」：贴着那颗钮弹一层；改名 = 直接在行上改（不交回）
        const items = cur.rows.find((x) => x.id === row)?.menu ?? [];
        togglePopupMenu<string>({ anchor, align: "end", items: () => items.map((it) => ({ id: it.id, label: it.label, ...(it.icon ? { icon: it.icon } : {}), ...(it.disabled ? { disabled: true, tip: it.disabled } : it.hint ? { tip: it.hint } : {}) })),
          onPick: (id) => { if (id === LIST_RENAME) page?.tree.startRename(row); else act({ kind: "menu", row, item: id }); } });
      },
    },
    statusMode: (mode) => act({ kind: "statusMode", mode }),
    field: (f, v) => ui.set(f.group, f.key, v), pickColor: (f) => pointColorPanel(ui, f),
    option: (id) => act({ kind: "option", option: id }),
    command: (id) => act({ kind: "command", command: id }),
    pick: (p) => act({ kind: "page", page: p }),
    place: () => ui.display.places[HIERARCHY_WINDOW] ?? null,   // 窗开的时候照它摆（这一份文档上次摆在哪；2026-12-09）
    moved: (p) => { ui.set(WINDOW_PLACE_GROUP, windowPlaceKey(HIERARCHY_WINDOW, "left"), p.left); ui.set(WINDOW_PLACE_GROUP, windowPlaceKey(HIERARCHY_WINDOW, "top"), p.top); },
  };
  /** 抽屉里正在打数、拖滑条时攒着没画的变动：做完的那一帧补画。 */
  let pending = false;
  function act(a: Parameters<InteractionUiInterface["list"]>[1]): void { ui.list(cur.list, a); }
  return {
    sync() {
      const f = tc.take();
      if (f && !f.has("lists") && !pending) return;
      const open = LIST_PAGES.find((p) => ui.display.lists[p.id])?.id;
      const list = open ? ui.display.lists[open]! : null;
      btn.setAttribute("aria-pressed", String(list !== null));
      if (!list || !open) {
        if (page && page.cur === cur) page.fw.setWanted(false);
        return;
      }
      const w = windowOnce();
      pending = w.cur === cur && fieldEditing(w.fw.body);   // 重画会把抽屉里的框、滑条换掉
      if (pending) return;
      cur.list = open; cur.options = list.options;
      w.cur = cur; w.onClosed = () => { if (LIST_PAGES.some((p) => ui.display.lists[p.id])) ui.act(HIERARCHY_WINDOW); };   // 人点了窗上的 × = 交回开关这扇窗的动作
      w.fw.setTabs(list.pages.map((p) => ({ id: p.id, label: p.title })), open);
      drawHead(w.head, list);
      cur.rows = list.rows;
      w.empty.hidden = list.empty === null || list.rows.length > 0; w.empty.textContent = list.empty ?? "";
      w.tree.set({ rows: list.rows.map(({ drawer, menu, ...r }) => ({ ...r, ...(menu?.length ? { menu: true } : {}), ...(drawer ? { drawer: JSON.stringify(drawer) } : {}) })), minDragDepth: list.minDragDepth });   // 抽屉的记号 = 里面字段的 JSON；「…」里的项留在这边，点开时照 cur.rows 弹
      w.fw.setWanted(true, btn, "start");
      w.fw.clamp();
    },
    close() {
      tc.close(); btn.remove();
      if (page && page.cur === cur) { page.cur = null; page.onClosed = null; page.fw.setWanted(false); page.tree.set({ rows: [], minDragDepth: 0 }); }
    },
  };
}
