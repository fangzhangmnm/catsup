// src/app/ui/icon-grid.ts —— 图标格子：几栏，每栏一行四格；一格 = 图标 + 下面小字 + 右上角快捷键（user 2026-12-02「图标下面小字，右上快捷键」）。
// created 2026-12-02 by Claude Opus 5.5（胶囊 src/app/ui/capsule.ts 退役，右键弹出换成它；版面草图 ai-docs/20261202-context-menu-layout.svg）。
// edited 2026-12-02 by Claude Fable 5.2（user：「左栏的...的弹窗应该参考右键的弹窗，也许用抽象出同一个插件，深模块窄接口单一职责无知」）：
//   左栏的「…」和小三角也用它。对外三样：
//   · iconCellHtml：一格里面的画法（图标 + 小字 + 右上角键）。只写在这里；左栏的钮（./tool-rail.ts）和格子共用，三处长得一样。
//   · mountIconGrid：把几栏格子画进一个宿主里（右键弹出用：摆在哪、什么时候关归调用的人）。
//   · toggleIconGridPopup：贴着一个钮弹出几栏格子（左栏的「…」、小三角用：摆在哪、点外面关、Esc 关都在这里）。
//   · 一格带 children = 点开弹出菜单（./popup-menu.ts；菜单里的一行再带 children = 一层子菜单，popup-menu 只认一层）。
//   · 一格带 grid = 点开在旁边再出一块同样的格子。
//   · null = 空位：占着位置、看不见（后面的格子不挪位置）。
//   · recommended = 推荐格（换个底色）；look = 实心 / 空心（样子，格子不知道调用的人拿它表示什么）；disabled = 灰着（照样可以点）。
//   · 栏的 title 空着 = 不画小标题，和上一栏之间画一条细线。
//   · 名字放不下 = 一档一档缩字号（最小 8.5px），还放不下再收字距（user 12-02「字放不下可以小字号之类的，以后英文可以减字宽字号」）。
//   · 图标名在页面的 sprite 里没有 = 画一个虚线框，里面放名字的第一个字（等图标库画）。
// 格子不认识工具、命令、选区：项的意思和点了做什么全归调用的人（适配器的 src/user-space/ui-adapter/context-popup.ts、界面小部件「工具栏」./tool-rail.ts）。
import { iconHtml } from "./icon.ts";
import { closePopupMenu, openPopupMenu, type PopupMenuItem } from "./popup-menu.ts";
import { dismissPress, inputGate } from "../input-dom.ts";

export interface IconGridCell {
  readonly id: string;
  readonly label: string;
  readonly icon?: string;
  readonly hint?: string;
  readonly recommended?: boolean;
  readonly look?: "solid" | "hollow";
  /** 灰着，写明为什么（进悬停提示）。灰着的格照样可以点。 */
  readonly disabled?: string;
  /** 只写字、不画图标（本来就没有图标的几选一；不是「图标缺了」的占位）。 */
  readonly text?: true;
  /** 有 = 点开弹出这几行。 */
  readonly children?: readonly PopupMenuItem<string>[];
  /** 有 = 点开在旁边再出一块同样的格子（「更多编辑」；user 12-02「更多编辑也应该是图形化菜单」）。 */
  readonly grid?: readonly IconGridCell[];
}
export interface IconGridBand {
  readonly title: string;
  readonly cells: readonly (IconGridCell | null)[];
  /** 这一栏排成一横排（不折成一行四格；工具仪表盘上只露图标的下拉用，2026-12-03 user「太宽了，能不能一横排icon」）。 */
  readonly row?: boolean;
}
export interface IconGridHandle {
  readonly el: HTMLElement;
  dispose(): void;
}

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** 键里「鼠标点一下」的记号（一个私用区的字符；谁交键谁放，格子只管把它画成鼠标小符号）。 */
const MOUSE_MARK = "\uE000";
const MOUSE_SVG = '<svg class="icon-cell-mouse" viewBox="0 0 8 12" aria-hidden="true"><rect x=".75" y=".75" width="6.5" height="10.5" rx="3.25" fill="none" stroke="currentColor" stroke-width="1"/><path d="M4 .75A3.25 3.25 0 0 0 .75 4v1.5H4z" fill="currentColor"/></svg>';
/** 键里的符号画成小图，不用字：⇧ ⌥ 这类字体里没有，浏览器从别的字体借来，笔画和旁边的字母粗细对不上（user 2026-12-02「shift和D观感不一样粗细，修」）。
 *  10 × 10 的格子里画，线宽 1.1 = 8.5px 字号下约 0.85px，对着字母的笔画；只描线，不填。 */
