// src/user-space/ui-adapter/hierarchy.ts —— 大纲窗（Outliner；层级、资源、读不了的数据三页）：左上那颗钮、一扇浮窗、标题栏上的页签和开关、列表上面的说明和命令钮、里面一个树形列表（display.lists 的一张 ↔ 树形列表）。
// 2026-12-10（Claude Opus 5.5）：标题的下拉换成页签（user「还是想要tab」）；页签露哪几页照那一张的 pages；没有行时画灰框（empty）。
// created 2026-12-06 by Claude Fable 5.2。讨论 ai-docs/talks/20261206-hierarchy-window-architecture.md。
// 这里只做翻译：那一张清单变了 → 把行原样交给树形列表（@internal/workbench-elements 的 mountTreeList，不认识接口）；人在一行上做了什么 → ui.list(那一张, 动作)；
//   点钮、点窗上的 × → ui.act(开关这扇窗的动作)。窗开没开以 display 为准（这扇窗的几页里有没有一张不是 null），这里不另记。
// 一行是什么、点了做什么、展开着哪些、合不合成一行都在交互那一侧（src/user-space/interaction/lists/hierarchy.ts）。
// 2026-12-07（Claude Opus 5.5，UX 表第 102 件）：树形列表搬进界面零件库（user「搬」）；标题 = 下拉（交过来的几页，只有一页也是下拉，user「只有一个的下拉也是下拉」）；
//   标题栏上的开关（display 里清单的 options）；右键一行 = list(…, context)，右键弹出来的窗钉在那一行上 —— 钉子 = listRowAnchor（右键弹出那一块来问）。
// 浮窗整页只有一扇，换一份文档接着用（位置只在这一次开页面期间记着，不写设备、不写文件）；钮跟着这一份适配器装、拆。
import { mountTreeList, type TreeList, type TreeListCallbacks, type TreeListText } from "@internal/workbench-elements";
import { HIERARCHY_WINDOW, LIST_PAGES, WINDOW_PLACE_GROUP, windowPlaceKey, type InteractionActionItem, type InteractionUiInterface, type ListOption } from "../interaction/ui-interface.ts";
import { iconHtml } from "../../app/ui/icon.ts";
import { createFloatWin, type FloatWin } from "../../app/ui/menu-window.ts";
import type { AdapterPart } from "./part.ts";

/** 树形列表上给人看的字（库里不带默认文字）。 */
const TEXT: TreeListText = { expand: "展开", collapse: "收起", rename: "改名", nameField: "名字", mergeCopies: "合起来", spreadCopies: "摊开每一份", unnamedSuffix: "（没起名）" };

type Pos = Parameters<Parameters<typeof createFloatWin>[0]["store"]["set"]>[1];
/** 整页一扇：窗、标题栏上的开关钮、里面的树形列表、现在接着的那一份（换一份文档 = 换掉）。 */
let page: { readonly fw: FloatWin; readonly tree: TreeList; readonly tools: HTMLElement; readonly head: HTMLElement; readonly empty: HTMLElement; cur: Current | null; onClosed: (() => void) | null } | null = null;
/** 现在接着的那一份适配器：回调、现在开着哪一页、开关。 */
interface Current { readonly cb: TreeListCallbacks; list: string; options: readonly ListOption[]; option(id: string): void; command(id: string): void; pick(page: string): void; place(): Pos | null; moved(p: Pos): void }
function windowOnce(): NonNullable<typeof page> {
  if (page) return page;
  const tools = document.createElement("span"); tools.className = "float-tools";
  const fw = createFloatWin({ id: "hierarchy", title: "大纲", bodyClass: "tree-body", store: { get: () => page?.cur?.place() ?? null, set: (_id, p) => page?.cur?.moved(p) }, onOpenChange: (o) => { if (!o) page?.onClosed?.(); },
    tabs: { pick: (id) => page?.cur?.pick(id) } });
  tools.addEventListener("click", (e) => { const b = (e.target as Element).closest<HTMLElement>("[data-option]"); if (b) page?.cur?.option(b.dataset.option!); });
  // 页里最上面一条：说明、命令钮、这一页的开关（开关只属于这一页，不放标题栏，user 12-10）
  const head = document.createElement("div"); head.className = "outliner-head"; head.hidden = true;
  head.addEventListener("click", (e) => { const b = (e.target as Element).closest<HTMLButtonElement>("[data-command]"); if (b && !b.disabled) page?.cur?.command(b.dataset.command!); });
  const empty = document.createElement("div"); empty.className = "outliner-empty"; empty.hidden = true;
  const pane = document.createElement("div");
  fw.body.append(head, empty, pane);
  const to = (): TreeListCallbacks | null => page?.cur?.cb ?? null;
  const tree = mountTreeList(pane, {
    tap: (row, how) => to()?.tap(row, how), expand: (row, open) => to()?.expand(row, open), count: (row) => to()?.count(row),
    cell: (row, cell) => to()?.cell(row, cell), rename: (row, name) => to()?.rename(row, name), drop: (row, parent, before) => to()?.drop(row, parent, before),
    context: (row) => to()?.context?.(row),
  }, { text: TEXT, scroller: fw.body, rowHeight: 32 });
  page = { fw, tree, tools, head, empty, cur: null, onClosed: null };
  return page;
}
/** 大纲窗里 row 那一行的钉子（右键弹出来的窗钉在它上面）：窗整页只有一扇，所以不分哪一张清单；窗还没建 = null。 */
export function listRowAnchor(row: string): HTMLElement | null { return page?.tree.anchor(row) ?? null; }
/** 标题栏上的开关钮照 options 重画（样子一样就不动）。 */
function drawTools(el: HTMLElement, options: readonly ListOption[]): void {
  const key = JSON.stringify(options);
  if (el.dataset.key === key) return;
  el.dataset.key = key;
  el.innerHTML = options.map((o) => `<button type="button" class="float-tool${o.on ? " is-on" : ""}" data-option="${o.id}" aria-pressed="${o.on}" title="${o.label.replace(/"/g, "&quot;")}" aria-label="${o.label.replace(/"/g, "&quot;")}">${iconHtml(o.icon)}</button>`).join("");
}

