// ui/menu-window.ts —— 一扇装着菜单的常驻浮窗（视图 / 物件）。created 2026-10-30 by Claude Opus 5.5
// user 10-29「我建议是视图 物体 都做成可以常驻的浮窗吧，只有主菜单是菜单型的」「浮窗的时候你可以学一下weebpaint……尽量深模块窄接口地去做」。
// 拼法：浮窗的一生 = 界面零件库的 float-window（经 ui/float-host.ts；2026-11-11 前是这里的 floating-window.ts，WeebPaint 同款深模块）；里面的菜单 = popup-menu.ts mountMenuPanel（和弹出菜单同一份画法）；
// 本文件只多三样：标题栏 + 关闭钮、第一次开的默认位置（挨着钮）、位置记在哪（调用方给 store）。
// 刷新：调用方每次界面刷新都可以叫 refresh()——只在菜单内容真的变了时才重画；下拉层开着时不重画（不把正在用的下拉抽掉）；页签变了（某页出现 / 消失）就整个重挂。
import { mountMenuPanel, openPopupMenu, type MenuPanelHandle, type PopupMenuOpts } from "./popup-menu.ts";
import { firstSpot, registerFloatingWindow, type FloatingWindowHandle, type PanelPos } from "./float-host.ts";
import { choiceLayerOpen } from "./choice-layer.ts";

/** 第一次开想摆在哪：start / end = 在钮下面、左 / 右对齐；beside = 在它（一整列挂件）的左边、after = 在它的右边，都顶对齐——不盖住它。那里已经有开着的窗 = 挪开（float-host 的 firstSpot）。 */
export type Align = "start" | "end" | "beside" | "after";
export type MenuSpec<Id extends string> = Pick<PopupMenuOpts<Id>, "items" | "onPick" | "tabs" | "tabKey">;
export interface MenuWindowSpec<Id extends string> {
  /** 窗的身份（位置按它记；探针按 data-win 找）。 */
  id: string;
  title: string;
  /** 菜单（每次刷新现取：页签可能跟现状变，比如修复页只在硬表面体里有）。 */
  menu: () => MenuSpec<Id>;
  /** 位置记在哪（CatsUp = 这台设备）。null = 没记过 → 第一次开挨着钮。 */
  store: { get(id: string): PanelPos | null; set(id: string, pos: PanelPos): void };
  /** 开关的回声（钮的按下态）。 */
  onOpenChange?(open: boolean): void;
}
export interface MenuWindowHandle {
  /** 开（开着 = 置顶）；tab = 直接停在这一页；anchor = 第一次开挨着谁。 */
  open(anchor: HTMLElement, align?: Align, tab?: string): void;
  /** 开着 = 关，关着 = 开。 */
  toggle(anchor: HTMLElement, align?: Align): void;
  close(): void;
  isOpen(): boolean;
  /** 现状可能变了：内容变了才重画。force = 从这扇窗里开出来的下拉自己要求的（下拉开着也重画，摘要跟着变）；不给 = 界面例行刷新（下拉开着就先不动，免得抽掉正在用的下拉）。 */
  refresh(force?: boolean): void;
  readonly el: HTMLElement;
}