const GLYPH_PATHS: Readonly<Record<string, string>> = {
  "⇧": "M5 1.2 9 5.6H6.6V9H3.4V5.6H1z",
  "^": "M1.8 6.8 5 3l3.2 3.8",
  "⌥": "M1 2.6h2.4l3.2 5.6H9M6 2.6h3",
  "⌦": "M1 2h5.6L9 5 6.6 8H1zM2.8 3.6l2.4 2.8m0-2.8L2.8 6.4",
  "⌫": "M9 2H3.4L1 5l2.4 3H9zM4.8 3.6l2.4 2.8m0-2.8L4.8 6.4",
  "⎋": "M1.5 4.6V1.5h3.1M1.5 1.5 5 5m1.3-3.4a3.6 3.6 0 1 1-4.7 4.7",
  "↵": "M8.6 1.5V6H1.6m2-2-2 2 2 2",
  "⇥": "M1 5h7M5.6 2.6 8 5 5.6 7.4M9 2v6",
  "␣": "M1 5.4V8h8V5.4",
  "−": "M2 5h6",
};
const glyphSvg = (d: string): string => `<svg class="icon-cell-glyph" viewBox="0 0 10 10" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const keyHtml = (k: string): string => [...k].map((ch) => (ch === MOUSE_MARK ? MOUSE_SVG : GLYPH_PATHS[ch] ? glyphSvg(GLYPH_PATHS[ch]!) : esc(ch))).join("");
const keyText = (k: string): string => k.split(MOUSE_MARK).join("点");
const hasIcon = (name: string): boolean => document.getElementById(name) instanceof SVGSymbolElement;

/** 一格里面的画法：图标（sprite 里没有 = 虚线框 + 名字的第一个字）+ 下面小字 + 右上角键。more = 小字后面跟一个「›」。 */
export function iconCellHtml(c: { readonly label: string; readonly icon?: string; readonly hint?: string; readonly text?: true }, more = false): string {
  if (c.text) return `<span class="icon-cell-text">${esc(c.label)}</span>`;   // 只写字的一格（几选一本来就没有图标：吸附长度 20 cm 这种）
  const ico = c.icon && hasIcon(c.icon) ? iconHtml(c.icon) : `<span class="icon-cell-missing">${esc([...c.label][0] ?? "?")}</span>`;
  return `${ico}<span class="icon-cell-label">${esc(c.label)}${more ? " ›" : ""}</span>${c.hint ? `<span class="icon-cell-key">${keyHtml(c.hint)}</span>` : ""}`;
}
/** 一格的悬停提示：名字（键；灰着的理由）。 */
export function iconCellTitle(c: { readonly label: string; readonly hint?: string; readonly disabled?: string }): string {
  const extra = [c.hint ? keyText(c.hint) : "", c.disabled].filter(Boolean).join("；");
  return extra ? `${c.label}（${extra}）` : c.label;
}
/** 名字放不下这一格：先缩字号（每次 0.5px，最小 8.5px），还放不下再收字距。要已经挂在页面上才量得出来。 */
export function fitIconCellLabel(cell: HTMLElement): void {
  const l = cell.querySelector<HTMLElement>(".icon-cell-label");
  if (!l) return;
  let size = parseFloat(getComputedStyle(l).fontSize) || 10.5;
  while (l.scrollWidth > l.clientWidth + 0.5 && size > 8.5) { size -= 0.5; l.style.fontSize = `${size}px`; }
  if (l.scrollWidth > l.clientWidth + 0.5) l.style.letterSpacing = "-0.06em";
}

export function mountIconGrid(host: HTMLElement, spec: { readonly bands: readonly IconGridBand[]; onPick(id: string): void }): IconGridHandle {
  const el = panel(host, spec.bands, spec.onPick, null);
  return { el, dispose: () => { el.remove(); host.querySelectorAll(".icon-grid-sub").forEach((x) => x.remove()); } };
}
/** 一块格子。sub = 这一块是从哪一格点开的（null = 最外面那一块）。 */
function panel(host: HTMLElement, bands: readonly IconGridBand[], onPick: (id: string) => void, sub: HTMLElement | null): HTMLElement {
  const el = document.createElement("div");
  el.className = "icon-grid" + (sub ? " icon-grid-sub" : "");
  host.appendChild(el);
  bands.forEach((band, bi) => {
    if (band.title) {
      const title = document.createElement("div");
      title.className = "icon-grid-title";
      title.textContent = band.title;
      el.appendChild(title);
    } else if (bi > 0) {
      const line = document.createElement("div");
      line.className = "icon-grid-line";
      el.appendChild(line);
    }
    const grid = document.createElement("div");
    grid.className = "icon-grid-cells" + (band.row ? " is-row" : "");
    el.appendChild(grid);
    for (const c of band.cells) {
      if (!c) { const gap = document.createElement("div"); gap.className = "icon-grid-gap"; grid.appendChild(gap); continue; }
      const b = document.createElement("button");
      b.type = "button";
      b.className = "icon-grid-cell" + (c.recommended ? " is-rec" : "") + (c.children || c.grid ? " has-children" : "") + (c.look ? ` is-${c.look}` : "") + (c.disabled ? " is-disabled" : "");
      b.title = iconCellTitle(c);
      b.setAttribute("aria-label", c.label);
      if (c.disabled) b.setAttribute("aria-disabled", "true");
      b.innerHTML = iconCellHtml(c, !!(c.children || c.grid));
      b.addEventListener("click", () => {
        if (c.grid) { openSub(host, el, b, c, onPick); return; }
        if (c.children) { openPopupMenu<string>({ anchor: b, side: "right", items: () => [...c.children!], onPick: (id) => onPick(id) }); return; }
        onPick(c.id);
      });
      grid.appendChild(b);
      fitIconCellLabel(b);
    }
  });
  return el;
}
/** 点开「更多 ›」：旁边出一块格子（再点一次 = 收起）。贴在外面那一块的右边，放不下贴左边；顶和点的那一格对齐，放不下往上挪。host 要是定位过的（.ctx-pop、.icon-grid-pop 是 fixed）。 */
function openSub(host: HTMLElement, from: HTMLElement, cellEl: HTMLElement, c: IconGridCell, onPick: (id: string) => void): void {
  const was = host.querySelector<HTMLElement>(".icon-grid-sub");
  was?.remove();
  if (was && was.dataset.from === c.id) return;
  const sub = panel(host, [{ title: c.label, cells: c.grid! }], onPick, cellEl);
  sub.dataset.from = c.id;
  const hr = host.getBoundingClientRect(), fr = from.getBoundingClientRect(), cr = cellEl.getBoundingClientRect(), w = sub.offsetWidth, h = sub.offsetHeight;
  const right = fr.right + 6 + w <= innerWidth - 4;
  sub.style.left = `${(right ? fr.right + 6 : fr.left - 6 - w) - hr.left}px`;
  sub.style.top = `${Math.max(4, Math.min(cr.top, innerHeight - 4 - h)) - hr.top}px`;
}

// ---------- 贴着一个钮弹出 ----------
/** 弹出的格子和钮之间留多少（CSS 像素）。 */
const POPUP_GAP_PX = 6;
let _pop: { readonly anchor: HTMLElement; close(): void } | null = null;
// 输入闸的名册（和弹出菜单同一种面）：开着 = 键盘归它，Esc = 收起（从格子里点开的弹出菜单跟着收）。
inputGate.face({ kind: "menu", label: "图标格子", rank: 300, root: ".icon-grid-pop", up: () => !!_pop, esc: () => { _pop?.close(); return true; } });

export function closeIconGridPopup(): void { _pop?.close(); }
/**
 * 贴着一个钮弹出几栏格子：在钮的右边、顶和钮对齐（右边放不下摆左边，上下夹回屏幕里）。整页同时只开一个；同一个钮再点一次 = 收起。
 * 点了一格 = onPick(那一格的 id)，然后收起；按在外面 = 收起（按在画布上的那一下只收它，不往下走）；Esc = 收起。
 */
export function toggleIconGridPopup(opts: { readonly anchor: HTMLElement; readonly bands: readonly IconGridBand[]; onPick(id: string): void; /** above = 摆在钮的上面、右边和钮对齐（放不下往左挪）；不给 = 摆在钮的旁边（左栏用）。 */ readonly place?: "side" | "above" }): void {
  const same = _pop?.anchor === opts.anchor;
  _pop?.close();
  if (same) return;
  closePopupMenu();
  const box = document.createElement("div");
  box.className = "icon-grid-pop";
  document.body.appendChild(box);
  let open = true;
  const onDocDown = (ev: Event): void => {
    const path = ev.composedPath();
    if (path.includes(box) || path.includes(opts.anchor)) return;
    if (path.some((n) => n instanceof HTMLElement && (n.classList.contains("popup-menu") || n.dataset.popupChild === "1"))) return;   // 从格子里点开的弹出菜单不算外面
    close();
    dismissPress(ev);
  };
  const place = (): void => {
    const a = opts.anchor.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight;
    if (opts.place === "above") {   // 右下角的工具仪表盘：在钮上面弹，不盖住条上的别的格
      box.style.left = `${Math.max(6, Math.min(a.right - w, innerWidth - 6 - w))}px`;
      box.style.top = `${Math.max(6, a.top - POPUP_GAP_PX - h)}px`;
      return;
    }
    let left = a.right + POPUP_GAP_PX;
    if (left + w > innerWidth - 6) left = a.left - POPUP_GAP_PX - w;
    box.style.left = `${Math.max(6, left)}px`;
    box.style.top = `${Math.min(Math.max(6, a.top), Math.max(6, innerHeight - 6 - h))}px`;
  };
  const close = (): void => {
    if (!open) return;
    open = false;
    document.removeEventListener("pointerdown", onDocDown, true);
    window.removeEventListener("resize", place);
    if (_pop === me) _pop = null;
    try { closePopupMenu(); } finally { box.remove(); opts.anchor.classList.remove("is-open"); }
  };
  const me = { anchor: opts.anchor, close };
  try { mountIconGrid(box, { bands: opts.bands, onPick: (id) => { close(); opts.onPick(id); } }); } catch (e) { box.remove(); throw e; }
  place();
  opts.anchor.classList.add("is-open");
  setTimeout(() => { if (open) document.addEventListener("pointerdown", onDocDown, true); }, 0);   // 这一次点击的 pointerdown 已经过去了
  window.addEventListener("resize", place);
  _pop = me;
}
