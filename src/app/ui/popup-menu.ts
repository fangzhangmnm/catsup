// popup-menu.ts —— 弹出菜单最小替身：挂 body、锚定、外点关/Escape 关/栈式互斥。
// 签名照抄 WeebPaint src/ui/popup-menu.ts 的消费者面（items 函数现算 / onPick 返回 "keep" 不关 / toggle）；
// 实现是 CatsUp 自己的 80 行——等 @internal/ui 包立户后整文件删掉换 import（2026-09-06 与 WeebPaint agent 约定）。
// created 2026-09-06 by Claude Fable 5.1

import { iconHtml } from "./icon.ts";
import { type ChoiceLayerHandle, choiceLayerOn, choiceLayerOpen, closeChoiceLayer, openSingleSelect, openSubmenu } from "./choice-layer.ts";
import { dismissPress, inputGate } from "../input-dom.ts";

export interface PopupMenuItem<Id extends string = string> {
  id: Id;
  label: string;
  icon?: string;
  hint?: string;          // 右侧灰字（快捷键等）
  /** 悬停提示（这一项做什么、为什么灰着；2026-12-10：说明不再写在行尾，照 WeebPaint、写歌）。 */
  tip?: string;
  checked?: boolean;      // 勾选态（右侧 ✓）
  disabled?: boolean;
  separatorBefore?: boolean;
  /** 分区小标题（票 2，WeebPaint 范式「人话小标题分区」，不是子菜单）：渲染在本项之前。 */
  sectionBefore?: string;
  /** 属于哪个 tab（opts.tabs 给了才看；A30）。 */
  tab?: string;
  /** 下拉行（user 2026-10-25「线稿粗细，单位都做成下拉框，整个汉堡目录排查一下，能下拉框的就做，以及也许可以做成那种可以滚动可以点开的下拉框」）：
   *  一行 = label + 当前值 ▾；点开 = 旁边一层可滚动的单选（choice-layer.ts），选了 = onPick(那一项的 id)，层关、本菜单留着并刷新。 */
  choices?: { id: Id; label: string; hint?: string; checked?: boolean }[];
  /** 行尾的当前值 ▾（下拉行）：给了 choices 时缺省 = 勾着那项的 label；只给 value 不给 choices = 点了照常 onPick(id)，层由消费者自己开（下拉多选）。 */
  value?: string;
  /** 纯文字说明（不可点；label = 正文；B43「新手提醒」）。 */
  note?: boolean;
  /** 只读的一行数据（不可点；属性地基轮 3½「元素」页）：左边 label（code 给了就在后面跟一个小灰字原名），右边 cells 一格一格靠右对齐。 */
  readout?: { readonly code?: string | null; readonly cells: readonly string[] };
  /** 子菜单（2026-10-27 Opus；user「新建能不能收到一个子菜单里面…需要把菜单的深模块做成支持子菜单的，还要防止跑到屏幕外面」）：
   *  这一行 = label + ›；点 / 鼠标悬停 = 旁边开一层（choice-layer.ts openSubmenu：先往右、放不下往左、太高自己滚）；点里面一项 = onPick(那一项的 id)，
   *  整个菜单关（返回 "keep" = 留着并刷新）。只一层：子项的 children 不看。 */
  children?: PopupMenuItem<Id>[];
  /** 一行并排几个小控件、不带行标签（2026-10-30 Opus；user「试用这里ui谜语人了……放在尺度参考同一行……label也去掉，就是两个下拉框」「新手提醒……也想办法塞到那个row里面」）：
   *  每个子项照它自己的种类画成紧凑的一颗——有 choices / value = 只露当前值 ▾ 的下拉（label 只当无障碍名）；否则 = 一颗小钮（label + hint）。点了和整行的同类一样。 */
  inline?: PopupMenuItem<Id>[];
}
/** 弹层顶部的 tab（A30，user 2026-10-24「汉堡菜单应该tab制度，和weebpaint一样」）：图标 + 字一排；只显示当前 tab 的项。 */
export interface PopupMenuTab { id: string; label: string; icon?: string }
export interface PopupMenuOpts<Id extends string = string> {
  anchor: HTMLElement;
  items: () => PopupMenuItem<Id>[];
  onPick: (id: Id) => void | "keep";
  align?: "start" | "end";
  /** 弹在锚的哪边：缺省 = 下面（放不下摆上面）；"right" = 贴在锚的右边、顶和锚对齐（右边放不下摆左边，上下夹回屏幕里）。左栏的「…」用它，不挡住下面的格子（user 2026-11-30「…的菜单应该弹在右边而不是挡住下面的」）。 */
  side?: "below" | "right";
  tabs?: readonly PopupMenuTab[];
  /** 记住上次停在哪个 tab（同一个 key 共用；宿主接了 configureTabMemory 就由宿主记，CatsUp = 跟文件）。 */
  tabKey?: string;
  /** 这次打开直接停在这个 tab（别处的「XX 设置…」跳进来用；也记进 tabKey）。 */
  tab?: string;
  /** 这个菜单关掉了（任何原因：选了 / 外点 / Esc / 被别的菜单顶掉 / toggle）——调一次。参考窗库靠它清自己的菜单句柄和「再点一次删掉」（2026-10-25）。 */
  onClose?: () => void;
  /** 按键弹出来的菜单（client 坐标，一般 = 光标）：第一项正好落在这一点下面（点一下就是它）、焦点放在第一项上（回车 = 第一项，按钮本来的回车；Esc / 点外面照旧）。
   *  以后按键弹出来的菜单都用它（统筹 11-13，第一例 = 动作外按 X 的「删除 / 溶解」）。屏幕边上放不下 = 照常夹回屏幕里，第一项就不一定压在光标下了。 */
  at?: { x: number; y: number };
}
const _lastTab = new Map<string, string>();
/** tab 记忆交给宿主（user 2026-10-25「两个汉堡能记住选的是哪个tab吗」「不是应该跟文件吗」）：CatsUp 接 Session = 跟着文件走（WeebPaint desk.menuTab 同款）；
 *  接了就只问宿主（换文件 = 换一套记忆，本模块不另留缓存）；没接 = 只记本次会话。 */
