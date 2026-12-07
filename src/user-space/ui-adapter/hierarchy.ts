// src/user-space/ui-adapter/hierarchy.ts —— 层级窗口：左上那颗钮、一扇浮窗、里面一个树形列表（display.lists 的层级那一张 ↔ 树形列表）。
// created 2026-12-06 by Claude Fable 5.2。讨论 ai-docs/talks/20261206-hierarchy-window-architecture.md。
// 这里只做翻译：那一张清单变了 → 把行原样交给树形列表（src/app/ui/tree-list.ts，不认识接口）；人在一行上做了什么 → ui.list(层级, 动作)；
//   点钮、点窗上的 × → ui.act(开关这扇窗的动作)。窗开没开以 display 为准（那一张清单是不是 null），这里不另记。
// 一行是什么、点了做什么、展开着哪些都在交互那一侧（src/user-space/interaction/lists/hierarchy.ts）。
// 浮窗整页只有一扇，换一份文档接着用（位置只在这一次开页面期间记着，不写设备、不写文件）；钮跟着这一份适配器装、拆。
// 以后的资源和孤儿、素材架是同一个形状的另外几张清单：这扇窗的标题换成下拉、照选的那一页读另一张，树形列表不用改。
import { HIERARCHY_LIST, HIERARCHY_WINDOW, type InteractionUiInterface } from "../interaction/ui-interface.ts";
import { iconHtml } from "../../app/ui/icon.ts";
import { createFloatWin, type FloatWin } from "../../app/ui/menu-window.ts";
import { mountTreeList, type TreeList, type TreeListCallbacks } from "../../app/ui/tree-list.ts";
import type { AdapterPart } from "./part.ts";

type Pos = Parameters<Parameters<typeof createFloatWin>[0]["store"]["set"]>[1];
/** 整页一扇：窗、里面的树形列表、现在接着的回调（换一份文档 = 换回调）。 */
let page: { readonly fw: FloatWin; readonly tree: TreeList; cb: TreeListCallbacks | null; onClosed: (() => void) | null } | null = null;
let pos: Pos | null = null;
function windowOnce(): NonNullable<typeof page> {
  if (page) return page;
  const fw = createFloatWin({ id: "hierarchy", title: "层级", bodyClass: "tree-body", store: { get: () => pos, set: (_id, p) => { pos = p; } }, onOpenChange: (o) => { if (!o) page?.onClosed?.(); } });
  const pane = document.createElement("div");
  fw.body.append(pane);
  const to = (): TreeListCallbacks | null => page?.cb ?? null;
  const tree = mountTreeList(pane, {
    tap: (row, how) => to()?.tap(row, how), expand: (row, open) => to()?.expand(row, open), count: (row) => to()?.count(row),
    cell: (row, cell) => to()?.cell(row, cell), rename: (row, name) => to()?.rename(row, name), drop: (row, parent, before) => to()?.drop(row, parent, before),
  }, { scroller: fw.body });
  page = { fw, tree, cb: null, onClosed: null };
  return page;
}

/** before = 钮插在谁前面（左上那一排）。 */
export function hierarchyPart(d: { readonly ui: InteractionUiInterface; readonly before: HTMLElement }): AdapterPart {
  const { ui } = d, tc = ui.cursor();
  const btn = document.createElement("button");
  btn.type = "button"; btn.className = "tb-btn gizmo-hier"; btn.title = "层级"; btn.innerHTML = iconHtml("hierarchy-tree"); btn.setAttribute("aria-pressed", "false");
  btn.addEventListener("click", () => ui.act(HIERARCHY_WINDOW));
  d.before.before(btn);
  /** 正在照 display 开关窗：这时窗报的「关了」不是人点的。 */
  let syncing = false;
  const act = (a: Parameters<InteractionUiInterface["list"]>[1]): void => ui.list(HIERARCHY_LIST, a);
  const cb: TreeListCallbacks = {
    tap: (row, how) => act({ kind: "tap", row, ...how }), expand: (row, open) => act({ kind: "expand", row, open }), count: (row) => act({ kind: "count", row }),
    cell: (row, cell) => act({ kind: "cell", row, cell }), rename: (row, name) => act({ kind: "rename", row, name }), drop: (row, parent, before) => act({ kind: "drop", row, parent, before }),
  };
  return {
    sync() {
      const f = tc.take();
      if (f && !f.has("lists")) return;
      const list = ui.display.lists[HIERARCHY_LIST] ?? null;
      btn.setAttribute("aria-pressed", String(list !== null));
      if (list === null) {
        if (page?.fw.isOpen() && page.cb === cb) { syncing = true; page.fw.close(); syncing = false; }
        return;
      }
      const w = windowOnce();
      w.cb = cb; w.onClosed = () => { if (!syncing && ui.display.lists[HIERARCHY_LIST]) ui.act(HIERARCHY_WINDOW); };   // 人点了窗上的 × = 交回开关这扇窗的动作
      w.fw.setTitle(list.title);
      w.tree.set({ rows: list.rows, minDragDepth: list.minDragDepth });
      if (!w.fw.isOpen()) { syncing = true; w.fw.open(btn, "start"); syncing = false; }
      w.fw.clamp();
    },
    close() {
      tc.close(); btn.remove();
      if (page && page.cb === cb) { page.cb = null; page.onClosed = null; if (page.fw.isOpen()) page.fw.close(); page.tree.set({ rows: [], minDragDepth: 0 }); }
    },
  };
}
