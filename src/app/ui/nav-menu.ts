// src/app/ui/nav-menu.ts —— 多级菜单：永远只有一个窗，像文件夹一样上面有一条路径。
// created 2026-12-03 by Claude Fable 5.2（UX 表第 89 件；user 12-03：「右键和工具栏支持多级菜单，但是永远只有一个窗口，而是像文件夹一样上面有路径」）。
// 对外三样：
//   · mountNavMenu：把一份多级菜单画进一个宿主里（右键弹出用：窗钉在哪、什么时候关归调用的人）。
//   · toggleNavMenuPopup / closeNavMenuPopup：贴着一个钮弹出一份多级菜单（左栏的「…」、小三角、仪表盘上只露图标的下拉用）。窗 = ./anchored-window.ts（钉在一个矩形上的窗），
//     点外面关、Esc 关、整页同时只开一个都在这里。
// 一层 = 几栏图标格子（./icon-grid.ts 的画法），或者几行文字。点了带下一层的一格 / 一行 = 同一个窗里换成下一层，上面的路径多一段；点路径上的一段 = 回到那一层。
//   不再往旁边弹第二块（以前：格子旁边再出一块、文字菜单旁边再弹一层）。层数不限。
// 这个模块不认识工具、命令、选区：项的意思和点了做什么归调用的人。
import { iconHtml } from "./icon.ts";
import { renderIconBands, type IconGridBand, type IconGridCell } from "./icon-grid.ts";
import type { PopupMenuItem } from "./popup-menu.ts";
import { AnchoredWindow } from "./anchored-window.ts";
import type { AnchorRule } from "./anchored-placement.ts";
import { inputGate } from "../../user-space/input-abstraction/index.ts";
import { registerOpenMenu } from "./open-menus.ts";

/** 一层：标题（路径上那一段的字；最外面那一层可以空着）+ 几栏格子或者几行文字。 */
export interface NavLevel { readonly title: string; readonly bands?: readonly IconGridBand[]; readonly rows?: readonly PopupMenuItem<string>[] }
export interface NavMenuHandle { readonly el: HTMLElement; dispose(): void }
/** 路径上最外面那一层没有标题时写的字。 */
const ROOT_CRUMB = "全部";

export function mountNavMenu(host: HTMLElement, spec: { readonly root: NavLevel; onPick(id: string): void }): NavMenuHandle {
  const el = document.createElement("div");
  el.className = "nav-menu";
  host.appendChild(el);
  const stack: NavLevel[] = [spec.root];
  const push = (l: NavLevel): void => { stack.push(l); render(); };
  const cell = (c: IconGridCell): void => {
    if (c.grid) { push({ title: c.label, bands: [{ title: "", cells: c.grid }] }); return; }
    if (c.children) { push({ title: c.label, rows: c.children }); return; }
    spec.onPick(c.id);
  };
  const render = (): void => {
    el.replaceChildren();
    if (stack.length > 1) {   // 路径：一段一段，点前面的一段 = 回到那一层；最后一段 = 现在这一层
      const path = document.createElement("div");
      path.className = "nav-path";
      stack.forEach((l, i) => {
        if (i > 0) { const sep = document.createElement("span"); sep.className = "nav-path-sep"; sep.textContent = "›"; path.appendChild(sep); }
        const b = document.createElement("button");
        b.type = "button"; b.className = "nav-crumb" + (i === stack.length - 1 ? " is-here" : "");
        b.textContent = l.title || ROOT_CRUMB;
        if (i < stack.length - 1) b.addEventListener("click", () => { stack.length = i + 1; render(); }); else b.disabled = true;
        path.appendChild(b);
      });
      el.appendChild(path);
    }
    const now = stack[stack.length - 1];
    if (now.bands) renderIconBands(el, now.bands, cell);
    if (now.rows) {
      const list = document.createElement("div");
      list.className = "nav-rows";
      el.appendChild(list);
      for (const r of now.rows) {
        if (r.sectionBefore) { const t = document.createElement("div"); t.className = "menu-section-label"; t.textContent = r.sectionBefore; list.appendChild(t); }
        else if (r.separatorBefore) { const sep = document.createElement("div"); sep.className = "menu-sep"; list.appendChild(sep); }
        const b = document.createElement("button");
        b.type = "button"; b.className = "menu-item"; b.disabled = !!r.disabled;
        const kids = r.children;
        b.innerHTML = `${r.icon ? iconHtml(r.icon) : ""}<span class="nav-row-label"></span>${kids ? '<span class="nav-row-more">›</span>' : r.hint ? '<span class="menu-hint"></span>' : ""}`;
        b.querySelector(".nav-row-label")!.textContent = r.label;
        const hint = b.querySelector(".menu-hint"); if (hint) hint.textContent = r.hint ?? "";
        b.addEventListener("click", () => { if (kids) push({ title: r.label, rows: kids }); else spec.onPick(r.id); });
        list.appendChild(b);
      }
    }
  };
  render();
  return { el, dispose: () => el.remove() };
}