export interface TabMemory { get(key: string): string | null; set(key: string, tab: string): void }
let _tabStore: TabMemory | null = null;
export function configureTabMemory(s: TabMemory | null): void { _tabStore = s; }
const recallTab = (key: string): string | undefined => (_tabStore ? _tabStore.get(key) : _lastTab.get(key)) ?? undefined;
const rememberTab = (key: string, tab: string): void => { if (_tabStore) _tabStore.set(key, tab); else _lastTab.set(key, tab); };
export interface PopupMenuHandle {
  readonly el: HTMLElement;
  close(): void;
  refresh(): void;
  isOpen(): boolean;
}

let _open: PopupMenuHandle | null = null;
let _openAnchor: HTMLElement | null = null;

export function closePopupMenu(): void { _open?.close(); }
/** 开着 = 记着的那个菜单自己说开着、而且它的元素还在页面上（被别处删了 = 当它关了：闸不能因为一块不在了的菜单吞键盘；2026-11-11 名册审计，v0.19.50）。 */
export function isPopupOpen(): boolean { return !!_open && _open.isOpen() && _open.el.isConnected; }
// 输入闸的名册：菜单 / 下拉层 / 子菜单开着 = 键盘归它（user 11-05「吞掉」：别的快捷键不穿过去，菜单不留着）；Esc 先收最上面那层。外点关菜单归下面的 onDocDown。
inputGate.face({ kind: "menu", label: "菜单", rank: 300, root: ".popup-menu", up: () => isPopupOpen() || choiceLayerOpen(), esc: () => { if (choiceLayerOpen()) closeChoiceLayer(); else closePopupMenu(); return true; } });

