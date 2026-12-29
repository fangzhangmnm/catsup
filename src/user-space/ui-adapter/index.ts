// src/user-space/ui-adapter/index.ts —— 适配器：界面那一侧唯一认识「交互内核和界面之间的抽象接口」的地方（UX 表第 34 件）。
// created 2026-12-02 by Claude Fable 5.2。提案 ai-docs/20261201-ui-port-and-adapter-proposal.md 第四、五、六节。
// 对 app 壳只有一个入口 mountUiAdapter：壳把接口（ui）、页面上的几个位置（places）递进来，这里装好全部界面零件，
//   交回一排零件，壳挂到同步点上（每一帧叫每个零件的 sync()）。
// 界面那一侧三层：界面小部件（src/app/ui/ 的弹出菜单、胶囊、图标……只吃自己的输入和回调）← 适配器（这个目录）← 接口（../interaction/ui-interface.ts）。
// 适配器做的事只有两样：display 的一栏变了 → 换成对应零件的样子；零件报了一次点击、改值、拖动 → ui.act / ui.set / ui.drag。
// 可以有的：排版的记忆（这次会话左栏哪几把用过、弹出的东西摆在光标哪一边、菜单的开和关）、判一下是点还是拖。
// 不许有的：读文档、跑命令、写工作台、判断手势在不在、判断能不能做、拼提示行的话、拼右键菜单的内容。
// 守卫 test/interaction-ui-interface.test.ts：这个目录和它用到的界面小部件只 import 接口那一个类型文件、界面小部件、手感和配置表的常数、小库；
//   够不着文档、工作台、系统层、数据基座、交互内核的内部。只有 src/app/boot.ts import 这个目录。
// 左上的 ☰ 和保存钮（上岸表第 132 件，2026-12-02）：display.document → 保存钮的样子和悬停的话、☰ 点开的菜单；点了 = act(项的 id)。
// 页面上常驻、新程序还没接的钮（物件、工作台下拉）也在这里摆：灰着，悬停说「还没接」（user 2026-11-30：「全量的ui都恢复，没接的先灰调」）。
import { uiText } from "../../controller/ui-language.ts";
import { layoutLines, maxWidthOf } from "../../app/ui/line-break.ts";
import type { InteractionActionItem, InteractionUiInterface } from "../interaction/ui-interface.ts";
import { iconHtml } from "../../app/ui/icon.ts";
import { togglePopupMenu } from "../../app/ui/popup-menu.ts";
import type { AdapterPart } from "./part.ts";
import { toolbarPart } from "./toolbar.ts";
import { quickPanelPart } from "./quick-panel.ts";
import { menuKeyPart } from "./menu-key.ts";
import { modeBarPart } from "./mode-bar.ts";
import { layerPathPart } from "./layer-path.ts";
import { fadersPart } from "./faders.ts";
import { contextPopupPart, selectionPagePart } from "./context-popup.ts";
import { canvasCursorPart } from "./canvas-cursor.ts";
import { viewColumnPart } from "./view-column.ts";
import { toolConfigPart } from "./tool-config.ts";
import { lastStepEditPart } from "./last-step-edit.ts";
import { hierarchyPart } from "./hierarchy.ts";
import { objectWindowPart } from "./object-window.ts";
import { colorPanelPart } from "./color-panel.ts";
import { viewSettingsPart } from "./view-settings.ts";
import { dialogPart } from "./dialog.ts";
import { toolGuardPart } from "./tool-guard.ts";

export type { AdapterPart } from "./part.ts";

/** 页面上的位置（index.html 的骨架里现成的元素）。 */
export interface UiAdapterPlaces {
  /** 左栏放工具的那一段。 */
  readonly toolbar: HTMLElement;
  readonly undo: HTMLButtonElement;
  readonly redo: HTMLButtonElement;
  /** 提示行：一句话、下面一排键帽。 */
  readonly hint: HTMLElement;
  readonly hintKeys: HTMLElement;
  /** 右上角那一列。 */
  readonly viewColumn: HTMLElement;
  /** 画布：右键弹出的位置是画布本地坐标。 */
  readonly canvas: HTMLElement;
  /** 左上：☰、保存（上岸表第 132 件接上了）、工作台下拉（新程序还没接，灰着）。 */
  readonly menu: HTMLButtonElement;
  readonly save: HTMLButtonElement;
  /** 左上：修改锁的牌子（锁着才露；里面那颗「接着改」是门。上岸表第 134 件）。 */
  readonly lock: HTMLElement;
  readonly modeSelect: HTMLButtonElement;
  /** 右下角：工具仪表盘一条，马后炮那一格叠在它上方（UX 表第 43 件）。 */
  readonly dashboard: HTMLElement;
  /** 左上 ☰ 下面：快捷按键面板（绘制工单第 19 刀，2026-12-12；原来是屏幕上的键那一行）。 */
  readonly quickPanel: HTMLElement;
  /** 左上顶栏下面：现在在哪一层的路径（老程序的面包屑那一格，2026-12-14 接上）。 */
  readonly crumbs: HTMLElement;
  /** 画布外面那一层：推子组的卡片挂在这里（左栏右边，styles.css .fader-bank）。 */
  readonly stage: HTMLElement;
}