/** 一扇带标题栏的浮窗（内容随调用方放：菜单窗 = 下面的 createMenuWindow；步行设置 = 参数区搬进来）。 */
export interface FloatWin {
  readonly el: HTMLElement;
  /** 内容区（标题栏下面，自己滚）。 */
  readonly body: HTMLElement;
  /** 要不要开着（说几遍都一样；窗口系统 ui/float-host.ts ④ 照它拨开关）。anchor = 没摆过的窗露出来时挨着谁摆（之后按记下的位置）。 */
  setWanted(open: boolean, anchor?: HTMLElement, align?: Align): void;
  /** = setWanted(true, …)。 */
  open(anchor: HTMLElement, align?: Align): void;
  /** = setWanted(false)。 */
  close(): void;
  toggle(anchor: HTMLElement, align?: Align): void;
  /** 要开着没有（不是「现在显示着没有」：弹窗开着时被藏起的窗照旧答 true）。 */
  isOpen(): boolean;
  /** 内容变了：重钳回屏。 */
  clamp(): void;
  /** 换标题字（没有页签的窗）。 */
  setTitle(text: string): void;
  /** 换页签（有页签的窗）：几页、现在哪一页。样子一样就不动。 */
  setTabs(tabs: readonly FloatTab[], current: string): void;
}
/** 标题栏里的一个页签（只有字，不带图标）。 */
export interface FloatTab { readonly id: string; readonly label: string; readonly hint?: string }
/** 标题栏 = 页签（2026-12-10 user：「hierarchy，object，display 的下拉这个范式不大好，还是想要tab」；替掉 10-30 的「标题 = 下拉」）。
 *  10-30 改成下拉是因为「两个大按钮太占地方了」：所以页签只有字、就住在标题栏里，标题栏不变高。
 *  拖窗 = 最左边那一排小点的把手（照参考窗：把手在左上；画法 = 两列三排的点，只换光标、没有悬停底色）和页签后面的空白；页签只管点着换页，按住拖什么都不做
 *  （user 12-10：「拖动标签页拖动这个很反直觉，浏览器里面拖动标签页都是摘出去的」）。
 *  放不下 = 末尾一颗「»」，点开列出没露出来的几页；现在那一页永远露着。不横着滚（在拖窗的那一条上滚和拖是同一个手势）。 */