/** 列表上面的说明和命令钮（样子一样就不动）。 */
function drawHead(el: HTMLElement, tools: HTMLElement, note: string | null, commands: readonly InteractionActionItem[], options: readonly ListOption[]): void {
  drawTools(tools, options);
  const key = JSON.stringify([note, commands]);
  el.hidden = note === null && commands.length === 0 && options.length === 0;
  if (el.dataset.key === key) return;
  el.dataset.key = key; el.replaceChildren();
  if (note !== null) { const n = document.createElement("div"); n.className = "outliner-note"; n.textContent = note; el.append(n); }
  const row = document.createElement("div"); row.className = "outliner-commands";
  row.append(tools);
  for (const c of commands) {
    const b = document.createElement("button"); b.type = "button"; b.className = "outliner-command"; b.dataset.command = c.id; b.textContent = c.label;
    b.disabled = !!c.disabled; b.title = c.disabled ? `${c.label}：${c.disabled}` : c.hint ?? c.label; row.append(b);
  }
  el.append(row);
}

/** before = 钮插在谁前面（左上那一排）。 */
export function hierarchyPart(d: { readonly ui: InteractionUiInterface; readonly before: HTMLElement }): AdapterPart {
  const { ui } = d, tc = ui.cursor();
  const btn = document.createElement("button");
  btn.type = "button"; btn.className = "tb-btn gizmo-hier"; btn.title = "大纲"; btn.innerHTML = iconHtml("hierarchy-tree"); btn.setAttribute("aria-pressed", "false");
  btn.addEventListener("click", () => ui.act(HIERARCHY_WINDOW));
  d.before.before(btn);
  /** 正在照 display 开关窗：这时窗报的「关了」不是人点的。 */
  let syncing = false;
  const cur: Current = {
    list: LIST_PAGES[0].id, options: [],
    cb: {
      tap: (row, how) => act({ kind: "tap", row, ...how }), expand: (row, open) => act({ kind: "expand", row, open }), count: (row) => act({ kind: "count", row }),
      cell: (row, cell) => act({ kind: "cell", row, cell }), rename: (row, name) => act({ kind: "rename", row, name }), drop: (row, parent, before) => act({ kind: "drop", row, parent, before }),
      context: (row) => act({ kind: "context", row }),
    },
    option: (id) => act({ kind: "option", option: id }),
    command: (id) => act({ kind: "command", command: id }),
    pick: (p) => act({ kind: "page", page: p }),
    place: () => ui.display.places[HIERARCHY_WINDOW] ?? null,   // 窗开的时候照它摆（这一份文档上次摆在哪；2026-12-09）
    moved: (p) => { ui.set(WINDOW_PLACE_GROUP, windowPlaceKey(HIERARCHY_WINDOW, "left"), p.left); ui.set(WINDOW_PLACE_GROUP, windowPlaceKey(HIERARCHY_WINDOW, "top"), p.top); },
  };
  function act(a: Parameters<InteractionUiInterface["list"]>[1]): void { ui.list(cur.list, a); }
  return {
    sync() {
      const f = tc.take();
      if (f && !f.has("lists")) return;
      const open = LIST_PAGES.find((p) => ui.display.lists[p.id])?.id;
      const list = open ? ui.display.lists[open]! : null;
      btn.setAttribute("aria-pressed", String(list !== null));
      if (!list || !open) {
        if (page?.fw.isOpen() && page.cur === cur) { syncing = true; page.fw.close(); syncing = false; }
        return;
      }
      const w = windowOnce();
      cur.list = open; cur.options = list.options;
      w.cur = cur; w.onClosed = () => { if (!syncing && LIST_PAGES.some((p) => ui.display.lists[p.id])) ui.act(HIERARCHY_WINDOW); };   // 人点了窗上的 × = 交回开关这扇窗的动作
      w.fw.setTabs(list.pages.map((p) => ({ id: p.id, label: p.title })), open);
      drawHead(w.head, w.tools, list.note, list.commands, list.options);
      w.empty.hidden = list.empty === null || list.rows.length > 0; w.empty.textContent = list.empty ?? "";
      w.tree.set({ rows: list.rows, minDragDepth: list.minDragDepth });
      if (!w.fw.isOpen()) { syncing = true; w.fw.open(btn, "start"); syncing = false; }
      w.fw.clamp();
    },
    close() {
      tc.close(); btn.remove();
      if (page && page.cur === cur) { page.cur = null; page.onClosed = null; if (page.fw.isOpen()) page.fw.close(); page.tree.set({ rows: [], minDragDepth: 0 }); }
    },
  };
}