export function togglePopupMenu<Id extends string>(opts: PopupMenuOpts<Id>): PopupMenuHandle | null {
  if (isPopupOpen() && _openAnchor === opts.anchor) { _open!.close(); return null; }   // 「开着吗」只有 isPopupOpen 一个问法：元素被别处删了的那个不算开着，点 ☰ 照常开新的（openPopupMenu 先把旧的收干净）
  return openPopupMenu(opts);
}

/** 菜单的身体（弹出菜单和常驻面板共用）：页签 + 各种行的画法 + 子菜单。点了以后怎么办由外壳给（hooks.done：弹出 = keep 重画、否则关；面板 = 永远重画）。 */
interface MenuBodyHooks { done(r: void | "keep"): void; isOpen(): boolean; rendered?(): void }
interface MenuBody { render(): void; closeSubs(): void; setTab(tab: string): void }
function menuBody<Id extends string>(el: HTMLElement, opts: Pick<PopupMenuOpts<Id>, "items" | "onPick" | "tabs" | "tabKey" | "tab">, hooks: MenuBodyHooks): MenuBody {
  // 开着的子菜单：鼠标移到别的行上，等一小会儿再收（斜着往子菜单挪的路上会擦过下一行，不能一碰就关）
  let sub: { row: HTMLElement; layer: ChoiceLayerHandle } | null = null, subTimer: ReturnType<typeof setTimeout> | null = null;
  const cancelSubClose = (): void => { if (subTimer !== null) { clearTimeout(subTimer); subTimer = null; } };
  const subOpen = (): boolean => !!sub && sub.layer.isOpen();
  const closeSubSoon = (): void => {
    if (!subOpen() || subTimer !== null) return;
    subTimer = setTimeout(() => { subTimer = null; if (sub && sub.layer.isOpen() && !sub.layer.el.matches(":hover") && !sub.row.matches(":hover")) { sub.layer.close(); sub = null; } }, 220);
  };
  const hoverSibling = (b: HTMLElement): void => { b.addEventListener("pointerenter", (ev) => { if (ev.pointerType === "mouse") closeSubSoon(); }); };
  const tabs = opts.tabs ?? [];
  let tab = tabs.length ? opts.tab || (opts.tabKey && recallTab(opts.tabKey)) || tabs[0].id : "";
  if (opts.tab && opts.tabKey) rememberTab(opts.tabKey, opts.tab);
  if (tabs.length && !tabs.some((t) => t.id === tab)) tab = tabs[0].id;
  const render = (): void => {
    el.textContent = "";
    el.classList.toggle("has-tabs", tabs.length > 0);
    if (tabs.length) {
      const bar = document.createElement("div"); bar.className = "menu-tabs"; bar.setAttribute("role", "tablist");
      for (const t of tabs) {
        const b = document.createElement("button"); b.type = "button"; b.className = "menu-tab" + (t.id === tab ? " on" : ""); b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(t.id === tab)); b.dataset.menuTab = t.id;
        b.innerHTML = `${t.icon ? iconHtml(t.icon) : ""}<span></span>`; (b.querySelector("span") as HTMLElement).textContent = t.label;
        b.addEventListener("click", (ev) => { ev.stopPropagation(); tab = t.id; if (opts.tabKey) rememberTab(opts.tabKey, tab); render(); });
        bar.appendChild(b);
      }
      el.appendChild(bar);
    }
    let firstInTab = true;
    for (const it of opts.items()) {
      if (tabs.length && it.tab !== tab) continue;
      const head = firstInTab; firstInTab = false;
      if (it.separatorBefore && !head) {
        const hr = document.createElement("div");
        hr.className = "menu-sep";
        el.appendChild(hr);
      }
      if (it.sectionBefore && !(head && tabs.length)) {   // tab 页的第一项不再画分区小标题（tab 本身就是标题）
        const h = document.createElement("div");
        h.className = "menu-section-label";
        h.textContent = it.sectionBefore;
        el.appendChild(h);
      }
      if (it.note) { const d = document.createElement("div"); d.className = "menu-note"; d.textContent = it.label; el.appendChild(d); continue; }
      if (it.readout) {
        const d = document.createElement("div"); d.className = "menu-readout"; d.dataset.id = it.id;
        const name = document.createElement("span"); name.className = "menu-readout-name"; name.textContent = it.label;
        if (it.readout.code) { const c = document.createElement("span"); c.className = "menu-readout-code"; c.textContent = it.readout.code; name.appendChild(c); }
        d.appendChild(name);
        it.readout.cells.forEach((t, i) => { const c = document.createElement("span"); c.className = i === 0 && it.readout!.cells.length > 1 ? "menu-readout-cell menu-readout-type" : "menu-readout-cell"; c.textContent = t; d.appendChild(c); });
        el.appendChild(d); continue;
      }
      if (it.inline) {
        const row = document.createElement("div"); row.className = "menu-inline";
        for (const x of it.inline) {
          const b = document.createElement("button");
          b.type = "button"; b.dataset.menuId = x.id; b.disabled = !!x.disabled; b.setAttribute("aria-label", x.label);
          if (x.choices || x.value !== undefined) {
            const cur = x.choices?.find((c) => c.checked), choices = x.choices;
            b.className = "menu-item menu-field menu-chip"; b.setAttribute("aria-haspopup", "listbox");
            b.innerHTML = '<span class="menu-value"></span>';
            (b.querySelector(".menu-value") as HTMLElement).textContent = x.value ?? cur?.label ?? "";
            b.addEventListener("click", () => {
              if (!choices) { hooks.done(opts.onPick(x.id)); return; }
              if (choiceLayerOn(b)) { closeChoiceLayer(); return; }
              openSingleSelect({
                anchor: b, ariaLabel: x.label,
                options: () => choices.map((c) => ({ id: c.id, label: c.label, ...(c.hint ? { hint: c.hint } : {}) })),
                value: () => choices.find((c) => c.checked)?.id,
                onPick: (id) => { opts.onPick(id as Id); if (hooks.isOpen()) render(); },
              });
            });
          } else {
            b.className = "menu-item menu-chip menu-chip-btn";
            b.innerHTML = '<span class="menu-label"></span>' + (x.hint ? '<span class="menu-hint"></span>' : "");
            (b.querySelector(".menu-label") as HTMLElement).textContent = x.label;
            if (x.hint) (b.querySelector(".menu-hint") as HTMLElement).textContent = x.hint;
            b.addEventListener("click", () => { hooks.done(opts.onPick(x.id)); });
          }
          hoverSibling(b);
          row.appendChild(b);
        }
        el.appendChild(row); continue;
      }
      if (it.children) {
        const kids = it.children, b = document.createElement("button");
        b.type = "button"; b.className = "menu-item menu-sub"; b.dataset.menuId = it.id; b.disabled = !!it.disabled || !kids.length;
        b.setAttribute("aria-haspopup", "menu");
        b.innerHTML = `${it.icon ? iconHtml(it.icon) : '<span class="ico-gap"></span>'}<span class="menu-label"></span><span class="menu-sub-mark" aria-hidden="true"></span>`;
        (b.querySelector(".menu-label") as HTMLElement).textContent = it.label;
        const openSub = (): void => {
          cancelSubClose();
          if (choiceLayerOn(b)) return;
          const layer = openSubmenu({
            anchor: b, ariaLabel: it.label,
            items: () => kids.map((k) => ({ id: k.id, label: k.label, ...(k.icon ? { icon: k.icon } : {}), ...(k.hint ? { hint: k.hint } : {}), ...(k.tip ? { tip: k.tip } : {}), ...(k.disabled ? { disabled: true } : {}) })),
            onPick: (id) => { hooks.done(opts.onPick(id as Id)); return "close"; },
          });
          layer.el.addEventListener("pointerenter", cancelSubClose);
          sub = { row: b, layer };
        };
        b.addEventListener("click", openSub);   // 点 / 点按 = 开（开着再点不收：鼠标是悬停先开的，这一下点不该把它关掉）
        b.addEventListener("pointerenter", (ev) => { if (ev.pointerType === "mouse") openSub(); });
        el.appendChild(b); continue;
      }
      if (it.choices || it.value !== undefined) {
        const cur = it.choices?.find((c) => c.checked), b = document.createElement("button");
        b.type = "button"; b.className = "menu-item menu-field"; b.dataset.menuId = it.id; b.disabled = !!it.disabled;
        b.setAttribute("aria-haspopup", "listbox");
        b.innerHTML = `${it.icon ? iconHtml(it.icon) : '<span class="ico-gap"></span>'}<span class="menu-label"></span><span class="menu-value"></span>`;
        (b.querySelector(".menu-label") as HTMLElement).textContent = it.label;
        (b.querySelector(".menu-value") as HTMLElement).textContent = it.value ?? cur?.label ?? "";
        const choices = it.choices;
        b.addEventListener("click", () => {
          if (!choices) { hooks.done(opts.onPick(it.id)); return; }
          if (choiceLayerOn(b)) { closeChoiceLayer(); return; }   // 再点同一行 = 收起
          openSingleSelect({
            anchor: b, ariaLabel: it.label,
            options: () => choices.map((c) => ({ id: c.id, label: c.label, ...(c.hint ? { hint: c.hint } : {}) })),
            value: () => choices.find((c) => c.checked)?.id,
            onPick: (id) => { opts.onPick(id as Id); if (hooks.isOpen()) render(); },
          });
        });
        hoverSibling(b);
        el.appendChild(b); continue;
      }
      const b = document.createElement("button");
      b.type = "button";
      b.className = "menu-item";
      b.dataset.menuId = it.id;   // 子弹层（下拉多选）要挂在这一行旁边
      b.disabled = !!it.disabled;
      b.innerHTML = `${it.icon ? iconHtml(it.icon) : '<span class="ico-gap"></span>'}<span class="menu-label"></span>${it.hint ? '<span class="menu-hint"></span>' : ""}${it.checked ? iconHtml("check", { cls: "ico menu-check" }) : ""}`;
      (b.querySelector(".menu-label") as HTMLElement).textContent = it.label;
      if (it.hint) (b.querySelector(".menu-hint") as HTMLElement).textContent = it.hint;
      if (it.tip) b.title = it.tip;
      b.addEventListener("click", () => { hooks.done(opts.onPick(it.id)); });
      hoverSibling(b);
      el.appendChild(b);
    }
    hooks.rendered?.();
  };
  return { render, closeSubs: () => { cancelSubClose(); if (sub?.layer.isOpen()) sub.layer.close(); sub = null; }, setTab: (t) => { if (tabs.some((x) => x.id === t)) { tab = t; if (opts.tabKey) rememberTab(opts.tabKey, t); } } };
}