export interface TitleTabs { pick(id: string): void }
export function createFloatWin(spec: { id: string; title: string; store: MenuWindowSpec<string>["store"];
  /** 这扇窗露出来了 / 藏起来了（开关真的拨了；弹窗开着时被藏起也叫）。 */
  onOpenChange?(open: boolean): void;
  /** 人点了窗上的 ×。给了 = 壳不关窗，由主人定（交回开关这扇窗的动作，下一次同步再说要不要开着）；不给 = 这扇窗自己是主人，× = 不要开着了。 */
  onUserClose?(): void; bodyClass?: string; bodyRole?: string; tabs?: TitleTabs;
  /** 能拖右下角改大小（画布小窗，施工单十六）：最小多大。大小不记（每次打开回到 CSS 的默认大小）。 */
  resize?: { min: { w: number; h: number } }; winClass?: string;
  /** 弹窗开着时这扇窗留着（不写 = 藏起、关了复原；float-host ④）。 */
  keepDuringDialog?: true;
  /** 标题栏上关闭钮左边的几颗钮：宿主建好递进来，点了做什么归宿主；按在它们上面不拖窗。只放管整扇窗的钮；只属于某一页的钮放进那一页里（2026-12-10 user：「那么应该在tab里面而不是借tab的空间，这样容易误导」）。 */
  tools?: readonly HTMLElement[] }): FloatWin {
  const el = document.createElement("div"); el.className = `float-win${spec.winClass ? ` ${spec.winClass}` : ""}`; el.dataset.win = spec.id; el.hidden = true;
  const head = document.createElement("div"); head.className = "float-head";
  const tt = spec.tabs;
  const title = document.createElement("span"); title.className = "float-title";
  const titleText = document.createElement("span"); titleText.className = "float-title-text"; titleText.textContent = spec.title; title.append(titleText);
  // 有页签的窗：把手 + 页签条（「»」在条的末尾）；没有页签的窗照旧一行字
  const handle = tt ? document.createElement("span") : null;
  if (handle) { handle.className = "float-grip-handle"; handle.title = "拖这里挪窗"; handle.setAttribute("aria-hidden", "true"); }
  const strip = document.createElement("div"); strip.className = "float-tabs"; strip.setAttribute("role", "tablist");
  const more = document.createElement("button"); more.type = "button"; more.className = "float-tabs-more"; more.textContent = "»"; more.title = "别的几页"; more.setAttribute("aria-label", "别的几页"); more.hidden = true;
  let tabs: readonly FloatTab[] = [], current = "", tabsKey = "";
  const fits = (): boolean => strip.scrollWidth <= strip.clientWidth + 1;
  /** 放得下几个露几个：先全露，放不下从末尾往前藏（现在那一页不藏），藏了的进「»」。 */
  const layoutTabs = (): void => {
    if (!tt || !strip.isConnected || el.hidden) return;
    const els = [...strip.querySelectorAll<HTMLElement>(".float-tab")];
    for (const t of els) t.hidden = false;
    more.hidden = true;
    if (fits()) return;
    more.hidden = false;
    for (let i = els.length - 1; i >= 0 && !fits(); i--) if (els[i]!.dataset.tab !== current) els[i]!.hidden = true;
  };
  if (tt) {
    strip.addEventListener("click", (e) => { const b = (e.target as Element).closest<HTMLElement>(".float-tab"); if (b && b.dataset.tab !== current) tt.pick(b.dataset.tab!); });
    more.addEventListener("click", () => {
      const hidden = new Set([...strip.querySelectorAll<HTMLElement>(".float-tab[hidden]")].map((b) => b.dataset.tab!));
      openPopupMenu<string>({ anchor: more, align: "end", items: () => tabs.filter((t) => hidden.has(t.id)).map((t) => ({ id: t.id, label: t.label })), onPick: (id) => tt.pick(id) });
    });
    strip.append(more);
  }
  const close = document.createElement("button"); close.type = "button"; close.className = "float-close"; close.title = "关"; close.setAttribute("aria-label", `关掉「${spec.title}」`); close.textContent = "×";
  const tools = spec.tools ?? [];
  if (tt) head.append(handle!, strip, ...tools, close); else head.append(title, ...tools, close);
  const body = document.createElement("div"); body.className = `float-body${spec.bodyClass ? ` ${spec.bodyClass}` : ""}`; if (spec.bodyRole) body.setAttribute("role", spec.bodyRole);
  el.append(head, body);
  const grip = spec.resize ? document.createElement("div") : null;
  if (grip) { grip.className = "float-grip"; grip.setAttribute("aria-hidden", "true"); el.append(grip); }
  document.body.appendChild(el);
  const win: FloatingWindowHandle = registerFloatingWindow(el, {
    id: spec.id, head, ignoreDragOn: (t) => close.contains(t) || !!t.closest?.(".float-tab, .float-tabs-more") || tools.some((b) => b.contains(t)),
    onMove: (pos) => spec.store.set(spec.id, pos),
    onOpenChange: (open) => { if (open) { place(anchor0 ?? el, align0); win.clamp(); layoutTabs(); } spec.onOpenChange?.(open); },   // 露出来的那一下才量得到尺寸、才摆
    ...(spec.resize ? { resize: { grip, min: spec.resize.min } } : {}),
  }, spec.keepDuringDialog ? { keepDuringDialog: true } : undefined);
  close.addEventListener("click", () => { if (spec.onUserClose) spec.onUserClose(); else win.close(); });
  let anchor0: HTMLElement | null = null, align0: Align = "end";
  const place = (anchor: HTMLElement, align: Align): void => {
    const saved = spec.store.get(spec.id);
    if (saved) { win.restore(saved); return; }
    const a = anchor.getBoundingClientRect(), w = el.offsetWidth || 300;
    const want = align === "beside" ? { left: a.left - w - 8, top: a.top } : align === "after" ? { left: a.right + 8, top: a.top } : { left: align === "end" ? a.right - w : a.left, top: a.bottom + 6 };
    win.restore(firstSpot(want, { w, h: el.offsetHeight || 240 }, el));   // 没摆过的窗不落在已经开着的窗上（float-host ③）
  };
  const fw: FloatWin = {
    el, body,
    setWanted(open, anchor, align) { if (anchor) { anchor0 = anchor; align0 = align ?? "end"; } if (open) win.open(); else win.close(); },
    open: (anchor, align = "end") => fw.setWanted(true, anchor, align),
    close: () => fw.setWanted(false),
    toggle(anchor, align = "end") { fw.setWanted(!win.isOpen(), anchor, align); },
    isOpen: () => win.isOpen(),
    clamp: () => win.clamp(),
    setTitle: (text) => { titleText.textContent = text; close.setAttribute("aria-label", `关掉「${text}」`); },
    setTabs(next, cur) {
      const key = JSON.stringify([next, cur]);
      if (key === tabsKey) return;
      tabsKey = key; tabs = next; current = cur;
      for (const b of [...strip.querySelectorAll(".float-tab")]) b.remove();
      for (const t of next) {
        const b = document.createElement("button"); b.type = "button"; b.className = `float-tab${t.id === cur ? " is-on" : ""}`; b.dataset.tab = t.id; b.setAttribute("role", "tab");
        b.setAttribute("aria-selected", String(t.id === cur)); b.textContent = t.label; if (t.hint) b.title = t.hint;
        strip.insertBefore(b, more);
      }
      close.setAttribute("aria-label", `关掉「${next.find((t) => t.id === cur)?.label ?? spec.title}」`);
      layoutTabs();
    },
  };
  if (tt && typeof ResizeObserver !== "undefined") new ResizeObserver(() => layoutTabs()).observe(head);
  return fw;
}