const NOT_YET = uiText("还没接", "Unavailable");

/** 左栏让出多高（--quick-reserve）：顶栏下面几排（路径、快捷按键面板）的总高。只在这里写（2026-12-14 起；之前只算快捷按键面板，在 quick-panel.ts）。
 *  左上这一列 = 顶栏一排 + 下面露着的几排；下面一排都没露 = 0。量的是 .hud-topstack 和它的第一排，排版的记忆，只写这一个 CSS 变量。 */
function topStackReservePart(stack: HTMLElement, topRow: HTMLElement): AdapterPart {
  const reserve = (): void => {
    const extra = stack.offsetHeight - topRow.offsetHeight;
    document.body.style.setProperty("--quick-reserve", extra > 0 ? `${extra + 16}px` : "0px");   // + 16：和以前只有快捷按键面板时一样（面板高 + 22 = 面板高 + 列里的缝 6 + 16）
  };
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(reserve) : null;
  ro?.observe(stack);
  reserve();
  return { sync() { reserve(); }, close() { ro?.disconnect(); document.body.style.removeProperty("--quick-reserve"); } };
}

function undoButtonsPart(ui: InteractionUiInterface, btn: { readonly undo: HTMLButtonElement; readonly redo: HTMLButtonElement }): AdapterPart {
  const off = new AbortController();   // 两颗钮是页面上常驻的：关的时候把监听摘掉，换一份文档再装不会叠两层（上岸表第 131 件）
  btn.undo.addEventListener("click", () => ui.act("undo"), { signal: off.signal }); btn.redo.addEventListener("click", () => ui.act("redo"), { signal: off.signal });
  const tc = ui.cursor();
  return {
    sync() {
      const f = tc.take();
      if (f && !f.has("fixed")) return;
      for (const it of ui.display.fixed) if (it.id === "undo" || it.id === "redo") btn[it.id].disabled = !!it.disabled;   // 照 id 把项摆到现成的两颗钮上
    },
    close() { tc.close(); off.abort(); },
  };
}
/** 藏起 / 叫回所有窗（\ 键；display.chrome）。 */
function chromePart(ui: InteractionUiInterface): AdapterPart {
  const tc = ui.cursor();
  return {
    sync() {
      const f = tc.take();
      if (f && !f.has("chrome")) return;
      const hidden = ui.display.chrome === "hidden";
      for (const el of document.querySelectorAll<HTMLElement>(".hud, .hud-topstack, .hud-gizmo, .hud-dash, .fader-bank")) el.style.visibility = hidden ? "hidden" : "";
    },
    close() { tc.close(); },
  };
}
/** 提示行（display.status = 交互提示文案）：这里只排版——一句话、锁、打的数、下面一排键帽。 */
/** 键帽那一排同一行两样之间的空（像素）：和 styles.css 里 .hint-keys > .line 的 gap 同一个数。 */
const HINT_GAP_PX = 10;
function hintPart(ui: InteractionUiInterface, el: HTMLElement, keysEl: HTMLElement): AdapterPart {
  const tc = ui.cursor(), off = new AbortController();
  let kept: readonly HTMLElement[] = [], refusedSeen = ui.display.refused?.n ?? 0;
  /** 键帽放不下一行时在哪里断：一个键帽和它后面那句话不拆开、只在两格之间断、几行一样长（line-break.ts）。宽 = 左下那一块的宽。 */
  const lay = (): void => { const w = maxWidthOf(keysEl.parentElement ?? keysEl); layoutLines(keysEl, kept.map((e) => ({ el: e })), w > 0 ? w : innerWidth / 2, HINT_GAP_PX); };
  addEventListener("resize", lay, { signal: off.signal });
  return {
    sync() {
      const f = tc.take();
      if (f && !f.has("status") && !f.has("refused")) return;
      // 做不了（display.refused）：这一句换成警告的样子；又来了一次（n 变大）= 闪一下（2026-12-06）
      const r = ui.display.refused;
      el.classList.toggle("refused", r !== null);
      if (r && r.n !== refusedSeen) { refusedSeen = r.n; el.classList.remove("refused-flash"); void el.offsetWidth; el.classList.add("refused-flash"); }
      const st = ui.display.status, lock = st.locks.axis ? ` · 锁 ${st.locks.axis.toUpperCase()}` : st.locks.plane ? ` · 锁 ${st.locks.plane.toUpperCase()}` : "";
      el.textContent = `${st.text}${lock}${st.typing !== null ? ` · 打的数：${st.typing}` : ""}`;
      kept = st.keys.map((k) => { const s = document.createElement("span"), b = document.createElement("kbd"); s.className = "hk"; b.textContent = k.keys; s.append(b, k.does); return s; });
      lay();
    },
    close() { tc.close(); off.abort(); },
  };
}
/** 左上的 ☰ 和保存钮（display.document）。保存钮的样子照页面样式里现成的三种：none = 没什么可存、dirty = 改过没存、synced = 存着的就是现在的样子。 */
/** ☰ 里一页最前面那一行不可点的字的 id 前缀（不交回 act）。 */
const NOTE_ROW = "\u0000note:";
const SAVE_LOOK = { blank: "none", dirty: "dirty", saved: "synced" } as const;
function documentPart(ui: InteractionUiInterface, btn: { readonly menu: HTMLButtonElement; readonly save: HTMLButtonElement; readonly lock: HTMLElement }): AdapterPart {
  const off = new AbortController(), tc = ui.cursor();
  // 修改锁的门：牌子里一颗钮，点了 = act(门那一项的 id)。蹭到锁（lockFlash 变大）= 牌子闪一下。
  const door = document.createElement("button");
  door.type = "button"; door.className = "lock-door";
  door.addEventListener("click", () => { const d = ui.display.document.door; if (d) ui.act(d.id); }, { signal: off.signal });
  btn.lock.append(door);
  let flashSeen = ui.display.document.lockFlash;
  btn.menu.disabled = false; btn.save.disabled = false; btn.menu.title = uiText("菜单", "Menu");
  btn.save.addEventListener("click", () => ui.act(ui.display.document.save.id), { signal: off.signal });
  btn.menu.addEventListener("click", () => togglePopupMenu<string>({
    anchor: btn.menu,
    tabs: ui.display.document.menuTabs.map((t) => ({ id: t.id, label: t.label, ...(t.icon ? { icon: t.icon } : {}) })), tabKey: "main",
    // 一页的第一项前面的小标题，弹出菜单在分页时不画（页签就是标题）：换成一行不可点的字放在这一页最前面（文件页 = 文档的名字）。
    // 行尾只放快捷键；这一项做什么、为什么灰着都在悬停提示里（2026-12-10，照 WeebPaint、写歌）。小标题是空字 = 前面一条线。
    items: () => { const headed = new Set<string>(); const tipOf = (x: InteractionActionItem): string | undefined => x.disabled ? `${x.tip ? `${x.tip}：` : ""}${x.disabled}` : x.tip;
      const one = (x: InteractionActionItem) => { const tip = tipOf(x); return { id: x.id, label: x.label, ...(x.icon ? { icon: x.icon } : {}), ...(x.disabled ? { disabled: true } : {}), ...(x.hint ? { hint: x.hint } : {}), ...(tip ? { tip } : {}) }; };
      return ui.display.document.menu.flatMap((x) => {
      const tab = x.tab ?? "", first = !headed.has(tab); headed.add(tab);
      const row = { ...one(x), tab, ...(x.children ? { children: x.children.map(one) } : {}), ...(x.sectionBefore === "" ? { separatorBefore: true } : x.sectionBefore && !first ? { sectionBefore: x.sectionBefore } : {}) };
      return x.sectionBefore && first ? [{ id: `${NOTE_ROW}${tab}`, label: x.sectionBefore, tab, note: true }, row] : [row];
    }); },
    onPick: (id) => { if (!id.startsWith(NOTE_ROW)) ui.act(id); },
  }), { signal: off.signal });
  return {
    sync() {
      const f = tc.take();
      if (f && !f.has("document")) return;
      const d = ui.display.document;
      btn.save.dataset.state = SAVE_LOOK[d.state];
      btn.save.title = `${d.save.label}${d.save.hint ? `（${d.save.hint}）` : ""}`;
      btn.lock.hidden = d.door === null;
      if (d.door) { door.textContent = d.door.label; door.title = d.door.hint ?? ""; }
      if (d.lockFlash > flashSeen && d.door) { btn.lock.classList.remove("flash"); void btn.lock.offsetWidth; btn.lock.classList.add("flash"); }
      flashSeen = d.lockFlash;
    },
    close() { tc.close(); off.abort(); door.remove(); btn.lock.hidden = true; btn.lock.classList.remove("flash"); },
  };
}
/** 老页面上常驻、新程序还没接的钮摆回原位（左上的工作台下拉 2026-12-12 接上了 = mode-bar.ts；层级 2026-12-06 接上了 = hierarchy.ts，物件 2026-12-07 接上了 = object-window.ts），灰着。画布小窗钮老的只在有画时才露，不摆。版本号先藏着（引 src/version.ts 要先问 user，2026-11-30）。 */
function notYetPart(p: UiAdapterPlaces): AdapterPart {
  for (const el of document.querySelectorAll(".hud-build")) el.setAttribute("hidden", "");
  return { sync() {}, close() {} };
}