export function openPopupMenu<Id extends string>(opts: PopupMenuOpts<Id>): PopupMenuHandle {
  _open?.close();
  const el = document.createElement("div");
  el.className = "popup-menu";
  el.setAttribute("role", "menu");
  document.body.appendChild(el);
  let open = true;
  const body = menuBody(el, opts, { done: (r) => { if (r === "keep") { if (open) body.render(); } else close(); }, isOpen: () => open, rendered: () => position() });
  const render = body.render;
  const position = (): void => {
    const a = opts.anchor.getBoundingClientRect();
    const vw = window.innerWidth, vh = window.innerHeight;
    el.style.left = "0px"; el.style.top = "0px";
    const w = el.offsetWidth, h = el.offsetHeight;
    let left = opts.align === "end" ? a.right - w : a.left;
    let top = a.bottom + 4;
    const first = opts.at ? firstItem() : null;
    if (opts.at && first) { left = opts.at.x - first.offsetLeft - Math.min(first.offsetWidth / 2, 28); top = opts.at.y - first.offsetTop - first.offsetHeight / 2; }   // 第一项压在这一点下面
    if (opts.side === "right" && !opts.at) {
      left = a.right + 4; top = a.top;
      if (left + w > vw - 6) left = a.left - 4 - w;   // 右边放不下 → 摆左边
    }
    if (left + w > vw - 6) left = vw - 6 - w;
    if (left < 6) left = 6;
    if (opts.at || opts.side === "right") top = Math.min(Math.max(6, top), Math.max(6, vh - 6 - h));
    else if (top + h > vh - 6) top = Math.max(6, a.top - 4 - h);   // 下面放不下 → 摆上面；都放不下 = 贴顶（高度被 CSS 夹在屏幕里、自己滚，不跑出屏幕）
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  };
  const onDocDown = (ev: Event): void => {
    const path = ev.composedPath();
    if (path.includes(el) || path.includes(opts.anchor)) return;
    // 子弹层不算外面（同 workbench-elements 0.1.3 / WeebPaint 09-11 规则）：从菜单里开出来的下拉层（multi-select.ts）里点，上层菜单不关
    if (path.some((n) => n instanceof HTMLElement && n.dataset.popupChild === "1")) return;
    close();
    dismissPress(ev);
  };
  const close = (): void => {
    if (!open) return;
    open = false;
    // 先清账、摘外点监听，再做别的（2026-11-11 名册审计，v0.19.50）：以前这几步排在最后，收子菜单 / 删元素半路一抛，「开着」的账留着（键盘进不了编辑器、Esc 也救不回），
    // 外点监听也留着、每次把按在画布上的那一下吞掉，只能刷新。
    document.removeEventListener("pointerdown", onDocDown, true);
    window.removeEventListener("resize", position);
    if (_open === handle) { _open = null; _openAnchor = null; }
    try { body.closeSubs(); closeChoiceLayer(); }   // 从这里开出来的子菜单 / 下拉层跟着关
    finally { el.remove(); opts.anchor.classList.remove("is-open"); opts.onClose?.(); }
  };
  const handle: PopupMenuHandle = { el, close, refresh: render, isOpen: () => open };
  function firstItem(): HTMLElement | null { return el.querySelector<HTMLElement>(".menu-item:not([disabled])"); }
  try { render(); } catch (e) { el.remove(); throw e; }   // 画抛了：元素别留在页面上（还没记成「开着」，没人会去删它）
  if (opts.at) firstItem()?.focus({ preventScroll: true });   // 回车 = 第一项（焦点在菜单里，输入闸放行）
  opts.anchor.classList.add("is-open");
  // 下一拍再挂外点关（本次点击的 pointerdown 已经过去了，click 触发的 open 不会被自己关掉）
  setTimeout(() => { if (open) document.addEventListener("pointerdown", onDocDown, true); }, 0);
  window.addEventListener("resize", position);
  _open = handle;
  _openAnchor = opts.anchor;
  return handle;
}

/** 常驻面板（浮窗里用，ui/menu-window.ts）：和弹出菜单同一份身体，点了永远原地重画；不定位、不外点关、Esc 不关。 */
export interface MenuPanelHandle { refresh(): void; setTab(tab: string): void; dispose(): void }
export function mountMenuPanel<Id extends string>(host: HTMLElement, opts: Pick<PopupMenuOpts<Id>, "items" | "onPick" | "tabs" | "tabKey" | "tab">): MenuPanelHandle {
  let alive = true;
  const body = menuBody(host, opts, { done: () => { if (alive) body.render(); }, isOpen: () => alive });
  body.render();
  return {
    refresh: () => { if (alive) body.render(); },
    setTab: (t) => { body.setTab(t); if (alive) body.render(); },
    dispose: () => { alive = false; body.closeSubs(); closeChoiceLayer(); host.textContent = ""; },
  };
}