export function createMenuWindow<Id extends string>(spec: MenuWindowSpec<Id>): MenuWindowHandle {
  // 内容区类名 float-menu：不冒充 .popup-menu（一次性弹出层：外点关 / 探针按它认），也别用 menu-panel（@internal/workbench-elements 里固定定位弹层的类名，v0.17.54 撞过）
  const fw = createFloatWin({ id: spec.id, title: spec.title, store: spec.store, bodyClass: "float-menu", bodyRole: "menu", onOpenChange: (open) => { if (!open) unmount(); spec.onOpenChange?.(open); } });
  const body = fw.body;
  let panel: MenuPanelHandle | null = null, tabsKey = "", sig = "";
  let unreadable = 0;
  const signature = (m: MenuSpec<Id>): string => { try { return JSON.stringify(m.items()); } catch { return `!${++unreadable}`; } };   // 读不出 = 每次一个新的记号（原来用随机数；2026-12-06 进了新程序的文件名单，数学守卫不许随机数）
  const unmount = (): void => { panel?.dispose(); panel = null; tabsKey = ""; sig = ""; };
  const mount = (tab?: string): void => {
    const m = spec.menu();
    unmount();
    tabsKey = (m.tabs ?? []).map((t) => t.id).join("|"); sig = signature(m);
    body.classList.toggle("has-tabs", tabsKey !== "");
    panel = mountMenuPanel<Id>(body, { ...m, ...(tab ? { tab } : {}), onPick: (id) => { const r = m.onPick(id); sig = signature(spec.menu()); return r; } });
  };
  const handle: MenuWindowHandle = {
    el: fw.el,
    open(anchor, align = "end", tab) {
      if (!fw.isOpen() || tab) mount(tab);
      fw.open(anchor, align);
    },
    toggle(anchor, align = "end") { if (fw.isOpen()) fw.close(); else handle.open(anchor, align); },
    close: () => fw.close(),
    isOpen: () => fw.isOpen(),
    refresh(force = false) {
      if (!fw.isOpen() || !panel || (!force && choiceLayerOpen())) return;
      const m = spec.menu(), tk = (m.tabs ?? []).map((t) => t.id).join("|");
      if (tk !== tabsKey) { mount(); fw.clamp(); return; }
      const s = signature(m);
      if (s !== sig) { sig = s; panel.refresh(); fw.clamp(); }
    },
  };
  return handle;
}
