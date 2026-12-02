// src/interface/interaction/kernel.ts —— 交互内核对界面零件留的那一个口的实现（UX 表第 33 件）。
// created 2026-12-01 by Claude Fable 5.2。接口 = ./ui-interface.ts（交互内核和界面之间的抽象接口；形状 user 12-01 同意）。
// 界面零件只拿到 kernel.ui 这五个成员：
//   · display：界面要显示的状态。由底座的状态（工具、手势、提示、右键弹出）、工作台的 AppState（模式）、文档能不能撤销算出来。
//     右上角那一栏（viewNavigation）= 视图方块（壳递进来的相机这一刻的朝向）和两个拖柄；工作台的视图那张表变了才重算。
//     算的时机 = 有人读 display 或者取账的时候（同底座的手柄那一栏）：三本账里有变的才重算，逐栏比过、变了的记进每个取账的人的账里。
//   · cursor()：开一本账。
//   · set(配置组, 键, 值)：改一个用户配置字段（配置组 = 工作台配置里登记的，config-groups.ts）。先问底座收不收成空心（手势中、手势那把工具读这个键）；
//     不收 = 常驻，这里写工作台的配置（UX 表第 35 件：只有交互内核写配置；底座只在画布上点手柄时写手柄那一组）。
//   · act(id)：点了一个交互操作项。三种 id：
//       tool:<工具>           拿起一把工具（常驻）
//       popup:<n>:<项>        弹出的东西里的一项（要跑的调用留在这里，照 id 找；n 对不上 = 那一份已经作废，不做）
//       别的                   动作的名字，和键表认出的动作进同一个门（actions.ts）
//   · drag(id, dx, dy)：拖了一个可以拖动的控件，这一下挪了多少（不是命令，不进动作的门）。view.orbit = 环绕、view.pan = 平移、view.zoom = 上下拖缩放；手势里照旧能拖。
// 藏在后面的规矩：
//   · 提示行只有这里一个说话的：status.text = 这里刚说的那一句，底座又说话了（提示、锁、打数、手势起止变了）就让位给底座的提示。
//   · 「借着哪把」明写在项的 state 和 lent 里；撤销钮灰不灰 = fixed 里那两项的 disabled。
//   · 右键弹出：底座问工具交的那一份（项带着函数）留在这里，交出去的项只有数据。点菜单里的一项 = 这一份作废；点上面一排钮里的一项 = 留着（扩一圈可以连按）。
//   · 「手上的工具」只有这里写（工作台 AppState 的 tool 键 + 底座的 setTool）。
// 输入那一侧（键盘）现在还在 app 壳里分派：壳查过键表之后叫 keyAction，和 act 进同一个门。指针、手势里的键照旧直接进底座（输入的口是另一件）。
// 画面上的标记（吸附点、引导线、预选、手柄、框选的框）不经这个口：壳照旧读底座的状态交给画风（画面的口是另一件）。
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { openSnapCache } from "../../systems/snap/cache.ts";
import type { ToolBase } from "../tools/base.ts";
import type { PointerSample, SelectionWindowItem } from "../tools/tool.ts";
import type { Workbench } from "../workbench/index.ts";
import { MODE, TOOL } from "../workbench/keys.ts";
import { SNAP_GROUP, SNAP_LOCK } from "../workbench/config-groups.ts";
import { RAIL_FIXED, RAIL_FIXED_FOLD, RAIL_GROUPED, RAIL_LABELS } from "../../controller/placement.ts";
import { toolFace } from "../../controller/tool-faces.ts";
import type { ModeId, Tool as ToolId } from "../../controller/ids.ts";
import type { OptionValue } from "../../controller/tool-config.ts";
import type { Resolved } from "../../controller/keymap.ts";
import type { OrbitCamera, Viewport } from "../../view/camera.ts";
import { pow } from "../../utilities/exact-math/index.ts";
import { openActions, type InteractionDoc, type MenuRow } from "./actions.ts";
import { POPUP_DISMISS, type InteractionActionItem, type InteractionDisplay, type InteractionDisplayColumn, type InteractionPopup, type InteractionUiInterface, type RailGroup } from "./ui-interface.ts";