/** 装好全部界面零件。交回的一排零件由壳挂到同步点上。
 *  每个零件的 close() 把它装的监听和添的元素收干净：关掉一份文档、照另一份再装一遍，页面上不留上一份的东西（上岸表第 131 件）。 */
export function mountUiAdapter(d: { readonly ui: InteractionUiInterface; readonly places: UiAdapterPlaces; /** 屏幕上的修饰键锁住、放开（☰ 下面的 Shift 钮，切换；壳接到输入模块）。不给 = 钮不露。 */ readonly latchKey?: (key: "shift", on: boolean) => void;
  /** 顶栏的右键钮点了一下（交成右键音位；壳接到输入模块）。不给 = 钮不露。 */ readonly tapKey?: (key: "menu") => void }): readonly AdapterPart[] {
  const { ui, places: p } = d;
  return [
    hierarchyPart({ ui, before: p.modeSelect }),   // 排在「还没接的钮」前面装：左上那一排的先后 = 层级、物件、工作台下拉
    objectWindowPart({ ui, before: p.modeSelect, beside: p.viewColumn }),   // 物件设置窗口（UX 表第 58 件，2026-12-07）
    notYetPart(p),
    documentPart(ui, { menu: p.menu, save: p.save, lock: p.lock }),
    toolbarPart(ui, p.toolbar),
    modeBarPart(ui, p.modeSelect),   // 顶栏的模式下拉（绘制工单第 22 刀）
    menuKeyPart(p.modeSelect, d.tapKey),   // 右键钮：顶栏「层级 · 物体 · 模式」后面（绘制工单第 19、22 刀；第 33 刀 paint target 那一格拿掉了）
    layerPathPart(ui, p.crumbs),   // 顶栏下面那一行路径（2026-12-14）
    quickPanelPart(ui, p.quickPanel, d.latchKey),
    topStackReservePart(p.crumbs.parentElement!, p.modeSelect.parentElement!),   // 放在路径和快捷按键面板后面：它们先画好，再量   // ☰ 下面的快捷按键面板（快捷选项 + 没有键盘时的 Shift 钮）
    fadersPart(ui, p.stage),   // 推子组：左栏右边
    undoButtonsPart(ui, { undo: p.undo, redo: p.redo }),
    contextPopupPart({ ui, canvas: p.canvas }),
    selectionPagePart({ ui, canvas: p.canvas }),
    canvasCursorPart({ ui, canvas: p.canvas }),
    hintPart(ui, p.hint, p.hintKeys),
    chromePart(ui),
    viewColumnPart({ ui, root: p.viewColumn }),
    viewSettingsPart({ ui, beside: p.viewColumn }),   // 视图设置那扇窗（画风工单第 3 刀，2026-12-10）
    colorPanelPart({ ui, beside: p.viewColumn }),   // 取色面板（绘制工单第 24 刀，2026-12-12）
    dialogPart({ ui, beside: p.viewColumn }),   // 弹窗（绘制工单第 20 刀，2026-12-12）
    toolGuardPart(ui, p.stage),   // 工具护栏：画布上面居中的横幅（绘制工单第 21 刀，2026-12-12）
    toolConfigPart(ui, p.dashboard),
    lastStepEditPart(ui, p.dashboard),
  ];
}