// ---------- 贴着一个钮弹出 ----------
/** 在钮的旁边（左栏用）：右边、顶和钮对齐，放不下摆左边。在钮的上面（右下角的工具仪表盘用）：上面、右边和钮对齐，放不下摆下面。 */
const BESIDE: readonly AnchorRule[] = [{ side: "right", align: "start" }, { side: "left", align: "start" }];
const ABOVE: readonly AnchorRule[] = [{ side: "above", align: "end" }, { side: "below", align: "end" }];
/** 在钮的下面（顶栏的钮）：下面、左边和钮对齐，放不下摆上面。 */
const BELOW: readonly AnchorRule[] = [{ side: "below", align: "start" }, { side: "above", align: "start" }];
let _pop: { readonly anchor: HTMLElement; close(): void } | null = null;
// 输入闸的名册（和弹出菜单同一种面）：开着 = 键盘归它，Esc = 收起。
inputGate.face({ kind: "menu", label: "多级菜单", rank: 300, root: ".nav-menu-pop", up: () => !!_pop, esc: () => { _pop?.close(); return true; } });

export function closeNavMenuPopup(): void { _pop?.close(); }
/**
 * 贴着一个钮弹出一份多级菜单（最外面一层 = 几栏格子）。整页同时只开一个；同一个钮再点一次 = 收起。
 * 点了一格（没有下一层的）= onPick(那一格的 id)，然后收起；按在外面 = 收起（按在画布上的那一下只收它，不往下走）；Esc = 收起。
 */
export function toggleNavMenuPopup(opts: { readonly anchor: HTMLElement; readonly bands: readonly IconGridBand[]; /** 第一层还有几行文字（排在格子下面；顶栏的模式下拉、paint target 用，2026-12-12）。 */ readonly rows?: readonly PopupMenuItem<string>[]; onPick(id: string): void;
  /** above = 摆在钮的上面；below = 摆在钮的下面（顶栏的钮）；不给 = 摆在钮的旁边。 */ readonly place?: "above" | "below" }): void {
  const same = _pop?.anchor === opts.anchor;
  _pop?.close();
  if (same) return;
  const win = new AnchoredWindow(opts.anchor, opts.place === "above" ? ABOVE : opts.place === "below" ? BELOW : BESIDE, "nav-menu-pop");
  let open = true;
  let unlist = (): void => {};   // 按在外面关归交互内核（输入模块施工单第 17 刀）：摆好了才登记地盘（这个窗、打开它的钮），见下面
  const close = (): void => {
    if (!open) return;
    open = false;
    unlist();
    if (_pop === me) _pop = null;
    win.dispose(); opts.anchor.classList.remove("is-open");
  };
  const me = { anchor: opts.anchor, close };
  try { mountNavMenu(win.el, { root: { title: "", bands: opts.bands, ...(opts.rows ? { rows: opts.rows } : {}) }, onPick: (id) => { close(); opts.onPick(id); } }); } catch (e) { win.dispose(); throw e; }
  win.place();
  opts.anchor.classList.add("is-open");
  unlist = registerOpenMenu({ contains: (path) => path.includes(win.el) || path.includes(opts.anchor), close: () => close() });
  _pop = me;
}