export interface InteractionKernel {
  /** 交互内核和界面之间的抽象接口：界面零件只拿这一样。 */
  readonly ui: InteractionUiInterface;
  /** 输入那一侧：键表认出的动作。交回 false = 这里不接，键交给底座（锁轴、打数、回车、Esc）。 */
  keyAction(r: Resolved): boolean;
  close(): void;
}
export interface InteractionKernelDeps {
  readonly doc: InteractionDoc;
  readonly scene: Guid;
  readonly base: ToolBase;
  readonly wb: Workbench;
  readonly snap: ReturnType<typeof openSnapCache>;
  /** 底座里登记了的工具。 */
  readonly registered: ReadonlySet<string>;
  readonly camAct: (f: (c: OrbitCamera) => void) => void;
  /** 现在的相机（只读；壳从工作台的视图照出来的那一份）。 */
  readonly camera: () => OrbitCamera;
  readonly vp: Viewport;
  /** 光标最后的位置；还没进过画布 = null。 */
  readonly cursorAt: () => PointerSample | null;
  /** 手势里照光标最后的位置补一帧。 */
  readonly refresh: () => void;
}

const COLUMNS: readonly InteractionDisplayColumn[] = ["rail", "lent", "fixed", "popup", "status", "chrome", "viewNavigation"];
/** 缩放拖柄：上下拖一个 CSS 像素，视野乘多少（老的 src/app/view-gizmo.ts 原样）。 */
const ZOOM_PER_PX = 1.01;
/** 右上角的两个拖柄（可以拖动的控件）。 */
const VIEW_HANDLES = [
  { id: "view.pan", label: "平移（按住拖）", icon: "hand" },
  { id: "view.zoom", label: "缩放：点一下 = 有选区缩放到选区、没有就缩放到全部；按住上下拖 = 缩放", icon: "zoom", tap: "view.zoomTap" },
] as const;
/** 工具交的项灰着但没说为什么时写的那一句。 */
const DISABLED_NO_REASON = "现在用不了";

export function openInteractionKernel(deps: InteractionKernelDeps): InteractionKernel {
  const { doc, scene, base, wb, registered } = deps;
  let open = true;
  const bc = base.cursor(), ac = wb.appState.cursor(), vc = wb.view.cursor(), dc = doc.subscribeChanges({ json: true, tables: true });
  bc.take(); ac.take(); vc.take(); dc.take();
  /** 这里刚说的那一句；底座又说话了 = null。 */
  let note: string | null = null;
  let chromeHidden = false;
  /** 弹出的东西：交出去的那一份 + 留在这里的每一项点了做什么（true = 做完这一份作废）。 */
  let popup: { shown: InteractionPopup; run: Map<string, { go(): void; closes: boolean }>; fromBase: number | null } | null = null;
  let popupN = 0;
  let stale = true;
  const cursors = new Set<{ changed: Set<InteractionDisplayColumn> | null }>();

  const say = (text: string): void => { bc.take(); note = text; stale = true; };   // 先把底座到这一刻为止的变动取掉：之后底座再变才让位
  const modeNow = (): ModeId => wb.appState.get(MODE, scene) as ModeId;
  const labelOf = (mode: ModeId, t: string): string => RAIL_LABELS[mode]?.[t as ToolId] ?? toolFace(t).label;
  const pickTool = (t: string): void => {
    if (!registered.has(t)) { say(`${labelOf(modeNow(), t)}：还没做`); return; }
    wb.appState.set(TOOL, t, scene);
    if (t !== base.state.tool) base.setTool(t);
    stale = true;
  };

  // ---------- 弹出的东西 ----------
  const setPopup = (p: typeof popup): void => { popup = p; stale = true; };
  /** 键叫出来的小菜单：弹在光标最后的位置，没有 = 画布中间。 */
  const menu = (rows: readonly MenuRow[]): void => {
    const n = ++popupN, at = deps.cursorAt(), run = new Map<string, { go(): void; closes: boolean }>();
    const items = rows.map((r): InteractionActionItem => {
      const id = `popup:${n}:${r.id}`;
      run.set(id, { go: r.run, closes: true });
      return { id, label: r.label, ...(r.hint ? { hint: r.hint } : {}), ...(r.disabled ? { disabled: r.disabled } : {}), ...(r.sectionBefore ? { sectionBefore: r.sectionBefore } : {}) };
    });
    setPopup({ shown: { n, x: at ? at.x : deps.vp.w / 2, y: at ? at.y : deps.vp.h / 2, where: "menu", capsule: [], more: [], menu: items }, run, fromBase: null });
  };
  const actions = openActions({ doc, scene, base, wb, snap: deps.snap, registered, camAct: deps.camAct, vp: deps.vp, cursorAt: deps.cursorAt, refresh: deps.refresh,
    say, pickTool, menu, chromeHidden: () => chromeHidden, setChrome: (h) => { chromeHidden = h; stale = true; } });
  /** 底座的右键弹出（工具交的，项带着函数）→ 交出去的只有数据；函数留在 run 里。 */
  const popupFromBase = (): void => {
    const w = base.state.selectionWindow;
    if (!w) { if (popup?.fromBase !== null) setPopup(null); return; }
    if (popup?.fromBase === w.n) return;
    const n = ++popupN, run = new Map<string, { go(): void; closes: boolean }>();
    const conv = (it: SelectionWindowItem, closes: boolean): InteractionActionItem => {
      const id = `popup:${n}:${it.id}`;
      // action = 动作的名字（全选这几样），进同一个门；不然跑它的调用（点的那一刻才算：选区可能已经被前一下改过）
      if (!it.children) run.set(id, { closes, go: () => { if (it.action) { runAction(it.action, it.label); return; } let calls; try { calls = it.calls ? it.calls() : []; } catch (err) { say(`${it.label}：做不成`); console.warn(`popup item ${it.id} refused:`, err); return; } actions.step(calls, it.label); } });
      return { id, label: it.label, ...(it.icon ? { icon: it.icon } : {}), ...(it.hint ? { hint: it.hint } : {}), ...(it.disabled ? { disabled: DISABLED_NO_REASON } : {}),
        ...(it.pin ? { pin: it.pin } : {}), ...(it.foldPriority !== undefined ? { foldPriority: it.foldPriority } : {}), ...(it.children ? { children: it.children.map((c) => conv(c, closes)) } : {}) };
    };
    setPopup({ shown: { n, x: w.x, y: w.y, where: w.where, capsule: w.capsule.map((i) => conv(i, false)), more: w.more.map((i) => conv(i, false)), menu: w.menu.map((i) => conv(i, true)) }, run, fromBase: w.n });
  };

  // ---------- 同一个门 ----------
  function runAction(action: string, label: string): boolean {
    const done = actions.run(action, label);
    if (done) stale = true;
    return done;
  }

  // ---------- 界面要显示的状态 ----------
  const toolItem = (mode: ModeId, t: string, held: string, lent: string | null): InteractionActionItem => ({
    id: `tool:${t}`, label: labelOf(mode, t), icon: toolFace(t).icon,
    ...(t === held ? { state: "held" as const } : t === lent ? { state: "lent" as const } : {}),
    ...(registered.has(t) ? {} : { disabled: "还没做" }),
  });
  const viewNavigation = (): InteractionDisplay["viewNavigation"] => {
    const c = deps.camera(), r = c.right(), u = c.up(), f = c.forward();
    return { cube: { drag: { id: "view.orbit", label: "视图方向" }, axisTap: "view.axis:", emptyDoubleTap: "view.toggleProjection",
      right: [r.x, r.y, r.z], up: [u.x, u.y, u.z], forward: [f.x, f.y, f.z], projection: c.projection, fovY: c.fovY }, handles: VIEW_HANDLES };
  };
  const compute = (): InteractionDisplay => {
    const st = base.state, mode = modeNow(), lent = st.gesture && st.gesture.tool !== st.tool ? st.gesture.tool : null;
    const items = (ts: readonly string[]) => ts.map((t) => toolItem(mode, t, st.tool, lent));
    const grouped = RAIL_GROUPED[mode];
    // 没分组的工作台：定死的一列 + 下面的折叠组，全部平铺成一组
    const fold = (RAIL_FIXED_FOLD[mode] ?? []).flatMap((f) => f.pool);
    const rail: RailGroup[] = grouped
      ? grouped.map((g) => ({ id: g.id, pinned: items(g.pinned), pool: items(g.pool), budget: g.budget, fill: !!g.fill }))
      : [{ id: "fixed", pinned: items(RAIL_FIXED[mode] ?? []), pool: items(fold), budget: fold.length, fill: true }];
    return {
      rail,
      lent: lent ? toolItem(mode, lent, st.tool, lent) : null,
      fixed: [
        { id: "undo", label: "撤销", ...(doc.canUndo() ? {} : { disabled: "没有可撤销的" }) },
        { id: "redo", label: "重做", ...(doc.canRedo() ? {} : { disabled: "没有可重做的" }) },
      ],
      popup: popup ? popup.shown : null,
      status: { text: note ?? st.hint, keys: st.keys.map((k) => ({ keys: k.keys, does: k.does })), locks: st.locks, typing: st.typing },
      chrome: chromeHidden ? "hidden" : "shown",
      viewNavigation: viewNavigation(),
    };
  };
  let display: InteractionDisplay = Object.freeze(compute());
  stale = false;
  const pull = (): void => {
    if (!open) return;
    const f = bc.take(), w = ac.take(), v = vc.take(), d = dc.take();
    if (f && (f.has("hint") || f.has("locks") || f.has("typing") || f.has("gesture"))) note = null;   // 底座又说话了 = 这里那句让位
    if (f?.has("selectionWindow")) popupFromBase();
    if (f && (f.has("gesture") || f.has("tool")) && popup && popup.fromBase === null) setPopup(null);   // 起了手势、换了工具 = 键叫出来的小菜单作废（右键弹出的那一份底座自己清）
    if (!stale && !(f && f.size) && !w && !v && d === null) return;
    stale = false;
    const next = compute();
    for (const c of COLUMNS) if (JSON.stringify(next[c]) !== JSON.stringify(display[c])) for (const k of cursors) k.changed?.add(c);
    display = Object.freeze(next);
  };

  const ui: InteractionUiInterface = {
    get display() { pull(); return display; },
    cursor() {
      const c = { changed: null as Set<InteractionDisplayColumn> | null };
      cursors.add(c);
      return {
        take() { pull(); if (c.changed === null) { c.changed = new Set(); return null; } const out = c.changed; c.changed = new Set(); return out; },
        close() { cursors.delete(c); },
      };
    },
    set(group, key, value: OptionValue) {
      if (!open) throw new Error("InteractionKernel: closed");
      if (group === SNAP_GROUP && key === SNAP_LOCK) { if (typeof value !== "boolean") throw new Error("set: snap.lock is a boolean"); if (!base.setSnap(value)) wb.config.set(group, key, value); }
      else if (!base.setOption(group, key, value)) wb.config.set(group, key, value);   // 不合法 = 配置不收，什么都不变
      stale = true;
    },
    act(id) {
      if (!open) throw new Error("InteractionKernel: closed");
      pull();
      if (id === POPUP_DISMISS) { if (popup) setPopup(null); return; }
      if (id.startsWith("popup:")) {
        const it = popup?.run.get(id);
        if (!it) return;   // 那一份已经作废，或者点的是点开一组的那一行
        if (it.closes) setPopup(null);
        it.go(); stale = true; return;
      }
      if (id.startsWith("tool:")) { pickTool(id.slice(5)); return; }
      if (!runAction(id, id)) say(`「${id}」：现在做不了`);
    },
    drag(id, dxPx, dyPx) {
      if (!open) throw new Error("InteractionKernel: closed");
      if (id === "view.orbit") deps.camAct((c) => c.orbit(dxPx, dyPx));
      else if (id === "view.pan") deps.camAct((c) => c.pan(dxPx, dyPx, deps.vp));
      else if (id === "view.zoom") deps.camAct((c) => c.zoomBy(pow(ZOOM_PER_PX, dyPx)));
      else throw new Error(`drag: no drag control "${id}"`);
    },
  };
  return {
    ui,
    keyAction(r) {
      if (!open) throw new Error("InteractionKernel: closed");
      pull();
      // 键叫出来的小菜单开着：Esc 只关它；别的键这里不接
      if (popup && popup.fromBase === null) { if (r.action === "escape") { setPopup(null); return true; } return false; }
      return runAction(r.action, r.label);
    },
    close() { if (!open) return; open = false; bc.close(); ac.close(); vc.close(); dc.close(); cursors.clear(); },
  };
}
